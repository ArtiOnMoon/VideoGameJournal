"use client";

import type { GameEntry, GamePlatform } from "./gaming-diary-types";
import {
  PLATFORMS,
  mergeTags,
  normalizeEntry,
} from "./gaming-diary";
import type { CatalogSource } from "./game-catalog";
import type { SelectionGame } from "./game-selection";
import { findSwitchGame, switchGameToEntry } from "./switch-library";

/**
 * Опрос «сформируй вкус»: приложение предлагает популярные игры по одной,
 * пользователь быстро реагирует, а на выходе собирается JSON-список записей
 * дневника (совместим с модулем импорта).
 */

export type SurveyReaction = "favorite" | "liked" | "meh" | "dropped";

export const REACTIONS: {
  value: SurveyReaction;
  label: string;
  presetScore: number;
  presetStatus: GameEntry["status"];
}[] = [
  { value: "favorite", label: "Любимая", presetScore: 10, presetStatus: "completed" },
  { value: "liked", label: "Понравилось", presetScore: 8, presetStatus: "completed" },
  { value: "meh", label: "Так себе", presetScore: 6, presetStatus: "playing" },
  { value: "dropped", label: "Бросил", presetScore: 4, presetStatus: "dropped" },
];

export interface SurveyAnswer {
  /** Стабильный ключ игры в каталоге подбора: `steam:<appid>` или `switch:<id>`. */
  key: string;
  /** Steam appid (если есть). */
  appid: number | null;
  /** id игры в библиотеке Nintendo Switch (если выбрана оттуда). */
  switchId: string | null;
  title: string;
  cover: string | null;
  genres: string[];
  reaction: SurveyReaction;
  status: GameEntry["status"];
  hours: number;
  score: number;
  /** Короткий комментарий пользователя — попадает в review записи */
  comment: string;
  answeredAt: string;
}

/** Встроенный каталог, динамический каталог Steam или библиотека Switch. */
export type SurveySource = CatalogSource | "switch";

export interface SurveyState {
  platform: GamePlatform;
  source: SurveySource;
  answers: SurveyAnswer[];
  /** ключи игр, которые пролистали («не играл» / пропустил) */
  skipped: string[];
}

export const SURVEY_STORAGE_KEY = "gaming-survey:v1";

export function emptySurveyState(
  platform: GamePlatform = "pc",
  source: SurveySource = "static"
): SurveyState {
  return { platform, source, answers: [], skipped: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function loadSurveyState(): SurveyState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SURVEY_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const platform =
      PLATFORMS.find((p) => p.value === parsed.platform)?.value ?? "pc";
    const source: SurveySource =
      parsed.source === "dynamic" ||
      parsed.source === "switch" ||
      parsed.source === "static"
        ? parsed.source
        : "static";
    const answers: SurveyAnswer[] = [];
    if (Array.isArray(parsed.answers)) {
      for (const item of parsed.answers) {
        if (!isRecord(item)) continue;
        const rawAppid = Number(item.appid);
        const appid =
          Number.isInteger(rawAppid) && rawAppid > 0 ? rawAppid : null;
        const switchId =
          typeof item.switchId === "string" && item.switchId.trim()
            ? item.switchId.trim()
            : null;
        const key =
          typeof item.key === "string" && item.key.trim()
            ? item.key.trim()
            : switchId
              ? `switch:${switchId}`
              : appid
                ? `steam:${appid}`
                : "";
        const title = typeof item.title === "string" ? item.title : "";
        const reaction = REACTIONS.find((r) => r.value === item.reaction)?.value;
        if (!key || !title || !reaction) continue;
        const score = Number(item.score);
        const hours = Number(item.hours);
        answers.push({
          key,
          appid,
          switchId,
          title,
          cover:
            typeof item.cover === "string" && item.cover.startsWith("https://")
              ? item.cover
              : null,
          genres: Array.isArray(item.genres)
            ? item.genres.filter((x): x is string => typeof x === "string")
            : [],
          reaction,
          status:
            typeof item.status === "string" &&
            ["completed", "playing", "dropped", "planned"].includes(
              item.status
            )
              ? (item.status as GameEntry["status"])
              : "completed",
          hours: Number.isFinite(hours) && hours > 0 ? hours : 0,
          score: Number.isFinite(score)
            ? Math.min(10, Math.max(1, score))
            : 5,
          comment:
            typeof item.comment === "string" ? item.comment.slice(0, 2000) : "",
          answeredAt:
            typeof item.answeredAt === "string"
              ? item.answeredAt
              : new Date().toISOString(),
        });
      }
    }
    const skipped: string[] = [];
    if (Array.isArray(parsed.skipped)) {
      for (const item of parsed.skipped) {
        if (typeof item === "string" && item.trim()) {
          skipped.push(item.trim());
        } else if (Number.isInteger(item) && (item as number) > 0) {
          // старый формат: массив appid
          skipped.push(`steam:${item}`);
        }
      }
    }
    return { platform, source, answers, skipped };
  } catch {
    return null;
  }
}

export function saveSurveyState(state: SurveyState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // переполнение/блокировка localStorage — опрос продолжается без сохранения
  }
}

