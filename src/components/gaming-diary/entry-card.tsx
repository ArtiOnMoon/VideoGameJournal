"use client";

import Image from "next/image";
import { Clock, Heart, MoreVertical, Pencil, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  PLATFORMS,
  STATUSES,
  averageScore,
  formatHours,
  scoreLabel,
} from "@/lib/gaming-diary";
import type { GameEntry } from "@/lib/gaming-diary-types";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<GameEntry["status"], string> = {
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  playing: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  dropped: "bg-red-500/15 text-red-700 dark:text-red-400",
  planned: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
};

export function ScoreRing({ score }: { score: number }) {
  const clamped = Math.min(10, Math.max(0, score));
  const deg = Math.round(clamped * 36);
  const color =
    clamped >= 8 ? "#10b981" : clamped >= 5 ? "#f59e0b" : "#ef4444";
  return (
    <div
      role="img"
      aria-label={`Оценка ${clamped.toFixed(1)} из 10`}
      className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full"
      style={{
        background: `conic-gradient(${color} ${deg}%, hsl(var(--muted)) ${deg}%)`,
      }}
    >
      <div className="grid h-[52px] w-[52px] place-items-center rounded-full bg-card">
        <span className="text-base font-bold tabular-nums leading-none">
          {clamped.toFixed(1)}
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
}: {
  entry: GameEntry;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}) {
  const score = averageScore(entry);
  const statusLabel = STATUSES.find((s) => s.value === entry.status)?.label ?? "";
  const platformLabel =
    PLATFORMS.find((p) => p.value === entry.platform)?.label ?? "";

  return (
    <div className="group relative flex flex-col rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      {entry.cover && (
        <Image
          src={entry.cover}
          alt=""
          width={920}
          height={430}
          sizes="(max-width: 896px) 100vw, 860px"
          className="-mx-4 -mt-4 mb-4 aspect-[460/215] w-full rounded-t-xl object-cover"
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
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 aria-hidden /> Удалить
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {(entry.review.trim().length > 0 || entry.description) && (
        <button
          type="button"
          onClick={onOpen}
          className="mt-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {entry.review.trim() || entry.description}
          </p>
        </button>
      )}

      {(entry.pros.length > 0 || entry.cons.length > 0) && (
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

      {entry.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {entry.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
