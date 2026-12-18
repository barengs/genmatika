#!/usr/bin/env bash
# UAT smoke test — menjalankan alur kritis GENMATIKA terhadap stack yang berjalan.
# Usage: BASE_URL=http://127.0.0.1:5150 ./scripts/uat_smoke.sh
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:5150}"
PASSWORD="${PASSWORD:-password123}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0

api() {
  local method="$1" path="$2" token="${3:-}" data="${4:-}"
  local args=(-s -o "$TMP/last_body" -w "%{http_code}" -X "$method" "${BASE_URL}${path}")
  [[ -n "$token" ]] && args+=(-H "Authorization: Bearer ${token}")
  if [[ -n "$data" ]]; then
    args+=(-H "Content-Type: application/json" -d "$data")
  fi
  curl "${args[@]}"
}

check_status() {
  local name="$1" actual="$2" expected="$3"
  if [[ "$actual" == "$expected" ]]; then
    printf '  ✓ %s (%s)\n' "$name" "$actual" >&2
    PASS=$((PASS + 1))
  else
    printf '  ✗ %s — got %s, expected %s\n' "$name" "$actual" "$expected" >&2
    head -c 400 "$TMP/last_body" >&2 || true
    echo
    FAIL=$((FAIL + 1))
  fi
}

check_field() {
  local name="$1" field="$2" expected="$3"
  local value
  value="$(jq -r "$field // empty" "$TMP/last_body")"
  if [[ "$value" == "$expected" ]]; then
    printf '  ✓ %s\n' "$name" >&2
    PASS=$((PASS + 1))
  else
    printf '  ✗ %s — got %s, expected %s\n' "$name" "$value" "$expected" >&2
    FAIL=$((FAIL + 1))
  fi
}

login() {
  local email="$1"
  local status
  status="$(api POST /api/v1/auth/login "" "{\"email\":\"${email}\",\"password\":\"${PASSWORD}\"}")"
  check_status "login ${email}" "$status" "200"
  jq -r '.data.access_token' "$TMP/last_body"
}

echo "GENMATIKA UAT smoke — ${BASE_URL}"
echo "── Health & Public"
check_status "health ready" "$(api GET /api/v1/health/ready)" "200"
check_status "daily quote" "$(api GET /api/v1/inspire/quotes/daily)" "200"
check_status "public alumni" "$(api GET /api/v1/public/alumni)" "200"
check_status "job board" "$(api GET /api/v1/jobs)" "200"

echo "── Autentikasi & RBAC"
ADMIN="$(login admin@genmatika.id)"
STUDENT="$(login siswa@genmatika.id)"
ALUMNI="$(login alumni@genmatika.id)"
RECRUITER="$(login recruiter@genmatika.id)"
EDITOR="$(login content_editor@genmatika.id)"
MENTOR="$(login mentor@genmatika.id)"

check_status "me (siswa)" "$(api GET /api/v1/auth/me "$STUDENT")" "200"
check_field "role siswa" '.data.roles[0]' "student"

echo "── GM-CAREER (asesmen privat)"
status="$(api GET /api/v1/career/assessment-types "$STUDENT")"
check_status "katalog instrumen" "$status" "200"
status="$(api POST /api/v1/career/assessments/riasec/start "$STUDENT")"
check_status "mulai asesmen RIASEC" "$status" "201"
SESSION="$(jq -r '.data.session_id' "$TMP/last_body")"
RESPONSES="$(jq -c '[.data.items[] | {item_id: .id, value: 5}]' "$TMP/last_body")"
status="$(api POST "/api/v1/career/sessions/${SESSION}/submit" "$STUDENT" "{\"responses\":${RESPONSES}}")"
check_status "submit asesmen" "$status" "200"
DISCLAIMER="$(jq -r '.data.career_roadmap.disclaimer' "$TMP/last_body")"
if [[ "$DISCLAIMER" == *indikatif* && "$DISCLAIMER" == *"bukan keputusan mutlak"* ]]; then
  printf '  ✓ disclaimer hasil indikatif\n' >&2
  PASS=$((PASS + 1))
else
  printf '  ✗ disclaimer hasil — %s\n' "$DISCLAIMER" >&2
  FAIL=$((FAIL + 1))
fi

echo "── Alumni, Talent & Job Board"
check_status "profil alumni" "$(api GET /api/v1/alumni/profile "$ALUMNI")" "200"
check_status "talent search" "$(api GET '/api/v1/talent?open_to_work=true' "$RECRUITER")" "200"
check_status "lamaran saya" "$(api GET /api/v1/job-applications "$ALUMNI")" "200"

echo "── GM-INSPIRE"
status="$(api POST /api/v1/inspire/reflections "$STUDENT" '{"content":"UAT smoke reflection — terus belajar AI.","mood_tag":"senang"}')"
check_status "jurnal refleksi" "$status" "201"
check_field "poin refleksi" '.data.points_awarded' "10"
check_status "pencapaian" "$(api GET /api/v1/users/me/achievements "$STUDENT")" "200"
check_status "konten editor" "$(api GET /api/v1/inspire/reports "$EDITOR")" "200"

echo "── AI Engine"
status="$(api POST /api/v1/ai/chat "$STUDENT" '{"message":"Jelaskan AI literacy untuk siswa"}')"
check_status "GEN-Bot chat" "$status" "200"
check_field "provider AI" '.data.provider' "grounded-local"
check_status "kuota AI" "$(api GET /api/v1/ai/quota "$STUDENT")" "200"
check_status "audit AI" "$(api GET /api/v1/ai/usage?limit=5 "$STUDENT")" "200"
check_status "draf esai mentor" "$(api GET /api/v1/ai/essay-drafts "$MENTOR")" "200"
check_status "metrik admin" "$(api GET /api/v1/metrics "$ADMIN")" "200"

echo "── Ringkasan: ${PASS} lulus, ${FAIL} gagal"
[[ "$FAIL" -eq 0 ]] || exit 1
