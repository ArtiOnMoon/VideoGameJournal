"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PlayCircle, X } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GameVideo } from "@/lib/gaming-diary-types";

function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|$)/i.test(url);
}

/** Видеоплеер: поддерживает mp4/webm (Nintendo, старый Steam) и HLS (Steam). */
export function TrailerPlayer({
  video,
  poster,
  title,
  className,
}: {
  video: GameVideo;
  poster?: string | null;
  title: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = failedUrl === video.url;

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const url = video.url;
    const fail = () => setFailedUrl(url);
    if (!isHlsUrl(url)) {
      element.src = url;
      return;
    }

    let destroyed = false;
    let hlsInstance: { destroy: () => void } | null = null;

    import("hls.js")
      .then(({ default: Hls }) => {
        if (destroyed) return;
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hlsInstance = hls;
          hls.loadSource(url);
          hls.attachMedia(element);
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) fail();
          });
        } else if (element.canPlayType("application/vnd.apple.mpegurl")) {
          element.src = url;
        } else {
          fail();
        }
      })
      .catch(() => {
        if (!destroyed) fail();
      });

    return () => {
      destroyed = true;
      hlsInstance?.destroy();
    };
  }, [video.url]);

  if (failed) {
    return (
      <div
        className={
          className ??
          "flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-lg border bg-muted p-4 text-center text-xs text-muted-foreground"
        }
      >
        <span>Не удалось загрузить видео.</span>
        <a
          href={video.url}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Открыть ролик в новой вкладке
        </a>
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      controls
      playsInline
      preload="metadata"
      poster={poster ?? video.poster ?? undefined}
      aria-label={video.name ?? `Трейлер: ${title}`}
      className={className ?? "aspect-video w-full rounded-lg border bg-black"}
      onError={() => setFailedUrl(video.url)}
    />
  );
}

export function GameMediaGallery({
  title,
  screenshots,
  videos,
}: {
  title: string;
  screenshots: string[];
  videos: GameVideo[];
}) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const shots = screenshots.slice(0, 12);
  const activeVideo = videos[0] ?? null;

  if (shots.length === 0 && videos.length === 0) return null;

  const openIndex = lightboxIndex;
  const activeShot = openIndex !== null ? shots[openIndex] : null;

  return (
    <div className="space-y-3">
      {videos.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold">
            <PlayCircle className="h-4 w-4" aria-hidden /> Видео
          </h4>
          {activeVideo && (
            <TrailerPlayer
              video={activeVideo}
              title={title}
              poster={shots[0] ?? null}
            />
          )}
          {activeVideo?.name && (
            <p className="text-xs text-muted-foreground">{activeVideo.name}</p>
          )}
          {videos.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {videos.slice(1).map((video, index) => (
                <a
                  key={`${video.url}-${index}`}
                  href={video.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
                >
                  {video.name ? `Ролик ${index + 2}: ${video.name}` : `Ролик ${index + 2}`}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {shots.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-sm font-semibold">Скриншоты</h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {shots.map((src, index) => (
              <button
                key={`${src}-${index}`}
                type="button"
                onClick={() => setLightboxIndex(index)}
                aria-label={`Открыть скриншот ${index + 1}: ${title}`}
                className="overflow-hidden rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`Скриншот ${index + 1}: ${title}`}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-video w-full object-cover transition-opacity hover:opacity-90"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={activeShot !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setLightboxIndex(null);
        }}
      >
        <DialogContent className="max-w-4xl border-none bg-transparent p-0 shadow-none [&>button]:hidden">
          <DialogTitle className="sr-only">
            Скриншот: {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {openIndex !== null
              ? `Скриншот ${openIndex + 1} из ${shots.length}`
              : ""}
          </DialogDescription>
          {activeShot && openIndex !== null && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeShot}
                alt={`Скриншот ${openIndex + 1}: ${title}`}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-full rounded-lg border bg-black object-contain"
              />
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Закрыть"
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
              {shots.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (openIndex - 1 + shots.length) % shots.length
                      )
                    }
                    aria-label="Предыдущий скриншот"
                    className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((openIndex + 1) % shots.length)
                    }
                    aria-label="Следующий скриншот"
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden />
                  </button>
                </>
              )}
              <p className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-0.5 text-xs text-white">
                {openIndex + 1} / {shots.length}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
