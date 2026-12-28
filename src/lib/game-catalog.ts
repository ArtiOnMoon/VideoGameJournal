"use client";

import catalogJson from "@/data/game-catalog.json";
import { steamCoverUrl } from "./steam-covers";

/** Игра каталога для опроса. */
export interface CatalogGame {
  appid: number;
  title: string;
  cover: string | null;
  genres: string[];
}

export type CatalogSource = "static" | "dynamic";

interface RawCatalogGame {
  appid: number;
  title: string;
  cover: string;
  genres: string[];
}

const STATIC_GAMES: CatalogGame[] = (
  catalogJson as unknown as RawCatalogGame[]
)
  .filter(
    (g) =>
      Number.isInteger(g.appid) &&
      g.appid > 0 &&
      typeof g.title === "string" &&
      g.title.trim() !== ""
  )
  .map((g) => ({
    appid: g.appid,
    title: g.title,
    cover: steamCoverUrl(g.appid, "capsule"),
    genres: Array.isArray(g.genres)
      ? g.genres.filter((x) => typeof x === "string")
      : [],
  }));

export function staticCatalog(): CatalogGame[] {
  return STATIC_GAMES;
}

function normalizeTitle(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

const staticByAppId = new Map<number, CatalogGame>(
  STATIC_GAMES.map((game) => [game.appid, game])
);
const staticByTitle = new Map<string, CatalogGame>();

for (const game of STATIC_GAMES) {
  const key = normalizeTitle(game.title);
  if (!staticByTitle.has(key)) staticByTitle.set(key, game);
}

export function findStaticCatalogGame(appid: number): CatalogGame | undefined {
  return staticByAppId.get(appid);
}

export function findStaticCatalogGameByTitle(
  title: string
): CatalogGame | undefined {
  return staticByTitle.get(normalizeTitle(title));
}

function coverForApp(appid: number): string {
  return steamCoverUrl(appid, "capsule");
}

let dynamicPromise: Promise<CatalogGame[]> | null = null;

/**
 * Динамический каталог: живой список из Steam через серверный роут
 * /api/games/popular. Доступен в серверном режиме (bun run dev / self-host);
 * на статическом GitHub Pages роута нет — запрос упадёт с ошибкой.
 */
export function fetchDynamicCatalog(): Promise<CatalogGame[]> {
  dynamicPromise ??= fetch("/api/games/popular")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Сервер каталога ответил ${response.status}`);
      }
      return response.json() as Promise<{ results?: unknown }>;
    })
    .then((payload) => {
      const raw = Array.isArray(payload.results) ? payload.results : [];
      const games: CatalogGame[] = [];
      const seen = new Set<number>();
      for (const item of raw) {
        if (typeof item !== "object" || item === null) continue;
        const rec = item as Record<string, unknown>;
        const appid = Number(rec.appid);
        const title = typeof rec.name === "string" ? rec.name.trim() : "";
        if (!Number.isInteger(appid) || appid <= 0 || !title || seen.has(appid)) continue;
        seen.add(appid);
        const localGenres = Array.isArray(rec.genres)
          ? rec.genres.filter((x): x is string => typeof x === "string")
          : [];
        games.push({
          appid,
          title,
          cover: coverForApp(appid),
          genres:
            localGenres.length > 0
              ? localGenres
              : findStaticCatalogGame(appid)?.genres ?? [],
        });
      }
      if (games.length === 0) {
        throw new Error("Сервер вернул пустой каталог");
      }
      return games;
    })
    .catch((err) => {
      dynamicPromise = null;
      throw err;
    });
  return dynamicPromise;
}

export interface LoadedCatalog {
  games: CatalogGame[];
  source: CatalogSource;
  /** true — просили динамический, но он недоступен и откатились на статический */
  degraded: boolean;
}

/** Загружает каталог выбранного типа с честным откатом на встроенный. */
export async function loadCatalog(source: CatalogSource): Promise<LoadedCatalog> {
  if (source === "dynamic") {
    try {
      const games = await fetchDynamicCatalog();
      return { games, source: "dynamic", degraded: false };
    } catch {
      return { games: staticCatalog(), source: "static", degraded: true };
    }
  }
  return { games: staticCatalog(), source: "static", degraded: false };
}
