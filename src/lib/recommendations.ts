"use client";

import type { CatalogGame } from "./game-catalog";
import { normalizeEntry } from "./gaming-diary";
import type { GameEntry, PlayStatus } from "./gaming-diary-types";
import type { SelectionGame } from "./game-selection";

export interface Recommendation {
  game: SelectionGame;
  reason: string;
  score: number;
}

function normalizeTag(value: string): string {
  return value.trim().toLowerCase();
}

function existingKeys(entries: GameEntry[]): {
  appIds: Set<number>;
  titles: Set<string>;
  entryIds: Set<string>;
} {
  const appIds = new Set<number>();
  const titles = new Set<string>();
  const entryIds = new Set<string>();
  for (const entry of entries) {
    if (entry.steamAppId) appIds.add(entry.steamAppId);
    titles.add(normalizeTag(entry.title));
    entryIds.add(entry.id);
  }
  return { appIds, titles, entryIds };
}

/**
 * Подбор рекомендаций по тегам дневника:
 * высокие оценки и любимые игры усиливают жанры, брошенные — штрафуют;
 * уже добавленные игры исключаются; при пустом профиле — популярные игры каталога.
 */
export function buildRecommendations(
  entries: GameEntry[],
  catalog: SelectionGame[],
  limit = 10
): Recommendation[] {
  const weights = new Map<string, number>();

  for (const entry of entries) {
    const score = Object.values(entry.scores).reduce((sum, v) => sum + v, 0) /
      Math.max(1, Object.values(entry.scores).length);
    let influence = score - 5;
    if (entry.favorite) influence += 2;
    if (entry.status === "playing") influence += 1;
    if (entry.status === "planned") influence = Math.max(influence, 0.5);
    if (entry.status === "dropped") influence = Math.min(influence, -2);
    if (influence === 0) continue;
    for (const tag of entry.tags) {
      const key = normalizeTag(tag);
      if (!key) continue;
      weights.set(key, (weights.get(key) ?? 0) + influence);
    }
  }

  const hasPositiveTaste = [...weights.values()].some((w) => w > 0);
  const { appIds, titles, entryIds } = existingKeys(entries);

  const ranked = catalog
    .map((game, index) => {
      let score = 0;
      let bestGenre = "";
      let bestWeight = 0;
      for (const genre of game.genres) {
        const weight = weights.get(normalizeTag(genre)) ?? 0;
        score += weight;
        if (weight > bestWeight) {
          bestWeight = weight;
          bestGenre = genre;
        }
      }
      // Порядок каталога — приблизительная популярность.
      const popularity = index < 30 ? 1.5 : index < 100 ? 0.7 : index < 250 ? 0.3 : 0;
      score += popularity;
      if (!hasPositiveTaste) {
        score = 1000 - index;
      }
      const reason =
        bestWeight > 0 && hasPositiveTaste
          ? `Вам нравится: ${bestGenre}`
          : "Популярная игра";
      return { game, score, reason, index };
    })
    .filter(
      ({ game }) =>
        (game.steamAppId === null || !appIds.has(game.steamAppId)) &&
        !titles.has(normalizeTag(game.title)) &&
        !(game.switchId && entryIds.has(`switch-${game.switchId}`))
    )
    .sort((a, b) => b.score - a.score || a.index - b.index);

  // Небольшое разнообразие: не больше двух-трёх игр одного жанра подряд.
  const picked: Recommendation[] = [];
  const genreCounts = new Map<string, number>();
  for (const item of ranked) {
    if (picked.length >= limit) break;
    const primary = normalizeTag(item.game.genres[0] ?? "");
    if (primary && (genreCounts.get(primary) ?? 0) >= 2) continue;
    if (primary) genreCounts.set(primary, (genreCounts.get(primary) ?? 0) + 1);
    picked.push({ game: item.game, reason: item.reason, score: item.score });
  }
  if (picked.length < limit) {
    const pickedIds = new Set(picked.map((item) => item.game.key));
    for (const item of ranked) {
      if (picked.length >= limit) break;
      if (pickedIds.has(item.game.key)) continue;
      picked.push({ game: item.game, reason: item.reason, score: item.score });
    }
  }
  return picked;
}

/** Игра из каталога → запись дневника/бэклога. */
export function catalogGameToEntry(
  game: CatalogGame,
  status: PlayStatus = "planned"
): GameEntry {
  const entry = normalizeEntry({
    id: `steam-${game.appid}`,
    title: game.title,
    status,
    platform: "pc",
    hours: 0,
    date: new Date().toISOString(),
    // Игра из каталога ещё не оценена: 0 — «Без оценки» до заполнения.
    scores: {
      gameplay: 0,
      story: 0,
      graphics: 0,
      sound: 0,
      atmosphere: 0,
      replay: 0,
    },
    review: "",
    pros: [],
    cons: [],
    tags: game.genres.slice(0, 8),
    favorite: false,
    cover: game.cover,
    description: null,
    steamAppId: game.appid,
    languages: [],
    pcRequirements: null,
    screenshots: [],
    videos: [],
  });
  if (!entry) {
    throw new Error(`Не удалось создать запись для «${game.title}»`);
  }
  return entry;
}
