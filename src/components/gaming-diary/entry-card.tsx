"use client";

import {
  Clock,
  ExternalLink,
  Heart,
  Languages,
  ListPlus,
  MoreVertical,
  Pencil,
  Play,
  Trash2,
  Video,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { GameCover } from "@/components/game-cover";
import {
  PLATFORMS,
  STATUSES,
  averageScore,
  formatHours,
  scoreLabel,
} from "@/lib/gaming-diary";
import type { GameEntry } from "@/lib/gaming-diary-types";
import { steamSearchUrl, steamStoreUrl } from "@/lib/steam-covers";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<GameEntry["status"], string> = {
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  playing: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  dropped: "bg-red-500/15 text-red-700 dark:text-red-400",
  planned: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
};

function formatLanguages(languages: string[]): string {
  if (languages.length <= 2) return languages.join(", ");
  return `${languages.slice(0, 2).join(", ")} +${languages.length - 2}`;
}

export function ScoreRing({ score }: { score: number }) {
  const clamped = Math.min(10, Math.max(0, score));
  const deg = Math.round(clamped * 36);
  const color =
    clamped >= 8 ? "#10b981" : clamped >= 5 ? "#f59e0b" : "#ef4444";
  const rated = clamped > 0;
  return (
    <div
      role="img"
      aria-label={rated ? `Оценка ${clamped.toFixed(1)} из 10` : "Без оценки"}
      className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full"
      style={{
        background: rated
          ? `conic-gradient(${color} ${deg}%, hsl(var(--muted)) ${deg}%)`
          : "hsl(var(--muted))",
      }}
    >
      <div className="grid h-[52px] w-[52px] place-items-center rounded-full bg-card">
        <span className="text-base font-bold tabular-nums leading-none">
          {rated ? clamped.toFixed(1) : "—"}
        </span>
        <span className="text-[10px] leading-none text-muted-foreground">
          из 10
        </span>
      </div>
    </div>
  );
}

export function EntryCard({
  entry,
  onOpen,
  onEdit,
  onDelete,
  onToggleFavorite,
  onMoveToBacklog,
  onStartPlaying,
  layout = "list",
}: {
  entry: GameEntry;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onMoveToBacklog?: () => void;
  onStartPlaying?: () => void;
  layout?: "list" | "tile";
}) {
  const isTile = layout === "tile";
  const score = averageScore(entry);
  const statusLabel = STATUSES.find((s) => s.value === entry.status)?.label ?? "";
  const platformLabel =
    PLATFORMS.find((p) => p.value === entry.platform)?.label ?? "";
  const steamHref = entry.steamAppId
    ? steamStoreUrl(entry.steamAppId)
    : steamSearchUrl(entry.title);

  return (
    <div
      className={cn(
        "group relative flex flex-col rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md",
        isTile && "h-full"
      )}
    >
      {(entry.cover || entry.steamAppId) && (
        <GameCover
          src={entry.cover}
          appId={entry.steamAppId}
          title={entry.title}
          quality="hero"
          className={cn(
            "-mx-4 -mt-4 mb-4 w-full rounded-t-xl",
            isTile ? "aspect-[16/9]" : "aspect-[16/7]"
          )}
        />
      )}
      <div className="flex items-start gap-4">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 items-start gap-4 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Открыть разбор: ${entry.title}`}
        >
          <ScoreRing score={score} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-base font-semibold leading-snug">
                {entry.title}
              </h3>
              {entry.favorite && (
                <Heart
                  aria-label="Любимая игра"
                  className="h-4 w-4 shrink-0 fill-red-500 text-red-500"
                />
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 font-medium",
                  STATUS_STYLES[entry.status]
                )}
              >
                {statusLabel}
              </span>
              <span>{platformLabel}</span>
              {entry.hours > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden />
                  {formatHours(entry.hours)}
                </span>
              )}
              {!isTile && entry.languages.length > 0 && (
                <span
                  className="inline-flex items-center gap-1"
                  title={entry.languages.join(", ")}
                >
                  <Languages className="h-3 w-3" aria-hidden />
                  {formatLanguages(entry.languages)}
                </span>
              )}
              {!isTile && entry.videos.length > 0 && (
                <span
                  className="inline-flex items-center gap-1"
                  title={`Видео: ${entry.videos.length}`}
                >
                  <Video className="h-3 w-3" aria-hidden />
                  {entry.videos.length}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {scoreLabel(score)}
            </p>
          </div>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-1 -mt-1 shrink-0 text-muted-foreground"
              aria-label={`Действия с записью ${entry.title}`}
            >
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden /> Редактировать
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onToggleFavorite}>
              <Heart aria-hidden />
              {entry.favorite ? "Убрать из любимых" : "В любимые"}
            </DropdownMenuItem>
            {entry.status !== "planned" && onMoveToBacklog && (
              <DropdownMenuItem onSelect={onMoveToBacklog}>
                <ListPlus aria-hidden /> Хочу поиграть
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 aria-hidden /> Удалить
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {!isTile && (entry.review.trim().length > 0 || entry.description) && (
        <button
          type="button"
          onClick={onOpen}
          className="mt-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {entry.review.trim().length > 0 && (
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {entry.review.trim()}
            </p>
          )}
          {entry.description && (
            <p
              className={cn(
                "line-clamp-2 text-muted-foreground",
                entry.review.trim().length > 0
                  ? "mt-1 text-xs"
                  : "text-sm"
              )}
            >
              {entry.description}
            </p>
          )}
        </button>
      )}

      {!isTile && entry.screenshots.length > 0 && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Открыть скриншоты: ${entry.title}`}
          className="mt-3 grid grid-cols-3 gap-1.5 overflow-hidden rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {entry.screenshots.slice(0, 3).map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${src}-${index}`}
              src={src}
              alt={`Скриншот ${index + 1}: ${entry.title}`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="aspect-video w-full rounded-md border object-cover transition-opacity hover:opacity-90"
            />
          ))}
        </button>
      )}

      {!isTile && (entry.pros.length > 0 || entry.cons.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {entry.pros.slice(0, 2).map((p, i) => (
            <Badge
              key={`pro-${i}`}
              variant="outline"
              className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
            >
              + {p.length > 24 ? `${p.slice(0, 24)}…` : p}
            </Badge>
          ))}
          {entry.cons.slice(0, 2).map((c, i) => (
            <Badge
              key={`con-${i}`}
              variant="outline"
              className="border-red-500/40 text-red-700 dark:text-red-400"
            >
              − {c.length > 24 ? `${c.slice(0, 24)}…` : c}
            </Badge>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        {entry.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {(isTile ? entry.tags.slice(0, 3) : entry.tags).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
              >
                {tag}
              </span>
            ))}
            {isTile && entry.tags.length > 3 && (
              <span className="text-xs text-muted-foreground">
                +{entry.tags.length - 3}
              </span>
            )}
          </div>
        ) : (
          <span />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {entry.status === "planned" && onStartPlaying && (
            <Button
              type="button"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={onStartPlaying}
            >
              <Play className="h-3.5 w-3.5" aria-hidden /> Начать играть
            </Button>
          )}
          <a
            href={steamHref}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {entry.steamAppId ? "Открыть в Steam" : "Найти в Steam"}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </div>
    </div>
  );
}
