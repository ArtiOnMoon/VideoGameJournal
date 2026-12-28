"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";

import { GameCover } from "@/components/game-cover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  CRITERIA,
  PLATFORMS,
  STATUSES,
  mergeTags,
  scoreLabel,
} from "@/lib/gaming-diary";
import {
  findStaticCatalogGame,
  findStaticCatalogGameByTitle,
} from "@/lib/game-catalog";
import {
  CONS_SUGGESTIONS,
  PROS_SUGGESTIONS,
} from "@/lib/pros-cons-tags";
import type {
  GameEntry,
  GamePlatform,
  GameVideo,
  PcRequirements,
  PlayStatus,
} from "@/lib/gaming-diary-types";

import { cn } from "@/lib/utils";
import type { GameSuggestion, SteamGameDetails } from "@/lib/steam-types";

import { ScoreSliderRow } from "./score-slider-row";

const MAX_LIST_ITEMS = 10;

export interface EntryFormValues {
  title: string;
  status: PlayStatus;
  platform: GamePlatform;
  hours: string;
  date: string;
  scores: GameEntry["scores"];
  review: string;
  pros: string[];
  cons: string[];
  tags: string[];
  favorite: boolean;
  cover: string | null;
  description: string | null;
  steamAppId: number | null;
  languages: string[];
  pcRequirements: PcRequirements | null;
  screenshots: string[];
  videos: GameVideo[];
}

export function entryToForm(entry: GameEntry): EntryFormValues {
  return {
    title: entry.title,
    status: entry.status,
    platform: entry.platform,
    hours: entry.hours > 0 ? String(entry.hours) : "",
    date: entry.date.slice(0, 10),
    scores: { ...entry.scores },
    review: entry.review,
    pros: entry.pros,
    cons: entry.cons,
    tags: entry.tags,
    favorite: entry.favorite,
    cover: entry.cover,
    description: entry.description,
    steamAppId: entry.steamAppId,
    languages: entry.languages,
    pcRequirements: entry.pcRequirements,
    screenshots: entry.screenshots,
    videos: entry.videos,
  };
}

export function formToEntry(
  values: EntryFormValues,
  base: GameEntry
): GameEntry {
  const hours = Number(values.hours.replace(",", "."));
  return {
    ...base,
    title: values.title.trim().slice(0, 120),
    status: values.status,
    platform: values.platform,
    hours: Number.isFinite(hours) && hours > 0 ? Math.round(hours * 10) / 10 : 0,
    date: new Date(values.date).toISOString(),
    scores: { ...values.scores },
    review: values.review.slice(0, 8000),
    pros: values.pros.slice(0, MAX_LIST_ITEMS),
    cons: values.cons.slice(0, MAX_LIST_ITEMS),
    tags: values.tags.slice(0, 8),
    favorite: values.favorite,
    cover: values.cover,
    description: values.description,
    steamAppId: values.steamAppId,
    languages: values.languages,
    pcRequirements: values.pcRequirements,
    screenshots: values.screenshots,
    videos: values.videos,
  };
}

