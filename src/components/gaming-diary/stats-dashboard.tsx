"use client";

import { Heart, Sparkles, Timer, Trophy } from "lucide-react";

import {
  PLATFORMS,
  averageScore,
  formatHours,
} from "@/lib/gaming-diary";
import type { GameStats } from "@/lib/gaming-diary-types";
import { cn } from "@/lib/utils";

export function StatsDashboard({
  stats,
  onOpenEntry,
}: {
  stats: GameStats;
  onOpenEntry: (id: string) => void;
}) {
  const {
    total,
    avg,
    best,
    hoursTotal,
    favorites,
    platformBars,
    statusCounts,
    topTags,
  } = stats;

  if (total === 0) return null;

  const tiles = [
    {
      label: "Записей",
      value: String(total),
      icon: Sparkles,
    },
    {
      label: "Средний балл",
      value: avg.toFixed(1),
      icon: Trophy,
    },
    {
      label: "Часов в играх",
      value: formatHours(hoursTotal),
      icon: Timer,
    },
    {
      label: "Любимых",
      value: String(favorites),
      icon: Heart,
    },
  ];

  const maxPlatformCount = Math.max(1, ...platformBars.map((p) => p.count));
  const maxStatusCount = Math.max(1, ...statusCounts.map((s) => s.count));

  return (
    <section aria-label="Статистика дневника" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-xl border bg-card p-4"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="truncate text-lg font-bold tabular-nums leading-tight">
                {value}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {best && (
          <div className="rounded-xl border bg-card p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="h-4 w-4 text-amber-500" aria-hidden />
              Лучшая оценка
            </h3>
            <button
              type="button"
              onClick={() => onOpenEntry(best.id)}
              className="mt-2 flex w-full items-center justify-between gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">{best.title}</span>
                <span className="text-xs text-muted-foreground">
                  {PLATFORMS.find((p) => p.value === best.platform)?.label}
                </span>
              </span>
              <span className="shrink-0 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {averageScore(best).toFixed(1)}
              </span>
            </button>
          </div>
        )}

        {platformBars.length > 0 && (
          <div className="rounded-xl border bg-card p-4">
            <h3 className="text-sm font-semibold">Платформы</h3>
            <ul className="mt-3 space-y-2">
              {platformBars.map(({ platform, count, percent }) => (
                <li key={platform} className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span>
                      {PLATFORMS.find((p) => p.value === platform)?.label}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${Math.round((count / maxPlatformCount) * 100)}%` }}
                    />
                  </div>
                  <span className="sr-only">{percent}% записей</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold">Статусы</h3>
          <ul className="mt-3 space-y-2">
            {statusCounts
              .filter((s) => s.count > 0)
              .map(({ status, label, count }) => (
                <li key={status} className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span>{label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        status === "completed" && "bg-emerald-500",
                        status === "playing" && "bg-sky-500",
                        status === "dropped" && "bg-red-500",
                        status === "planned" && "bg-violet-500"
                      )}
                      style={{ width: `${Math.round((count / maxStatusCount) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
          </ul>
        </div>

        {topTags.length > 0 && (
          <div className="rounded-xl border bg-card p-4">
            <h3 className="text-sm font-semibold">Частые теги</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {topTags.map(({ tag, count }) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
                >
                  {tag}
                  <span className="tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
