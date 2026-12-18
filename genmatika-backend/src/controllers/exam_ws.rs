use std::{
    collections::HashMap,
    sync::OnceLock,
    time::Duration,
};

use axum::{
    extract::{
        Path, Query, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, header::AUTHORIZATION},
    response::Response,
};
use axum_extra::extract::CookieJar;
use chrono::Utc;
use futures_util::{SinkExt, StreamExt};
use loco_rs::{app::AppContext, controller::Routes};
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::Deserialize;
use serde_json::{Value as JsonValue, json};
use tokio::sync::{Mutex, oneshot};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    middlewares::{
        JwtConfig, TokenKind,
        auth::ACCESS_COOKIE_NAME,
        verify_token,
    },
    services::exam_service::{self, CheatEventRequest},
};

type SplitSender = futures_util::stream::SplitSink<WebSocket, Message>;
type Registry = Mutex<HashMap<Uuid, (Uuid, oneshot::Sender<()>)>>;

static ACTIVE_SOCKETS: OnceLock<Registry> = OnceLock::new();

fn registry() -> &'static Registry {
    ACTIVE_SOCKETS.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Debug, Deserialize)]
pub struct WsQuery {
    #[serde(default)]
    pub token: Option<String>,
}

fn extract_token(query: &WsQuery, headers: &HeaderMap) -> Option<String> {
    if let Some(token) = query
        .token
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return Some(token.to_string());
    }
    if let Some(value) = headers.get(AUTHORIZATION).and_then(|v| v.to_str().ok()) {
        if let Some(rest) = value.strip_prefix("Bearer ") {
            let trimmed = rest.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    let jar = CookieJar::from_headers(headers);
    jar.get(ACCESS_COOKIE_NAME)
        .map(|c| c.value().to_string())
        .filter(|s| !s.is_empty())
}

async fn send_json(sender: &mut SplitSender, value: JsonValue) -> bool {
    sender
        .send(Message::Text(value.to_string().into()))
        .await
        .is_ok()
}

/// Native WebSocket endpoint: `/ws/exam/{session_id}`.
///
/// Server-authoritative timer ticks + anti-cheat event ingestion + single active
/// connection enforcement per exam session (newest connection replaces old one).
pub async fn exam_ws(
    State(ctx): State<AppContext>,
    Path(session_id): Path<Uuid>,
    Query(query): Query<WsQuery>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> AppResult<Response> {
    let token = extract_token(&query, &headers).ok_or_else(|| {
        AppError::Unauthorized("Token autentikasi diperlukan untuk koneksi WebSocket".to_string())
    })?;
    let cfg = JwtConfig::from_ctx(&ctx);
    let claims = verify_token(&token, TokenKind::Access, &cfg)?;
    let user_id = Uuid::parse_str(&claims.sub)
        .map_err(|_| AppError::Unauthorized("Token tidak valid".to_string()))?;

    let user_row = ctx
        .db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, status FROM users WHERE id = $1 AND deleted_at IS NULL",
            [user_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::Unauthorized("Akun pengguna tidak ditemukan".to_string()))?;
    let status: String = user_row.try_get("", "status")?;
    if status != "active" {
        return Err(AppError::Forbidden("Akun pengguna sedang tidak aktif".to_string()));
    }

    let snapshot = exam_service::ws_session_snapshot(&ctx.db, session_id).await?;
    if snapshot.user_id != user_id {
        return Err(AppError::Forbidden(
            "Anda hanya dapat terhubung ke WebSocket sesi ujian milik Anda sendiri".to_string(),
        ));
    }

    let db = ctx.db.clone();
    Ok(ws.on_upgrade(move |socket| handle_socket(socket, db, session_id, user_id)))
}

async fn handle_socket(
    socket: WebSocket,
    db: sea_orm::DatabaseConnection,
    session_id: Uuid,
    user_id: Uuid,
) {
    let conn_id = Uuid::new_v4();
    let (stop_tx, mut stop_rx) = oneshot::channel::<()>();

    {
        let mut map = registry().lock().await;
        if let Some((_old_conn, old_tx)) = map.insert(session_id, (conn_id, stop_tx)) {
            let _ = old_tx.send(());
        }
    }

    // Audit reconnect event (non-violation).
    let _ = exam_service::record_cheat_event(
        &db,
        Some(user_id),
        session_id,
        CheatEventRequest {
            event_type: "reconnect".to_string(),
            metadata: Some(json!({ "connection_id": conn_id.to_string() })),
        },
    )
    .await;

    let (mut sender, mut receiver) = socket.split();

    if let Ok(snap) = exam_service::ws_session_snapshot(&db, session_id).await {
        let _ = send_json(
            &mut sender,
            json!({
                "type": "connected",
                "session_id": session_id,
                "status": snap.status,
                "remaining_seconds": snap.remaining_seconds,
                "server_deadline_at": snap.server_deadline_at,
                "server_time": Utc::now(),
                "cheat_warnings_count": snap.cheat_warnings_count,
                "max_cheat_warnings": snap.max_cheat_warnings,
                "strict_anticheat": snap.strict_anticheat,
            }),
        )
        .await;
    }

    let mut ticker = tokio::time::interval(Duration::from_secs(1));
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut seq: u64 = 0;

    loop {
        tokio::select! {
            _ = &mut stop_rx => {
                let _ = send_json(&mut sender, json!({
                    "type": "session_replaced",
                    "session_id": session_id,
                    "message": "Koneksi baru terdeteksi pada sesi ini; koneksi lama diputus untuk menjaga sesi tunggal."
                })).await;
                let _ = sender.send(Message::Close(None)).await;
                break;
            }
            _ = ticker.tick() => {
                match exam_service::ws_session_snapshot(&db, session_id).await {
                    Ok(snap) => {
                        let mut current = snap;
                        if current.status == "in_progress" && current.remaining_seconds <= 0 {
                            if let Ok(true) = exam_service::auto_submit_if_expired(&db, session_id).await {
                                if let Ok(updated) = exam_service::ws_session_snapshot(&db, session_id).await {
                                    current = updated;
                                }
                            }
                        }
                        seq += 1;
                        let payload = json!({
                            "type": "timer_tick",
                            "session_id": session_id,
                            "seq": seq,
                            "status": current.status,
                            "remaining_seconds": current.remaining_seconds,
                            "server_deadline_at": current.server_deadline_at,
                            "server_time": Utc::now(),
                            "cheat_warnings_count": current.cheat_warnings_count,
                            "max_cheat_warnings": current.max_cheat_warnings,
                            "strict_anticheat": current.strict_anticheat,
                        });
                        if !send_json(&mut sender, payload).await {
                            break;
                        }
                        if current.status != "in_progress" {
                            let _ = send_json(&mut sender, json!({
                                "type": "session_ended",
                                "session_id": session_id,
                                "status": current.status,
                                "remaining_seconds": 0,
                                "server_time": Utc::now(),
                            })).await;
                            let _ = sender.send(Message::Close(None)).await;
                            break;
                        }
                    }
                    Err(_) => {
                        let _ = send_json(&mut sender, json!({
                            "type": "error",
                            "message": "Sesi ujian tidak ditemukan"
                        })).await;
                        break;
                    }
                }
            }
            incoming = receiver.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        let parsed: Option<JsonValue> = serde_json::from_str(text.as_str()).ok();
                        let Some(msg) = parsed else {
                            let _ = send_json(&mut sender, json!({
                                "type": "error",
                                "message": "Format pesan WebSocket harus JSON yang valid"
                            })).await;
                            continue;
                        };
                        let msg_type = msg.get("type").and_then(|v| v.as_str()).unwrap_or("");
                        match msg_type {
                            "ping" | "heartbeat" => {
                                let _ = send_json(&mut sender, json!({
                                    "type": "pong",
                                    "session_id": session_id,
                                    "server_time": Utc::now(),
                                })).await;
                            }
                            "cheat_event" => {
                                let event_type = msg
                                    .get("event_type")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_string();
                                let metadata = msg.get("metadata").cloned();
                                match exam_service::record_cheat_event(
                                    &db,
                                    Some(user_id),
                                    session_id,
                                    CheatEventRequest { event_type: event_type.clone(), metadata },
                                ).await {
                                    Ok(res) => {
                                        let action = res.action.clone();
                                        let closed = res.session_status != "in_progress" || action == "disqualified";
                                        let _ = send_json(&mut sender, json!({
                                            "type": "cheat_ack",
                                            "log_id": res.log_id,
                                            "event_type": res.event_type,
                                            "warnings_count": res.warnings_count,
                                            "max_cheat_warnings": res.max_cheat_warnings,
                                            "action": res.action,
                                            "session_status": res.session_status,
                                            "message": res.message,
                                        })).await;
                                        if closed {
                                            let _ = send_json(&mut sender, json!({
                                                "type": "session_ended",
                                                "session_id": session_id,
                                                "status": res.session_status,
                                                "remaining_seconds": 0,
                                                "server_time": Utc::now(),
                                            })).await;
                                            let _ = sender.send(Message::Close(None)).await;
                                            break;
                                        }
                                    }
                                    Err(err) => {
                                        let _ = send_json(&mut sender, json!({
                                            "type": "error",
                                            "message": err.to_string()
                                        })).await;
                                    }
                                }
                            }
                            "submit_request" | "sync_status" => {
                                let _ = send_json(&mut sender, json!({
                                    "type": "ack",
                                    "session_id": session_id,
                                    "server_time": Utc::now(),
                                })).await;
                            }
                            _ => {
                                let _ = send_json(&mut sender, json!({
                                    "type": "pong",
                                    "session_id": session_id,
                                    "server_time": Utc::now(),
                                })).await;
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => {
                        break;
                    }
                    Some(Ok(Message::Ping(_))) | Some(Ok(Message::Pong(_))) => {}
                    Some(Ok(Message::Binary(_))) => {}
                    Some(Err(_)) => {
                        break;
                    }
                }
            }
        }
    }

    // Cleanup registry entry only if this connection is still the registered one.
    {
        let mut map = registry().lock().await;
        let remove = map
            .get(&session_id)
            .map(|(cid, _)| *cid == conn_id)
            .unwrap_or(false);
        if remove {
            map.remove(&session_id);
        }
    }

    // Audit disconnect event (non-violation).
    let _ = exam_service::record_cheat_event(
        &db,
        Some(user_id),
        session_id,
        CheatEventRequest {
            event_type: "disconnect".to_string(),
            metadata: Some(json!({ "connection_id": conn_id.to_string() })),
        },
    )
    .await;
}

pub fn routes() -> Routes {
    Routes::new().add("/ws/exam/{session_id}", axum::routing::get(exam_ws))
}
