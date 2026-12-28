import type { GameSuggestion, SteamGameDetails } from "./steam-types";

const STEAM_LANG = "russian";
const STEAM_CC = "us";
const REQUEST_TIMEOUT_MS = 8000;
const MAX_SUGGESTIONS = 8;

const DETAILS_TTL_MS = 60 * 60 * 1000;
const FAILED_DETAILS_TTL_MS = 5 * 60 * 1000;
const DETAILS_CACHE_LIMIT = 200;

const detailsCache = new Map<
  string,
  { expires: number; value: SteamGameDetails | null }
>();

interface SteamAppDetailsEnvelope {
  [appId: string]: { success?: unknown; data?: unknown } | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function fetchSteamJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Steam API HTTP ${response.status}`);
    }
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchSteamGames(term: string): Promise<GameSuggestion[]> {
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
    term
  )}&l=${STEAM_LANG}&cc=${STEAM_CC}`;
  try {
    const payload = await fetchSteamJson(url);
    const items =
      isRecord(payload) && Array.isArray(payload.items) ? payload.items : [];
    const seen = new Set<number>();
    const results: GameSuggestion[] = [];
    for (const raw of items) {
      if (!isRecord(raw)) continue;
      const appId = Number(raw.id);
      const name = text(raw.name);
      const image = typeof raw.tiny_image === "string" ? raw.tiny_image : "";
      if (!name || !Number.isInteger(appId) || appId <= 0 || seen.has(appId)) {
        continue;
      }
      seen.add(appId);
      results.push({ appId, name, image });
      if (results.length >= MAX_SUGGESTIONS) break;
    }
    return results;
  } catch (error) {
    console.error("Steam storesearch request failed:", error);
    return [];
  }
}

export async function fetchSteamGameDetails(
  appId: number
): Promise<SteamGameDetails | null> {
  const cacheKey = String(appId);
  const cached = detailsCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  const value = await requestGameDetails(appId);
  if (detailsCache.size >= DETAILS_CACHE_LIMIT) {
    const oldest = detailsCache.keys().next().value;
    if (oldest !== undefined) detailsCache.delete(oldest);
  }
  detailsCache.set(cacheKey, {
    expires: Date.now() + (value ? DETAILS_TTL_MS : FAILED_DETAILS_TTL_MS),
    value,
  });
  return value;
}

async function requestGameDetails(
  appId: number
): Promise<SteamGameDetails | null> {
  const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&l=${STEAM_LANG}&cc=${STEAM_CC}`;
  try {
    const payload = (await fetchSteamJson(url)) as SteamAppDetailsEnvelope;
    const entry = payload[String(appId)];
    if (!entry || entry.success !== true || !isRecord(entry.data)) return null;
    const name = text(entry.data.name);
    if (!name) return null;
    const cover = text(entry.data.header_image);
    const description = text(entry.data.short_description);
    return {
      appId,
      name: name.slice(0, 200),
      cover: cover && cover.startsWith("https://") ? cover : null,
      description: description ? cleanDescription(description) : null,
    };
  } catch (error) {
    console.error("Steam appdetails request failed:", error);
    return null;
  }
}

function cleanDescription(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1000);
}