export function resetSurveyState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SURVEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Ответ опроса → запись дневника. */
export function answerToEntry(
  answer: SurveyAnswer,
  platform: GamePlatform
): GameEntry {
  const scores = {
    gameplay: answer.score,
    story: answer.score,
    graphics: answer.score,
    sound: answer.score,
    atmosphere: answer.score,
    replay: answer.score,
  };

  if (answer.switchId) {
    const switchGame = findSwitchGame(answer.switchId);
    if (switchGame) {
      const base = switchGameToEntry(switchGame, answer.status);
      return {
        ...base,
        title: answer.title.trim().slice(0, 120) || base.title,
        hours: answer.hours > 0 ? answer.hours : 0,
        date: answer.answeredAt,
        scores,
        review: answer.comment.slice(0, 8000),
        favorite: answer.reaction === "favorite",
        tags: mergeTags(base.tags, answer.genres),
      };
    }
  }

  const fallbackId = `survey-${answer.key.replace(/[^a-z0-9]+/gi, "-")}`;
  return normalizeEntry({
    id: answer.appid ? `steam-${answer.appid}` : fallbackId,
    title: answer.title,
    status: answer.status,
    platform,
    hours: answer.hours,
    date: answer.answeredAt,
    scores,
    review: answer.comment,
    pros: [],
    cons: [],
    tags: answer.genres.slice(0, 8),
    favorite: answer.reaction === "favorite",
    cover: answer.cover,
    description: null,
    steamAppId: answer.appid,
    languages: [],
    pcRequirements: null,
    screenshots: [],
    videos: [],
  }) as GameEntry;
}

/** Все ответы → JSON-список для экспорта (формат совпадает с импортом). */
export function buildSurveyEntries(state: SurveyState): GameEntry[] {
  return state.answers.map((answer) => answerToEntry(answer, state.platform));
}

export interface TasteProfile {
  topGenres: { genre: string; weight: number }[];
  ratedCount: number;
  skippedCount: number;
  avgScore: number;
  favoriteCount: number;
  droppedCount: number;
}

/**
 * Профиль вкуса: жанры, которые респондент высоко оценивает,
 * с центрированным весом (score − 5). «Бросил» дополнительно штрафует жанр.
 */
export function computeTasteProfile(state: SurveyState): TasteProfile {
  const weights = new Map<string, number>();
  for (const answer of state.answers) {
    for (const genre of answer.genres) {
      const base = answer.reaction === "dropped" ? -3 : answer.score - 5;
      weights.set(genre, (weights.get(genre) ?? 0) + base);
    }
  }
  const topGenres = [...weights.entries()]
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([genre, weight]) => ({ genre, weight: Math.round(weight * 10) / 10 }));

  const scores = state.answers.map((a) => a.score);
  return {
    topGenres,
    ratedCount: state.answers.length,
    skippedCount: state.skipped.length,
    avgScore:
      scores.length > 0
        ? Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 10) /
          10
        : 0,
    favoriteCount: state.answers.filter((a) => a.reaction === "favorite").length,
    droppedCount: state.answers.filter((a) => a.reaction === "dropped").length,
  };
}

/**
 * Следующая игра: приоритет жанрам, которые нравятся респонденту,
 * с учётом исходной популярности (позиции в каталоге) и лёгкой случайности.
 */
export function pickNextGame(
  catalog: SelectionGame[],
  state: SurveyState
): SelectionGame | null {
  const answeredKeys = new Set(state.answers.map((a) => a.key));
  const skippedKeys = new Set(state.skipped);
  const candidates = catalog.filter(
    (game) => !answeredKeys.has(game.key) && !skippedKeys.has(game.key)
  );
  if (candidates.length === 0) return null;

  const taste = new Map<string, number>();
  for (const answer of state.answers) {
    for (const genre of answer.genres) {
      const base = answer.reaction === "dropped" ? -3 : answer.score - 5;
      taste.set(genre, (taste.get(genre) ?? 0) + base);
    }
  }
  const hasTaste = [...taste.values()].some((w) => w > 0);
  const rank = new Map(catalog.map((game, index) => [game.key, index]));

  let best: SelectionGame | null = null;
  let bestScore = -Infinity;
  for (const game of candidates) {
    const genreScore = game.genres.reduce(
      (sum, g) => sum + (taste.get(g) ?? 0),
      0
    );
    const position = rank.get(game.key) ?? Number.MAX_SAFE_INTEGER;
    // Порядок в каталоге — грубая мера популярности: топ выдаётся раньше
    const popularity = position < 40 ? 1.5 : position < 120 ? 0.5 : 0;
    const jitter = hasTaste ? Math.random() * 0.4 : Math.random() * 1.5;
    const total = genreScore + popularity + jitter;
    if (total > bestScore) {
      bestScore = total;
      best = game;
    }
  }
  return best;
}

export function reactionPreset(reaction: SurveyReaction): {
  score: number;
  status: GameEntry["status"];
} {
  const found = REACTIONS.find((r) => r.value === reaction);
  return { score: found?.presetScore ?? 5, status: found?.presetStatus ?? "completed" };
}
