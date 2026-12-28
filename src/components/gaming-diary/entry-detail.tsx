"use client";

import { Clock, ExternalLink, Heart, Languages, Monitor } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GameCover } from "@/components/game-cover";
import { GameMediaGallery } from "@/components/gaming-diary/game-media-gallery";
import {
  CRITERIA,
  PLATFORMS,
  STATUSES,
  averageScore,
  formatDate,
  formatHours,
  scoreLabel,
} from "@/lib/gaming-diary";
import type { GameEntry, PcRequirementSpec } from "@/lib/gaming-diary-types";
import { formatRequirementSpec } from "@/lib/pc-hardware";
import { steamSearchUrl, steamStoreUrl } from "@/lib/steam-covers";
import { cn } from "@/lib/utils";

function ScoreRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {value > 0 ? value : "—"}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            value >= 8 ? "bg-emerald-500" : value >= 5 ? "bg-amber-500" : "bg-red-500"
          )}
          style={{ width: `${value * 10}%` }}
        />
      </div>
    </div>
  );
}

function ListBlock({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "pro" | "con";
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="space-y-1">
        {items.map((item, i) => (
          <li key={`${item}-${i}`} className="flex items-start gap-2 text-sm">
            <span
              aria-hidden
              className={cn(
                "mt-0.5 font-bold",
                tone === "pro" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              )}
            >
              {tone === "pro" ? "+" : "−"}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RequirementBlock({
  title,
  spec,
}: {
  title: string;
  spec: PcRequirementSpec | null;
}) {
  if (!spec) return null;
  const lines = formatRequirementSpec(spec);
  if (lines.length === 0) return null;
  return (
    <div className="space-y-1 rounded-lg border p-3 text-xs">
      <p className="font-semibold">{title}</p>
      <ul className="space-y-1 text-muted-foreground">
        {lines.map((line, index) => (
          <li key={`${line}-${index}`}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

export function EntryDetail({
  entry,
  open,
  onOpenChange,
  onEdit,
}: {
  entry: GameEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
}) {
  if (!entry) return null;

  const total = averageScore(entry);
  const statusLabel =
    STATUSES.find((s) => s.value === entry.status)?.label ?? "";
  const platformLabel =
    PLATFORMS.find((p) => p.value === entry.platform)?.label ?? "";
  const steamHref = entry.steamAppId
    ? steamStoreUrl(entry.steamAppId)
    : steamSearchUrl(entry.title);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="text-xl">{entry.title}</DialogTitle>
            {entry.favorite && (
              <Heart
                aria-label="Любимая игра"
                className="h-5 w-5 fill-red-500 text-red-500"
              />
            )}
          </div>
          <DialogDescription>
            {statusLabel} · {platformLabel}
            {entry.hours > 0 && (
              <span className="inline-flex items-center gap-1">
                {" · "}
                <Clock className="inline h-3 w-3" aria-hidden />
                {formatHours(entry.hours)}
              </span>
            )}
            {" · "}
            {formatDate(entry.date)}
          </DialogDescription>
        </DialogHeader>

        {(entry.cover || entry.steamAppId) && (
          <GameCover
            src={entry.cover}
            appId={entry.steamAppId}
            title={entry.title}
            alt={`Обложка: ${entry.title}`}
            quality="hero"
            priority
            className="aspect-[16/7] w-full rounded-lg border"
          />
        )}

        <div className="flex items-center gap-4 rounded-xl border p-4">
          <div
            role="img"
            aria-label={
              total > 0
                ? `Итоговая оценка ${total.toFixed(1)} из 10`
                : "Без оценки"
            }
            className="grid h-16 w-16 shrink-0 place-items-center rounded-xl"
            style={{
              background:
                total > 0
                  ? `conic-gradient(#8b5cf6 ${total * 10}%, hsl(var(--muted)) ${total * 10}%)`
                  : "hsl(var(--muted))",
            }}
          >
            <div className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-card">
              <span className="text-base font-bold tabular-nums leading-none">
                {total > 0 ? total.toFixed(1) : "—"}
              </span>
              <span className="text-[10px] leading-none text-muted-foreground">
                из 10
              </span>
            </div>
          </div>
          <div>
            <p className="font-semibold">{scoreLabel(total)}</p>
            <p className="text-sm text-muted-foreground">
              {total > 0 ? "Итог по шести критериям" : "Игра ещё не оценена"}
            </p>
          </div>
        </div>

        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {CRITERIA.map(({ key, label }) => (
            <ScoreRow key={key} label={label} value={entry.scores[key]} />
          ))}
        </div>

        {entry.description && (
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold">Об игре</h4>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {entry.description}
            </p>
          </div>
        )}

        <GameMediaGallery
          title={entry.title}
          screenshots={entry.screenshots}
          videos={entry.videos}
        />

        {entry.languages.length > 0 && (
          <div className="space-y-1.5">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <Languages className="h-4 w-4" aria-hidden /> Языки
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {entry.languages.map((language) => (
                <span
                  key={language}
                  className="rounded-full border bg-secondary/60 px-2 py-0.5 text-xs text-secondary-foreground"
                >
                  {language}
                </span>
              ))}
            </div>
          </div>
        )}

        {entry.pcRequirements && (
          <div className="space-y-1.5">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <Monitor className="h-4 w-4" aria-hidden /> Системные требования
            </h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <RequirementBlock
                title="Минимальные"
                spec={entry.pcRequirements.minimum}
              />
              <RequirementBlock
                title="Рекомендуемые"
                spec={entry.pcRequirements.recommended}
              />
            </div>
          </div>
        )}

        <ListBlock title="Плюсы" items={entry.pros} tone="pro" />
        <ListBlock title="Минусы" items={entry.cons} tone="con" />

        {entry.review.trim().length > 0 && (
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold">Впечатления</h4>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {entry.review}
            </p>
          </div>
        )}

        {entry.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {entry.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <a
            href={steamHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent"
          >
            <ExternalLink className="h-4 w-4" aria-hidden />
            {entry.steamAppId ? "Открыть в Steam" : "Найти в Steam"}
          </a>
          <button
            type="button"
            onClick={onEdit}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Редактировать запись
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
