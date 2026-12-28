"use client";

import { useMemo, useState } from "react";
import { Gamepad2 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  isSteamCoverUrl,
  steamCoverCandidates,
  type SteamCoverQuality,
} from "@/lib/steam-covers";

interface GameCoverProps {
  src?: string | null;
  appId?: number | null;
  title?: string;
  alt?: string;
  className?: string;
  quality?: SteamCoverQuality;
  priority?: boolean;
}

/**
 * Отказоустойчивая обложка:
 * — для игр Steam берёт изображение высокого разрешения (hero/capsule);
 * — при ошибке перебирает запасные варианты (capsule → header);
 * — для произвольных/битых URL показывает аккуратную заглушку.
 */
export function GameCover({
  src,
  appId,
  title,
  alt,
  className,
  quality = "hero",
  priority = false,
}: GameCoverProps) {
  const candidates = useMemo(() => {
    const list: string[] = [];
    const steam =
      typeof appId === "number" && Number.isInteger(appId) && appId > 0
        ? steamCoverCandidates(appId, quality)
        : [];
    const custom = src && src.startsWith("https://") ? src : null;

    if (custom) {
      if (steam.length > 0 && isSteamCoverUrl(custom)) {
        // Ссылка на старую маленькую обложку Steam — сначала пробуем HQ.
        list.push(...steam);
        if (!list.includes(custom)) list.push(custom);
      } else if (appId) {
        // Пользовательская обложка важнее, Steam-варианты — запасные.
        list.push(custom);
        for (const url of steam) if (!list.includes(url)) list.push(url);
      } else {
        list.push(custom);
      }
    } else {
      list.push(...steam);
    }
    return list;
  }, [src, appId, quality]);

  const key = candidates.join("|");
  const [failState, setFailState] = useState<{ key: string; index: number }>({
    key: "",
    index: 0,
  });
  const index = failState.key === key ? failState.index : 0;
  const current = index < candidates.length ? candidates[index] : undefined;

  if (!current) {
    const label = alt || title;
    return (
      <div
        role={label ? "img" : undefined}
        aria-label={label || undefined}
        aria-hidden={label ? undefined : true}
        className={cn(
          "grid place-items-center bg-gradient-to-br from-primary/25 via-muted to-secondary text-muted-foreground",
          className
        )}
      >
        <Gamepad2 className="h-6 w-6" aria-hidden />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={current}
      alt={alt ?? ""}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn("object-cover", className)}
      onError={() => {
        setFailState((state) => ({
          key,
          index:
            (state.key === key ? state.index : 0) + 1,
        }));
      }}
    />
  );
}
