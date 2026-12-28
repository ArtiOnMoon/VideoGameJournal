"use client";

import switchJson from "@/data/switch-games.json";
import { normalizeEntry } from "./gaming-diary";
import type { GameEntry, PlayStatus } from "./gaming-diary-types";

export interface SwitchGame {
  id: string;
  title: string;
  genres: string[];
  /** appid Steam для мультиплатформенных игр (обложка и ссылка). */
  steamAppId?: number;
}

const RAW_SWITCH_GAMES = switchJson as SwitchGame[];

const SWITCH_GAMES: SwitchGame[] = RAW_SWITCH_GAMES.filter(
  (game) =>
    typeof game.id === "string" &&
    game.id.trim() !== "" &&
    typeof game.title === "string" &&
    game.title.trim() !== ""
).map((game) => ({
  id: game.id,
  title: game.title,
  genres: Array.isArray(game.genres)
    ? game.genres.filter((genre) => typeof genre === "string")
    : [],
  ...(Number.isInteger(game.steamAppId) && (game.steamAppId ?? 0) > 0
    ? { steamAppId: game.steamAppId }
    : {}),
}));

export function switchCatalog(): SwitchGame[] {
  return SWITCH_GAMES;
}

export function switchLibraryGenres(): string[] {
  const result = new Set<string>();
  for (const game of SWITCH_GAMES) {
    for (const genre of game.genres) result.add(genre);
  }
  return [...result].sort((a, b) => a.localeCompare(b, "ru"));
}

export function switchGameToEntry(
  game: SwitchGame,
  status: PlayStatus = "planned"
): GameEntry {
  const entry = normalizeEntry({
    id: `switch-${game.id}`,
    title: game.title,
    status,
    platform: "nintendo",
    hours: 0,
    date: new Date().toISOString(),
    // Игра из библиотеки ещё не оценена: 0 — «Без оценки» до заполнения.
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
    cover: null,
    description: null,
    steamAppId: game.steamAppId ?? null,
    languages: [],
    pcRequirements: null,
  });
  if (!entry) {
    throw new Error(`Не удалось создать запись для «${game.title}»`);
  }
  return entry;
}
