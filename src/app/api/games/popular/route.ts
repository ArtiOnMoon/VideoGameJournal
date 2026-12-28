import { NextResponse } from "next/server";

/**
 * Динамический каталог популярных игр: реальный топ продавцов и новинки Steam
 * (search endpoint с filter=topsellers / popularnew). Работает только в
 * серверном режиме (bun run dev / self-host); при static export для GitHub
 * Pages папка src/app/api удаляется на этапе сборки, а клиент откатывается
 * на встроенный статический каталог.
 */

interface CatalogItem {
  appid: number;
  name: string;
  genres: string[];
}

const PAGES_TOPSELLERS = 8; // 8 × 50 = до 400 позиций
const PAGES_POPULARNEW = 2;
const PAGE_SIZE = 50;
const REQUEST_TIMEOUT_MS = 10000;
const TAGS_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CONCURRENCY = 5;
const MAX_GENRES = 4;

const cache: { expires: number; value: CatalogItem[] } = { expires: 0, value: [] };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchWithTimeout(
  url: string,
  accept: string,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: accept },
    });
  } finally {
    clearTimeout(timer);
  }
}

let tagsPromise: Promise<Map<number, string>> | null = null;

/** Словарь id тегов Steam → названия (на русском, как и каталог). */
function loadTagNames(): Promise<Map<number, string>> {
  tagsPromise ??= fetchWithTimeout(
    "https://store.steampowered.com/tagdata/populartags/russian",
    "application/json",
    TAGS_TIMEOUT_MS
  )
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<unknown>;
    })
    .then((payload) => {
      const map = new Map<number, string>();
      if (!Array.isArray(payload)) return map;
      for (const item of payload) {
        if (typeof item !== "object" || item === null) continue;
        const rec = item as Record<string, unknown>;
        const tagid = Number(rec.tagid);
        const name = typeof rec.name === "string" ? rec.name.trim() : "";
        if (Number.isInteger(tagid) && tagid > 0 && name) {
          map.set(tagid, name);
        }
      }
      return map;
    })
    .catch(() => {
      tagsPromise = null;
      return new Map<number, string>();
    });
  return tagsPromise;
}

function parsePage(html: string, tagNames: Map<number, string>): CatalogItem[] {
  const items: CatalogItem[] = [];
  const rows = html.split('<a href="https://store.steampowered.com/app/').slice(1);
  for (const row of rows) {
    const block = row.split("</a>")[0] ?? row;
    const idMatch = block.match(/data-ds-appid="(\d+)(?:,\d+)*"/);
    const nameMatch = block.match(/<span class="title">([^<]+)<\/span>/);
    if (!idMatch || !nameMatch) continue;
    const appid = Number(idMatch[1]);
    const name = stripTags(nameMatch[1]);
    if (!Number.isInteger(appid) || appid <= 0 || !name) continue;

    const genres: string[] = [];
    const seenGenres = new Set<string>();
    const tagsMatch = block.match(/data-ds-tagids="\[([0-9,]*)\]"/);
    if (tagsMatch && tagNames.size > 0) {
      for (const rawId of tagsMatch[1].split(",")) {
        const id = Number(rawId);
        if (!Number.isInteger(id)) continue;
        const tag = tagNames.get(id);
        if (!tag) continue;
        const key = tag.toLowerCase();
        if (seenGenres.has(key)) continue;
        seenGenres.add(key);
        genres.push(tag);
        if (genres.length >= MAX_GENRES) break;
      }
    }
    items.push({ appid, name, genres });
  }
  return items;
}

async function fetchSearchPage(
  filter: string,
  start: number,
  tagNames: Map<number, string>
): Promise<CatalogItem[]> {
  const url =
    `https://store.steampowered.com/search/results/?query&start=${start}` +
    `&count=${PAGE_SIZE}&dynamic_data=&sort_by=_ASC&supportedlang=russian` +
    `&snr=1_7_7_7000_7_7__&filter=${filter}&infinite=1&l=russian`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchWithTimeout(
        url,
        "text/html",
        REQUEST_TIMEOUT_MS
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as { results_html?: string };
      return parsePage(
        typeof payload.results_html === "string" ? payload.results_html : "",
        tagNames
      );
    } catch {
      if (attempt === 1) return [];
      await sleep(600);
    }
  }
  return [];
}

async function buildCatalog(): Promise<CatalogItem[]> {
  const [tagNames] = await Promise.all([loadTagNames()]);
  const byAppId = new Map<number, CatalogItem>();
  const tasks: { filter: string; start: number }[] = [];
  for (let page = 0; page < PAGES_TOPSELLERS; page++) {
    tasks.push({ filter: "topsellers", start: page * PAGE_SIZE });
  }
  for (let page = 0; page < PAGES_POPULARNEW; page++) {
    tasks.push({ filter: "popularnew", start: page * PAGE_SIZE });
  }

  let cursor = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (cursor < tasks.length) {
      const task = tasks[cursor++];
      await sleep(80);
      const items = await fetchSearchPage(task.filter, task.start, tagNames);
      for (const item of items) {
        if (!byAppId.has(item.appid)) {
          byAppId.set(item.appid, item);
        }
      }
    }
  });

  await Promise.all(workers);
  return [...byAppId.values()];
}

export async function GET() {
  if (cache.value.length > 0 && cache.expires > Date.now()) {
    return NextResponse.json(
      { source: "steam-topsellers", count: cache.value.length, results: cache.value },
      { headers: { "Cache-Control": "public, max-age=600" } }
    );
  }

  const results = await buildCatalog();
  if (results.length === 0) {
    return NextResponse.json(
      { error: "Steam недоступен" },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  cache.value = results;
  cache.expires = Date.now() + CACHE_TTL_MS;

  return NextResponse.json(
    { source: "steam-topsellers", count: results.length, results },
    { headers: { "Cache-Control": "public, max-age=600" } }
  );
}
