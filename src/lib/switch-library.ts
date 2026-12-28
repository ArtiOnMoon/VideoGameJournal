"use client";

import switchJson from "@/data/switch-games.json";
import { normalizeEntry } from "./gaming-diary";
import type {
  GameEntry,
  GameVideo,
  PlayStatus,
} from "./gaming-diary-types";

export interface SwitchGame {
  id: string;
  title: string;
  genres: string[];
  /** appid Steam для мультиплатформенных игр (ссылка и доп. данные). */
  steamAppId?: number;
  /** Slug страницы игры в магазине Nintendo. */
  slug?: string;
  cover?: string;
  description?: string;
  languages?: string[];
  screenshots?: string[];
  videos?: GameVideo[];
}

interface RawSwitchGame {
  id?: unknown;
  title?: unknown;
  genres?: unknown;
  steamAppId?: unknown;
  slug?: unknown;
  cover?: unknown;
  description?: unknown;
  languages?: unknown;
  screenshots?: unknown;
  videos?: unknown;
}

function safeHttps(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("https://")
    ? value
    : null;
}

function stringList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const text = item.trim();
    if (!text) continue;
    result.push(text);
    if (result.length >= limit) break;
  }
  return result;
}

const SWITCH_GAMES: SwitchGame[] = (
  switchJson as unknown as RawSwitchGame[]
)
  .filter(
    (game) =>
      typeof game.id === "string" &&
      game.id.trim() !== "" &&
      typeof game.title === "string" &&
      game.title.trim() !== ""
  )
  .map((game) => {
    const id = (game.id as string).trim();
    const title = (game.title as string).trim();
    const cover = safeHttps(game.cover);
    const description =
      typeof game.description === "string" && game.description.trim()
        ? game.description.trim().slice(0, 1000)
        : undefined;
    const languages = stringList(game.languages, 40);
    const screenshots = stringList(game.screenshots, 12).filter((url) =>
      url.startsWith("https://")
    );
    const videos: GameVideo[] = [];
    if (Array.isArray(game.videos)) {
      for (const item of game.videos) {
        if (typeof item !== "object" || item === null) continue;
        const rec = item as Record<string, unknown>;
        const url = safeHttps(rec.url);
        if (!url) continue;
        videos.push({
          url,
          poster: safeHttps(rec.poster),
          name: typeof rec.name === "string" ? rec.name.slice(0, 160) : null,
        });
        if (videos.length >= 6) break;
      }
    }
    return {
      id,
      title,
      genres: stringList(game.genres, 8),
      ...(Number.isInteger(game.steamAppId) &&
      (game.steamAppId as number) > 0
        ? { steamAppId: game.steamAppId as number }
        : {}),
      ...(typeof game.slug === "string" && game.slug.trim()
        ? { slug: game.slug.trim() }
        : {}),
      ...(cover ? { cover } : {}),
      ...(description ? { description } : {}),
      ...(languages.length > 0 ? { languages } : {}),
      ...(screenshots.length > 0 ? { screenshots } : {}),
      ...(videos.length > 0 ? { videos } : {}),
    };
  });

export function switchCatalog(): SwitchGame[] {
  return SWITCH_GAMES;
}

export function findSwitchGame(id: string): SwitchGame | undefined {
  return SWITCH_GAMES.find((game) => game.id === id);
}

export function nintendoStoreUrl(slug: string): string {
  return `https://www.nintendo.com/us/store/products/${slug}/`;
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
    cover: game.cover ?? null,
    description: game.description ?? null,
    steamAppId: game.steamAppId ?? null,
    languages: game.languages ?? [],
    pcRequirements: null,
    screenshots: game.screenshots ?? [],
    videos: game.videos ?? [],
  });
  if (!entry) {
    throw new Error(`Не удалось создать запись для «${game.title}»`);
  }
  return entry;
}
