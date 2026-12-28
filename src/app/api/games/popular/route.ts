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
const CACHE_TTL_MS = 60 * 60 * 1000;
const CONCURRENCY = 5;

const cache: { expires: number; value: CatalogItem[] } = { expires: 0, value: [] };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function parsePage(html: string): CatalogItem[] {
  // data-ds-appid может быть "123" или "123,456" (пакеты) — берём первый id
  const ids = [...html.matchAll(/data-ds-appid="(\d+)(?:,\d+)*"/g)].map(
    (m) => Number(m[1])
  );
  const names = [...html.matchAll(/<span class="title">([^<]+)<\/span>/g)].map(
    (m) => stripTags(m[1])
  );
  const items: CatalogItem[] = [];
  for (let i = 0; i < Math.min(ids.length, names.length); i++) {
    const appid = ids[i];
    const name = names[i];
    if (!Number.isInteger(appid) || appid <= 0 || !name) continue;
    items.push({ appid, name, genres: [] });
  }
  return items;
}

async function fetchSearchPage(filter: string, start: number): Promise<CatalogItem[]> {
  const url =
    `https://store.steampowered.com/search/results/?query&start=${start}` +
    `&count=${PAGE_SIZE}&dynamic_data=&sort_by=_ASC&supportedlang=russian` +
    `&snr=1_7_7_7000_7_7__&filter=${filter}&infinite=1&l=russian`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "text/html" },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as { results_html?: string };
      return parsePage(typeof payload.results_html === "string" ? payload.results_html : "");
    } catch {
      if (attempt === 1) return [];
      await sleep(600);
    } finally {
      clearTimeout(timer);
    }
  }
  return [];
}

async function buildCatalog(): Promise<CatalogItem[]> {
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
      const items = await fetchSearchPage(task.filter, task.start);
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