function TextListEditor({
  label,
  placeholder,
  items,
  onChange,
  suggestions,
}: {
  label: string;
  placeholder: string;
  items: string[];
  onChange: (items: string[]) => void;
  suggestions: readonly string[];
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = draft.trim().slice(0, 200);
    if (!value || items.length >= MAX_LIST_ITEMS) return;
    onChange([...items, value]);
    setDraft("");
  };

  const isSelected = (suggestion: string) =>
    items.some((item) => item.toLowerCase() === suggestion.toLowerCase());

  const toggleSuggestion = (suggestion: string) => {
    if (isSelected(suggestion)) {
      onChange(
        items.filter(
          (item) => item.toLowerCase() !== suggestion.toLowerCase()
        )
      );
      return;
    }
    if (items.length >= MAX_LIST_ITEMS) return;
    onChange([...items, suggestion]);
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item, index) => (
            <li
              key={`${item}-${index}`}
              className="flex items-start justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-sm"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Удалить: ${item}`}
                className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-destructive"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          maxLength={200}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={add}
          disabled={!draft.trim() || items.length >= MAX_LIST_ITEMS}
        >
          Добавить
        </Button>
      </div>
      {suggestions.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-xs text-muted-foreground">Быстрый выбор</p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((suggestion) => {
              const selected = isSelected(suggestion);
              const disabled = !selected && items.length >= MAX_LIST_ITEMS;
              return (
                <button
                  key={suggestion}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => toggleSuggestion(suggestion)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                    selected
                      ? "border-primary bg-primary/10 font-medium text-primary"
                      : "bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  {selected && <Check className="h-3 w-3" aria-hidden />}
                  {suggestion}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function TagsEditor({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const canAdd = tags.length < 8;

  const add = () => {
    const value = draft.trim().slice(0, 30);
    if (!value || !canAdd) return;
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) {
      setDraft("");
      return;
    }
    onChange([...tags, value]);
    setDraft("");
  };

  return (
    <div className="space-y-2">
      <Label>Теги</Label>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium"
          >
            {tag}
            <button
              type="button"
              aria-label={`Убрать тег ${tag}`}
              className="text-muted-foreground transition-colors hover:text-destructive"
              onClick={() => onChange(tags.filter((t) => t !== tag))}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {!canAdd && (
          <span className="text-xs text-muted-foreground">Максимум 8 тегов</span>
        )}
      </div>
      {canAdd && (
        <div className="flex gap-2">
          <Input
            value={draft}
            placeholder="Например: инди, roguelike"
            maxLength={30}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}>
            Добавить
          </Button>
        </div>
      )}
    </div>
  );
}

function isSuggestion(value: unknown): value is GameSuggestion {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as GameSuggestion).appId === "number" &&
    Number.isInteger((value as GameSuggestion).appId) &&
    typeof (value as GameSuggestion).name === "string" &&
    (value as GameSuggestion).name.trim() !== ""
  );
}

function GameTitleAutocomplete({
  title,
  cover,
  description,
  steamAppId,
  onTitleChange,
  onPick,
  onCoverLoaded,
  onClearArtwork,
}: {
  title: string;
  cover: string | null;
  description: string | null;
  steamAppId: number | null;
  onTitleChange: (title: string) => void;
  onPick: (suggestion: GameSuggestion) => void;
  onCoverLoaded: (details: SteamGameDetails) => void;
  onClearArtwork: () => void;
}) {
  const [suggestions, setSuggestions] = useState<GameSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const detailsCache = useRef(new Map<number, SteamGameDetails>());
  const latestTitleRef = useRef(title);
  const onCoverLoadedRef = useRef(onCoverLoaded);
  const detailsRequestRef = useRef(0);

  useEffect(() => {
    latestTitleRef.current = title;
    onCoverLoadedRef.current = onCoverLoaded;
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = title.trim();
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      let items: GameSuggestion[] = [];
      try {
        const response = await fetch(
          `/api/games/search?term=${encodeURIComponent(term)}`,
          { signal: controller.signal }
        );
        const payload: unknown = await response.json();
        const raw = Array.isArray((payload as { results?: unknown })?.results)
          ? (payload as { results: unknown[] }).results
          : [];
        items = raw.filter(isSuggestion).slice(0, 6);
        setSuggestions(items);
      } catch {
        if (!controller.signal.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
      if (controller.signal.aborted) return;
      const matched = items.find((s) => s.name === term);
      if (!matched) return;
      const cached = detailsCache.current.get(matched.appId);
      if (cached) {
        onCoverLoadedRef.current(cached);
        return;
      }
      setTimeout(async () => {
        if (controller.signal.aborted || latestTitleRef.current !== term) return;
        try {
          const response = await fetch(`/api/games/${matched.appId}`, {
            signal: controller.signal,
          });
          if (!response.ok) return;
          const data = (await response.json()) as SteamGameDetails;
          detailsCache.current.set(matched.appId, data);
          if (
            !controller.signal.aborted &&
            latestTitleRef.current === term
          ) {
            onCoverLoadedRef.current(data);
          }
        } catch {
          // без описания подсказки продолжают работать
        }
      }, 450);
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [title, open]);

  const choose = (suggestion: GameSuggestion) => {
    setOpen(false);
    setSuggestions([]);
    setHighlighted(-1);
    onPick(suggestion);
    inputRef.current?.blur();

    const cached = detailsCache.current.get(suggestion.appId);
    if (cached) {
      setDetailsLoading(false);
      onCoverLoadedRef.current(cached);
      return;
    }
    const requestId = ++detailsRequestRef.current;
    setDetailsLoading(true);
    fetch(`/api/games/${suggestion.appId}`)
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as SteamGameDetails;
      })
      .then((data) => {
        if (!data || typeof data !== "object") return;
        detailsCache.current.set(suggestion.appId, data);
        if (requestId === detailsRequestRef.current) {
          onCoverLoadedRef.current(data);
        }
      })
      .catch(() => {
        // без описания/языков подсказки и ручной ввод продолжают работать
      })
      .finally(() => {
        if (requestId === detailsRequestRef.current) {
          setDetailsLoading(false);
        }
      });
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      <Label htmlFor="entry-title">Название игры</Label>
      <Input
        id="entry-title"
        ref={inputRef}
        value={title}
        placeholder="Например: Hades II"
        maxLength={120}
        autoComplete="off"
        autoFocus
        onChange={(e) => {
          const value = e.target.value;
          detailsRequestRef.current += 1;
          setDetailsLoading(false);
          onTitleChange(value);
          setHighlighted(-1);
          const hasTerm = value.trim().length >= 2;
          setOpen(hasTerm);
          if (!hasTerm) {
            setSuggestions([]);
            setLoading(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!open || suggestions.length === 0) return;
            e.preventDefault();
            setHighlighted((current) => {
              const delta = e.key === "ArrowDown" ? 1 : -1;
              return (current + delta + suggestions.length) % suggestions.length;
            });
          } else if (e.key === "Enter") {
            if (open && highlighted >= 0 && suggestions[highlighted]) {
              e.preventDefault();
              choose(suggestions[highlighted]);
            }
          }
        }}
      />
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md">
          {loading && suggestions.length === 0 && (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              Ищу в Steam…
            </p>
          )}
          {!loading && suggestions.length === 0 && (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              В Steam ничего не нашлось
            </p>
          )}
          {suggestions.map((s, index) => (
            <button
              key={s.appId}
              type="button"
              className={cn(
                "flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-sm transition-colors",
                index === highlighted
                  ? "bg-accent text-accent-foreground"
                  : "hover:bg-accent hover:text-accent-foreground"
              )}
              onMouseEnter={() => setHighlighted(index)}
              onClick={() => choose(s)}
            >
              {s.image ? (
                <GameCover
                  appId={s.appId}
                  src={s.image}
                  title={s.name}
                  quality="tiny"
                  className="h-[17px] w-[46px] shrink-0 overflow-hidden rounded-[2px]"
                />
              ) : (
                <span className="grid h-[17px] w-[46px] shrink-0 place-items-center rounded-[2px] bg-muted">
                  <Search className="h-3 w-3 text-muted-foreground" aria-hidden />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
            </button>
          ))}
        </div>
      )}
      {cover && (
        <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2">
          <GameCover
            appId={steamAppId}
            src={cover}
            title={title}
            quality="header"
            className="h-[34px] w-[73px] shrink-0 overflow-hidden rounded"
          />
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">
            {detailsLoading
              ? "Загружаю данные из Steam…"
              : description
                ? "Обложка из Steam подключена, описание загружено"
                : "Обложка из Steam подключена"}
          </span>
          <button
            type="button"
            onClick={onClearArtwork}
            aria-label="Убрать данные из Steam"
            className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:text-destructive"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

export function EntryForm({
  values,
  onChange,
  onCancel,
  onSubmit,
  isEdit,
}: {
  values: EntryFormValues;
  onChange: (values: EntryFormValues) => void;
  onCancel: () => void;
  onSubmit: () => void;
  isEdit: boolean;
}) {
  const scoreValues = Object.values(values.scores);
  const total = scoreValues.reduce((s, v) => s + v, 0) / scoreValues.length;
  const today = new Date().toISOString().slice(0, 10);

  const patch = (p: Partial<EntryFormValues>) => onChange({ ...values, ...p });

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <GameTitleAutocomplete
        title={values.title}
        cover={values.cover}
        description={values.description}
        steamAppId={values.steamAppId}
        onTitleChange={(title) => patch({ title })}
        onPick={(suggestion) => {
          const known =
            findStaticCatalogGame(suggestion.appId) ??
            findStaticCatalogGameByTitle(suggestion.name);
          patch({
            title: suggestion.name,
            steamAppId: suggestion.appId,
            cover: suggestion.image || null,
            description: null,
            languages: [],
            pcRequirements: null,
            screenshots: [],
            videos: [],
            tags: mergeTags(values.tags, known?.genres ?? []),
          });
        }}
        onCoverLoaded={(details) => {
          const currentTitle = values.title.trim().toLowerCase();
          const matchesTitle =
            currentTitle !== "" &&
            currentTitle === details.name.trim().toLowerCase();
          if (
            values.steamAppId !== null &&
            values.steamAppId !== details.appId &&
            !matchesTitle
          ) {
            return;
          }
          patch({
            steamAppId: details.appId,
            title: values.title.trim() ? values.title : details.name,
            cover: details.cover ?? values.cover,
            description: details.description ?? values.description,
            languages:
              details.languages.length > 0
                ? details.languages
                : values.languages,
            pcRequirements: details.pcRequirements ?? values.pcRequirements,
            screenshots:
              details.screenshots.length > 0
                ? details.screenshots
                : values.screenshots,
            videos:
              details.videos.length > 0 ? details.videos : values.videos,
            tags: mergeTags(values.tags, details.genres),
          });
        }}
        onClearArtwork={() =>
          patch({
            cover: null,
            description: null,
            steamAppId: null,
            languages: [],
            pcRequirements: null,
            screenshots: [],
            videos: [],
          })
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Статус</Label>
          <Select
            value={values.status}
            onValueChange={(v) => patch({ status: v as PlayStatus })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Статус" />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Платформа</Label>
          <Select
            value={values.platform}
            onValueChange={(v) => patch({ platform: v as GamePlatform })}
          >
            <SelectTrigger>
              <SelectValue placeholder="Платформа" />
            </SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="entry-hours">Часов в игре</Label>
          <Input
            id="entry-hours"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.1}
            value={values.hours}
            placeholder="0"
            onChange={(e) => patch({ hours: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="entry-date">Дата записи</Label>
          <Input
            id="entry-date"
            type="date"
            max={today}
            value={values.date || today}
            onChange={(e) => patch({ date: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border p-4">
        <div className="flex items-baseline justify-between">
          <Label className="text-base">Оценки по критериям</Label>
          <span className="text-sm text-muted-foreground">
            Средний балл:{" "}
            <span className="font-semibold text-foreground">{total.toFixed(1)}</span>
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {CRITERIA.map(({ key, label }) => (
            <ScoreSliderRow
              key={key}
              label={label}
              value={values.scores[key]}
              onChange={(v) =>
                patch({ scores: { ...values.scores, [key]: v } })
              }
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Итог: {total.toFixed(1)} / 10 — {scoreLabel(total)}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="entry-review">Впечатления и разбор</Label>
        <Textarea
          id="entry-review"
          value={values.review}
          placeholder="Что зацепило, что разочаровало, чем запомнились ключевые моменты…"
          rows={6}
          maxLength={8000}
          onChange={(e) => patch({ review: e.target.value })}
        />
        <p className="text-right text-xs text-muted-foreground">
          {values.review.length} / 8000
        </p>
      </div>

      <TextListEditor
        label="Плюсы"
        placeholder="Что понравилось"
        items={values.pros}
        suggestions={PROS_SUGGESTIONS}
        onChange={(pros) => patch({ pros })}
      />
      <TextListEditor
        label="Минусы"
        placeholder="Что не понравилось"
        items={values.cons}
        suggestions={CONS_SUGGESTIONS}
        onChange={(cons) => patch({ cons })}
      />
      <TagsEditor tags={values.tags} onChange={(tags) => patch({ tags })} />

      <div className="flex items-center justify-between rounded-xl border p-4">
        <div className="space-y-0.5">
          <Label htmlFor="entry-favorite">Любимая игра</Label>
          <p className="text-sm text-muted-foreground">
            Отметить как одну из лучших
          </p>
        </div>
        <Switch
          id="entry-favorite"
          checked={values.favorite}
          onCheckedChange={(favorite) => patch({ favorite })}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={!values.title.trim()}>
          {isEdit ? "Сохранить" : "Добавить запись"}
        </Button>
      </div>
    </form>
  );
}
