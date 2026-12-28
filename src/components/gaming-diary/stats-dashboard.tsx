"use client";

import { useMemo } from "react";
import { Heart, Sparkles, Timer, Trophy } from "lucide-react";
import {
  Bar,
  BarChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  CRITERIA,
  PLATFORMS,
  averageScore,
  formatHours,
} from "@/lib/gaming-diary";
import type { GameEntry, GameStats } from "@/lib/gaming-diary-types";
import { buildWordCloud, type WordCount } from "@/lib/word-cloud";
import { cn } from "@/lib/utils";

function WordCloud({
  title,
  words,
  tone,
  onSelectWord,
}: {
  title: string;
  words: WordCount[];
  tone: "pro" | "con";
  onSelectWord?: (word: string) => void;
}) {
  if (words.length === 0) return null;
  const maxCount = Math.max(1, ...words.map((w) => w.count));
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        {words.map(({ word, count }) => {
          const ratio = count / maxCount;
          const fontSize = 12 + Math.round(ratio * 14);
          const opacity = 0.55 + ratio * 0.45;
          return (
            <button
              key={word}
              type="button"
              title={`«${word}» — ${count} ${
                count === 1 ? "упоминание" : "упоминаний"
              }. Нажмите, чтобы отфильтровать дневник.`}
              onClick={() => onSelectWord?.(word)}
              className={cn(
                "rounded-full px-2 py-0.5 font-semibold leading-tight transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tone === "pro"
                  ? "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                  : "bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-400"
              )}
              style={{ fontSize, opacity }}
            >
              {word}
              <span className="ml-1 align-super text-[10px] font-normal tabular-nums opacity-70">
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StatsDashboard({
  entries,
  stats,
  onOpenEntry,
  onSelectWord,
}: {
  entries: GameEntry[];
  stats: GameStats;
  onOpenEntry: (id: string) => void;
  onSelectWord?: (word: string) => void;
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

  const ratedEntries = useMemo(
    () => entries.filter((entry) => averageScore(entry) > 0),
    [entries]
  );

  const criteriaData = useMemo(
    () =>
      CRITERIA.map(({ key, label }) => {
        const value =
          ratedEntries.length > 0
            ? ratedEntries.reduce((sum, entry) => sum + entry.scores[key], 0) /
              ratedEntries.length
            : 0;
        return { criterion: label, score: Math.round(value * 10) / 10 };
      }),
    [ratedEntries]
  );

  const tagPreferenceData = useMemo(() => {
    const byTag = new Map<string, { total: number; count: number }>();
    for (const entry of ratedEntries) {
      const score = averageScore(entry);
      for (const tag of entry.tags) {
        const item = byTag.get(tag) ?? { total: 0, count: 0 };
        item.total += score;
        item.count += 1;
        byTag.set(tag, item);
      }
    }
    return [...byTag.entries()]
      .map(([tag, { total: sum, count }]) => ({
        tag,
        score: Math.round((sum / count) * 10) / 10,
        count,
      }))
      .sort(
        (a, b) =>
          b.score - a.score || b.count - a.count || a.tag.localeCompare(b.tag, "ru")
      )
      .slice(0, 6);
  }, [ratedEntries]);

  const prosCloud = useMemo(
    () => buildWordCloud(entries.flatMap((entry) => entry.pros), 22),
    [entries]
  );
  const consCloud = useMemo(
    () => buildWordCloud(entries.flatMap((entry) => entry.cons), 22),
    [entries]
  );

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

      {ratedEntries.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border bg-card p-4">
            <h3 className="text-sm font-semibold">Профиль по критериям</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Что вы больше всего цените в играх (средние оценки)
            </p>
            <div className="mt-2 h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={criteriaData} outerRadius="64%">
                  <PolarGrid />
                  <PolarAngleAxis
                    dataKey="criterion"
                    tick={{ fontSize: 10, fill: "currentColor" }}
                  />
                  <PolarRadiusAxis
                    domain={[0, 10]}
                    tick={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value} / 10`, "Средний балл"]}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Radar
                    name="Средний балл"
                    dataKey="score"
                    stroke="#8b5cf6"
                    fill="#8b5cf6"
                    fillOpacity={0.35}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {tagPreferenceData.length > 0 && (
            <div className="rounded-xl border bg-card p-4">
              <h3 className="text-sm font-semibold">Предпочтения по жанрам</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Средняя оценка ваших игр с тегом
              </p>
              <div className="mt-2 h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={tagPreferenceData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, bottom: 4, left: 4 }}
                  >
                    <XAxis type="number" domain={[0, 10]} hide />
                    <YAxis
                      type="category"
                      dataKey="tag"
                      width={124}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      tickFormatter={(value: string) =>
                        value.length > 15 ? `${value.slice(0, 14)}…` : value
                      }
                    />
                    <Tooltip
                      formatter={(value) => [`${value} / 10`, "Средний балл"]}
                      contentStyle={{
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar
                      dataKey="score"
                      fill="#8b5cf6"
                      radius={[0, 4, 4, 0]}
                      barSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {(prosCloud.length > 0 || consCloud.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          <WordCloud
            title="Облако плюсов"
            words={prosCloud}
            tone="pro"
            onSelectWord={onSelectWord}
          />
          <WordCloud
            title="Облако минусов"
            words={consCloud}
            tone="con"
            onSelectWord={onSelectWord}
          />
        </div>
      )}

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
                      style={{
                        width: `${Math.round((count / maxPlatformCount) * 100)}%`,
                      }}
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
                      style={{
                        width: `${Math.round((count / maxStatusCount) * 100)}%`,
                      }}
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
