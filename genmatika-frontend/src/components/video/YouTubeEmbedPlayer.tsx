"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Youtube } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement,
        config: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  getCurrentTime?: () => number;
  getDuration?: () => number;
  destroy?: () => void;
}

export function extractYouTubeVideoId(urlOrId?: string | null): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

interface YouTubeEmbedPlayerProps {
  videoIdOrUrl: string;
  title: string;
  initialWatchedSeconds?: number;
  isCompleted?: boolean;
  onSyncProgress?: (watchedSeconds: number, completed: boolean) => void;
}

export function YouTubeEmbedPlayer({
  videoIdOrUrl,
  title,
  initialWatchedSeconds = 0,
  isCompleted = false,
  onSyncProgress,
}: YouTubeEmbedPlayerProps) {
  const videoId = extractYouTubeVideoId(videoIdOrUrl);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [watched, setWatched] = useState(initialWatchedSeconds);
  const [apiReady, setApiReady] = useState(false);

  useEffect(() => {
    setWatched(initialWatchedSeconds);
  }, [initialWatchedSeconds, videoId]);

  useEffect(() => {
    if (!videoId || typeof window === "undefined") return;

    const loadScript = () => {
      if (window.YT?.Player) {
        setApiReady(true);
        return;
      }
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.body.appendChild(script);
      }
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        setApiReady(true);
      };
    };

    loadScript();
  }, [videoId]);

  useEffect(() => {
    if (!apiReady || !videoId || !hostRef.current || !window.YT?.Player) return;

    const mountNode = document.createElement("div");
    hostRef.current.innerHTML = "";
    hostRef.current.appendChild(mountNode);

    const reportProgress = (player: YTPlayerInstance, forceComplete = false) => {
      const current = Math.floor(player.getCurrentTime?.() ?? 0);
      const duration = Math.floor(player.getDuration?.() ?? 0);
      setWatched((prev) => Math.max(prev, current));
      const reachedThreshold = duration > 0 && current / duration >= 0.85;
      onSyncProgress?.(Math.max(current, watched), forceComplete || reachedThreshold);
    };

    const player = new window.YT.Player(mountNode, {
      videoId,
      playerVars: {
        rel: 0,
        modestbranding: 1,
        start: Math.max(0, initialWatchedSeconds),
      },
      events: {
        onStateChange: (event) => {
          const states = window.YT?.PlayerState;
          if (!states) return;
          if (event.data === states.PLAYING) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            intervalRef.current = setInterval(() => reportProgress(event.target, false), 15000);
          } else if (event.data === states.PAUSED) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            reportProgress(event.target, false);
          } else if (event.data === states.ENDED) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            reportProgress(event.target, true);
          }
        },
      },
    });

    playerRef.current = player;

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      try {
        player.destroy?.();
      } catch {
        // Ignore teardown race
      }
    };
  }, [apiReady, videoId]);

  if (!videoId) {
    return (
      <div className="flex aspect-video items-center justify-center rounded border border-dashed border-[var(--border-subtle)] bg-slate-100 text-sm text-[var(--text-muted)]">
        Tautan video YouTube tidak valid
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded bg-slate-950">
        {apiReady ? (
          <div ref={hostRef} className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
        ) : (
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3 text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Youtube className="h-4 w-4 text-[#DC2626]" />
            YouTube External Player
          </span>
          {onSyncProgress && (
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" />
              Progres tonton: {Math.floor(watched / 60)}m {watched % 60}d
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!onSyncProgress && !isCompleted ? (
            <Badge variant="outline">Mode Pratinjau Video</Badge>
          ) : isCompleted ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Selesai Dipelajari
            </Badge>
          ) : (
            onSyncProgress && (
              <Button
                size="sm"
                variant="success"
                onClick={() => onSyncProgress(Math.max(watched, 60), true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tandai Selesai
              </Button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
