import type {
  GameVideo,
  PcRequirementSpec,
  PcRequirements,
} from "./gaming-diary-types";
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

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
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

function parseGenres(data: Record<string, unknown>): string[] {
  if (!Array.isArray(data.genres)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of data.genres) {
    if (!isRecord(item)) continue;
    const description = text(item.description);
    if (!description) continue;
    const key = description.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(description.slice(0, 40));
    if (result.length >= 8) break;
  }
  return result;
}

/** "Русский<strong>*</strong>, Английский<br><strong>*</strong>языки с полной озвучкой" → ["Русский", ...] */
function parseLanguages(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const main = value.split(/<br\s*\/?>/i)[0] ?? value;
  const withMarker = main.replace(/<strong>\s*\*\s*<\/strong>/gi, "*");
  const plain = decodeEntities(withMarker.replace(/<[^>]*>/g, ""));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of plain.split(",")) {
    const name = part.replace(/\*/g, "").replace(/\s+/g, " ").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name.slice(0, 40));
    if (result.length >= 40) break;
  }
  return result;
}

function parseScreenshots(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const url = text(item.path_full);
    if (!url || !url.startsWith("https://") || seen.has(url)) continue;
    seen.add(url);
    result.push(url);
    if (result.length >= 8) break;
  }
  return result;
}

function firstHttps(...values: unknown[]): string | null {
  for (const value of values) {
    const url = text(value);
    if (url && url.startsWith("https://")) return url;
  }
  return null;
}

/** Трейлеры Steam: сейчас API отдаёт HLS/DASH, но поддерживаем и старые mp4/webm. */
function parseVideos(value: unknown): GameVideo[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: GameVideo[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const mp4 = isRecord(item.mp4) ? item.mp4 : {};
    const webm = isRecord(item.webm) ? item.webm : {};
    const url = firstHttps(
      item.hls_h264,
      mp4.max,
      mp4["480"],
      webm.max,
      webm["480"]
    );
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const poster = firstHttps(item.thumbnail);
    const name = text(item.name);
    result.push({
      url,
      poster,
      name: name ? name.slice(0, 160) : null,
    });
    if (result.length >= 3) break;
  }
  return result;
}

function parseGb(value: string): number | null {
  // Ловит "12 GB RAM", "60 GB", "60 SSD GB", "8GB", "1 TB"
  const match = value.match(
    /(\d+(?:[.,]\d+)?)\s*(?:[A-Za-zА-Яа-я]+\s+)?(TB|ТБ|GB|ГБ|MB|МБ)/i
  );
  if (!match) return null;
  const amount = Number(match[1].replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = match[2].toLowerCase();
  let gb = amount;
  if (unit === "tb" || unit === "тб") gb = amount * 1024;
  else if (unit === "mb" || unit === "мб") gb = amount / 1024;
  return Math.round(gb * 10) / 10;
}

function parseVram(value: string): number | null {
  const explicit = value.match(
    /(?:VRAM|видеопамят[ьи]|видеопамять)[^\d]{0,16}(\d+(?:[.,]\d+)?)\s*(?:GB|ГБ)/i
  );
  if (explicit) {
    const amount = Number(explicit[1].replace(",", "."));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  // "GeForce GTX 1660 / Radeon RX 5500 XT 8GB / Arc A580"
  const inline = value.match(
    /(\d+(?:[.,]\d+)?)\s*(?:GB|ГБ)(?!\s*(?:RAM|ОЗУ|available|space|SSD|HDD|места|свободн))/i
  );
  if (inline) {
    const amount = Number(inline[1].replace(",", "."));
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  return null;
}

function parseRequirementSpec(value: unknown): PcRequirementSpec | null {
  if (typeof value !== "string" || !value.trim()) return null;

  const lines = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n")
    .replace(/<\/(p|div|ul)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .split("\n")
    .map((line) => decodeEntities(line).replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const spec: PcRequirementSpec = {
    os: null,
    cpu: null,
    gpu: null,
    ramGb: null,
    vramGb: null,
    storageGb: null,
    notes: null,
  };
  // VRAM из строки видеокарты — догадка (в названии GPU бывает объём
  // конкретной модели); явное значение из примечаний важнее.
  let inlineVram: number | null = null;
  let explicitVram: number | null = null;

  for (const line of lines) {
    const clean = line.replace(/^[-•]\s*/, "");
    const colon = clean.indexOf(":");
    if (colon <= 0) continue;
    const key = clean.slice(0, colon).trim().toLowerCase();
    const val = clean.slice(colon + 1).trim();
    if (!val) continue;

    if (/^(ос|os|операционная система)/.test(key)) {
      spec.os ??= val;
    } else if (/(процессор|processor|cpu)/.test(key)) {
      spec.cpu ??= val;
    } else if (
      /(оперативная память|память|memory|ram)/.test(key) &&
      !/видео/.test(key)
    ) {
      spec.ramGb ??= parseGb(val);
    } else if (/(видеокарт|графика|graphics|video card|gpu)/.test(key)) {
      spec.gpu ??= val;
      const vram = parseVram(val);
      if (vram !== null) inlineVram ??= vram;
    } else if (
      /(место на диске|накопител|storage|hard drive|disk space|свободн)/.test(
        key
      )
    ) {
      spec.storageGb ??= parseGb(val);
    } else if (/(дополнительн|additional|notes|примечан)/.test(key)) {
      spec.notes ??= val;
      const vram = parseVram(val);
      if (vram !== null) explicitVram ??= vram;
    }
  }

  spec.vramGb = explicitVram ?? inlineVram;

  const known =
    spec.os !== null ||
    spec.cpu !== null ||
    spec.gpu !== null ||
    spec.ramGb !== null ||
    spec.storageGb !== null;
  if (!known) {
    const joined = lines.join(" ").slice(0, 500);
    if (joined) spec.notes = joined;
  }
  return known || spec.notes ? spec : null;
}

function parsePcRequirements(value: unknown): PcRequirements | null {
  if (!isRecord(value)) return null;
  const minimum = parseRequirementSpec(value.minimum);
  const recommended = parseRequirementSpec(value.recommended);
  if (!minimum && !recommended) return null;
  return { minimum, recommended };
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
      steamUrl: `https://store.steampowered.com/app/${appId}/`,
      genres: parseGenres(entry.data),
      languages: parseLanguages(entry.data.supported_languages),
      pcRequirements: parsePcRequirements(entry.data.pc_requirements),
      screenshots: parseScreenshots(entry.data.screenshots),
      videos: parseVideos(entry.data.movies),
    };
  } catch (error) {
    console.error("Steam appdetails request failed:", error);
    return null;
  }
}

function cleanDescription(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1000);
}
