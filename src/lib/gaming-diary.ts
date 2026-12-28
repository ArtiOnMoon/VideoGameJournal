"use client";

import type { EntrySort, GamePlatform, PlayStatus } from "./gaming-diary-types";

export type {
  EntrySort,
  GameEntry,
  GamePlatform,
  GameStats,
  GameVideo,
  PcRequirementSpec,
  PcRequirements,
  PlayStatus,
} from "./gaming-diary-types";

import type {
  GameEntry,
  GameStats,
  GameVideo,
  PcRequirementSpec,
  PcRequirements,
} from "./gaming-diary-types";
import { extractSteamAppIdFromUrl } from "./steam-covers";

const STORAGE_KEY = "gaming-diary:v1";

export const CRITERIA: { key: keyof GameEntry["scores"]; label: string }[] = [
  { key: "gameplay", label: "Геймплей" },
  { key: "story", label: "Сюжет" },
  { key: "graphics", label: "Графика" },
  { key: "sound", label: "Звук и музыка" },
  { key: "atmosphere", label: "Атмосфера" },
  { key: "replay", label: "Реиграбельность" },
];

export const PLATFORMS: { value: GamePlatform; label: string }[] = [
  { value: "pc", label: "ПК" },
  { value: "playstation", label: "PlayStation" },
  { value: "xbox", label: "Xbox" },
  { value: "nintendo", label: "Nintendo Switch" },
  { value: "mobile", label: "Мобильное" },
  { value: "other", label: "Другое" },
];

export const STATUSES: { value: PlayStatus; label: string }[] = [
  { value: "completed", label: "Пройдена" },
  { value: "playing", label: "Играю" },
  { value: "dropped", label: "Брошена" },
  { value: "planned", label: "Хочу поиграть" },
];

export const SORTS: { value: EntrySort; label: string }[] = [
  { value: "newest", label: "Сначала новые" },
  { value: "oldest", label: "Сначала старые" },
  { value: "rating-desc", label: "Оценка: высокая" },
  { value: "rating-asc", label: "Оценка: низкая" },
  { value: "title", label: "По названию" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function averageScore(entry: GameEntry): number {
  const values = Object.values(entry.scores);
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function parseRequirementSpec(raw: unknown): PcRequirementSpec | null {
  if (!isRecord(raw)) return null;
  const str = (value: unknown): string | null =>
    typeof value === "string" && value.trim()
      ? value.trim().slice(0, 400)
      : null;
  const num = (value: unknown): number | null => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.round(n * 10) / 10;
  };
  const spec: PcRequirementSpec = {
    os: str(raw.os),
    cpu: str(raw.cpu),
    gpu: str(raw.gpu),
    ramGb: num(raw.ramGb),
    vramGb: num(raw.vramGb),
    storageGb: num(raw.storageGb),
    notes: str(raw.notes),
  };
  return Object.values(spec).some((value) => value !== null) ? spec : null;
}

function parsePcRequirements(raw: unknown): PcRequirements | null {
  if (!isRecord(raw)) return null;
  const minimum = parseRequirementSpec(raw.minimum);
  const recommended = parseRequirementSpec(raw.recommended);
  if (!minimum && !recommended) return null;
  return { minimum, recommended };
}

function parseLanguages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const value = item.trim().slice(0, 40);
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
    if (result.length >= 40) break;
  }
  return result;
}

function parseScreenshots(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const url = item.trim();
    if (!url.startsWith("https://") || seen.has(url)) continue;
    seen.add(url);
    result.push(url.slice(0, 600));
    if (result.length >= 12) break;
  }
  return result;
}

function parseVideos(raw: unknown): GameVideo[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: GameVideo[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const url = typeof item.url === "string" ? item.url.trim() : "";
    if (!url.startsWith("https://") || seen.has(url)) continue;
    seen.add(url);
    const poster =
      typeof item.poster === "string" && item.poster.startsWith("https://")
        ? item.poster.slice(0, 600)
        : null;
    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name.trim().slice(0, 160)
        : null;
    result.push({ url: url.slice(0, 800), poster, name });
    if (result.length >= 6) break;
  }
  return result;
}

/** Добавляет новые теги к существующим без дублей (регистронезависимо), максимум 8. */
export function mergeTags(existing: string[], incoming: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of [...existing, ...incoming]) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().slice(0, 30);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= 8) break;
  }
  return result;
}

export function normalizeEntry(raw: Record<string, unknown>): GameEntry | null {
  if (typeof raw.id !== "string") return null;
  if (typeof raw.title !== "string" || raw.title.trim() === "") return null;
  const status = STATUSES.find((s) => s.value === raw.status)?.value ?? "playing";
  const platform =
    PLATFORMS.find((p) => p.value === raw.platform)?.value ?? "pc";
  const rawScores = isRecord(raw.scores) ? raw.scores : {};
  const scores = {} as GameEntry["scores"];
  for (const { key } of CRITERIA) {
    const n = Number(rawScores[key]);
    scores[key] = Number.isFinite(n) ? Math.min(10, Math.max(0, n)) : 5;
  }
  const hours = Number(raw.hours);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === "string").slice(0, 8)
    : [];
  const pros = Array.isArray(raw.pros)
    ? raw.pros.filter((t): t is string => typeof t === "string").slice(0, 10)
    : [];
  const cons = Array.isArray(raw.cons)
    ? raw.cons.filter((t): t is string => typeof t === "string").slice(0, 10)
    : [];
  const cover =
    typeof raw.cover === "string" && raw.cover.startsWith("https://")
      ? raw.cover.slice(0, 500)
      : null;
  const description =
    typeof raw.description === "string" ? raw.description.slice(0, 1000) : null;
  const rawAppId = Number(raw.steamAppId ?? raw.appId ?? raw.appid);
  let steamAppId =
    Number.isInteger(rawAppId) && rawAppId > 0 ? rawAppId : null;
  if (steamAppId === null) {
    steamAppId =
      extractSteamAppIdFromUrl(cover) ??
      extractSteamAppIdFromUrl(
        typeof raw.steamUrl === "string" ? raw.steamUrl : null
      );
  }
  const languages = parseLanguages(raw.languages);
  const pcRequirements = parsePcRequirements(raw.pcRequirements);
  const screenshots = parseScreenshots(raw.screenshots);
  const videos = parseVideos(raw.videos);
  return {
    id: raw.id,
    title: raw.title.trim().slice(0, 120),
    status,
    platform,
    hours: Number.isFinite(hours) && hours > 0 ? hours : 0,
    date: typeof raw.date === "string" ? raw.date : new Date().toISOString(),
    scores,
    review: typeof raw.review === "string" ? raw.review.slice(0, 8000) : "",
    pros,
    cons,
    tags: tags.map((t) => t.trim().slice(0, 30)).filter(Boolean),
    favorite: raw.favorite === true,
    cover,
    description,
    steamAppId,
    languages,
    pcRequirements,
    screenshots,
    videos,
  };
}

export function loadEntries(): GameEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isRecord)
      .map(normalizeEntry)
      .filter((e): e is GameEntry => e !== null);
  } catch {
    return [];
  }
}

export function saveEntries(entries: GameEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // storage may be full or blocked; keep app usable without persistence
  }
}

const EMPTY: GameEntry[] = [];
const listeners = new Set<() => void>();
let snapshot: GameEntry[] | null = null;

function currentEntries(): GameEntry[] {
  if (snapshot === null) snapshot = loadEntries();
  return snapshot;
}

export function subscribeEntries(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getEntriesSnapshot(): GameEntry[] {
  return currentEntries();
}

export function getServerEntriesSnapshot(): GameEntry[] {
  return EMPTY;
}

const TEST_ENTRY_ID = "seed-witcher-3";

const TEST_ENTRY: GameEntry = {
  id: TEST_ENTRY_ID,
  title: "Ведьмак 3: Дикая Охота — Обновлённое издание",
  status: "completed",
  platform: "pc",
  hours: 128,
  date: "2026-12-19T18:30:00.000Z",
  scores: {
    gameplay: 10,
    story: 10,
    graphics: 9,
    sound: 9,
    atmosphere: 10,
    replay: 8,
  },
  review:
    "Проходил ещё на релизе, а обновлёнка дала повод вернуться — и затянула снова. Квесты вроде «Последнего желания» и «Крови на камнях» по письму не уступают большим сюжетным аркам. Из нюансов: инвентарь и беготня между точками вопросов утомляют, а финал с Цири местами слишком мягко подыгрывает игроку. Но как цельное путешествие по Северу это до сих пор эталон.",
  pros: [
    "Сюжетные арки и побочные квесты уровня большого кино",
    "Гвинт, от которого невозможно оторваться",
    "Живой мир: от таверн до Скеллиге",
  ],
  cons: [
    "Инвентарь и перегруз хламом до сих пор мучительны",
    "Уровни врагов местами ломают баланс",
  ],
  tags: ["rpg", "открытый мир", "CD Projekt RED", "фэнтези"],
  favorite: true,
  cover:
    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/292030/449783d04fe4826bb75a0dfed0f31addec9a2007/header_russian.jpg?t=1797005586",
  description:
    "Обновлённое издание игры «Ведьмак 3: Дикая Охота» — всё та же любимая многими ролевая игра с открытым миром, но теперь со множеством улучшений. Вместе с охотником на чудовищ Геральтом из Ривии отправьтесь по разорённым войной королевствам Севера на поиски Цири, приёмной дочери ведьмака.",
  steamAppId: 292030,
  languages: [
    "Русский",
    "Английский",
    "Французский",
    "Итальянский",
    "Немецкий",
    "Испанский — Испания",
    "Арабский",
    "Чешский",
    "Венгерский",
    "Японский",
    "Корейский",
    "Польский",
    "Португальский — Бразилия",
    "Китайский (трад.)",
    "Турецкий",
    "Китайский (упр.)",
    "Испанский — Латинская Америка",
    "Украинский",
  ],
  pcRequirements: {
    minimum: {
      os: "64-bit Windows 11",
      cpu: "Core i5-8400 / Ryzen 5 2600",
      gpu: "GeForce GTX 1660 / Radeon RX 5500 XT 8GB / Arc A580",
      ramGb: 12,
      vramGb: 6,
      storageGb: 60,
      notes: "VRAM 6 GB",
    },
    recommended: {
      os: "64-bit Windows 11",
      cpu: "Intel Core i7 8700K / AMD Ryzen 5 3600X",
      gpu: "RTX 2060 Super / AMD Radeon RX 6600 XT / Intel Arc B580",
      ramGb: 16,
      vramGb: 8,
      storageGb: 60,
      notes: "VRAM 8 GB",
    },
  },
  screenshots: [],
  videos: [],
};

export function ensureTestEntry(): void {
  const entries = currentEntries();
  const existing = entries.find((e) => e.id === TEST_ENTRY_ID);
  if (existing) {
    // Дозаполняем новые поля у записей, сохранённых старой версией приложения.
    const needsMigration =
      existing.steamAppId === null ||
      existing.languages.length === 0 ||
      existing.pcRequirements === null;
    if (!needsMigration) return;
    commit(
      entries.map((e) =>
        e.id === TEST_ENTRY_ID
          ? {
              ...e,
              steamAppId: e.steamAppId ?? TEST_ENTRY.steamAppId,
              languages:
                e.languages.length > 0 ? e.languages : TEST_ENTRY.languages,
              pcRequirements: e.pcRequirements ?? TEST_ENTRY.pcRequirements,
            }
          : e
      )
    );
    return;
  }
  commit([TEST_ENTRY, ...entries]);
}

function commit(next: GameEntry[]): void {
  snapshot = next;
  saveEntries(next);
  for (const listener of listeners) listener();
}

export function addEntry(entry: GameEntry): void {
  commit([entry, ...currentEntries()]);
}

export type ImportMode = "merge" | "replace";

export interface ImportApplyResult {
  added: number;
  skipped: number;
}

/**
 * Применяет импортированный список игр к дневнику.
 * mode "merge" — добавить новые записи (по совпадению id дубликаты пропускаются);
 * mode "replace" — полностью заменить содержимое дневника.
 */
export function importEntries(
  imported: GameEntry[],
  mode: ImportMode
): ImportApplyResult {
  if (mode === "replace") {
    commit(imported);
    return { added: imported.length, skipped: 0 };
  }
  const existingIds = new Set(currentEntries().map((e) => e.id));
  const fresh = imported.filter((e) => !existingIds.has(e.id));
  commit([...fresh, ...currentEntries()]);
  return { added: fresh.length, skipped: imported.length - fresh.length };
}

export function updateEntry(entry: GameEntry): void {
  commit(currentEntries().map((e) => (e.id === entry.id ? entry : e)));
}

export function deleteEntry(id: string): void {
  commit(currentEntries().filter((e) => e.id !== id));
}

/**
 * Полностью заменяет список записей (используется при синхронизации аккаунта).
 * Возвращает нормализованные записи, чтобы вызывающий код мог их сравнить.
 */
export function replaceAllEntries(entries: GameEntry[]): GameEntry[] {
  const normalized = entries
    .map((entry) => normalizeEntry(entry as unknown as Record<string, unknown>))
    .filter((entry): entry is GameEntry => entry !== null);
  commit(normalized);
  return normalized;
}

export function toggleEntryFavorite(id: string): void {
  commit(
    currentEntries().map((e) =>
      e.id === id ? { ...e, favorite: !e.favorite } : e
    )
  );
}

export function newEntry(): GameEntry {
  return {
    id: `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    title: "",
    status: "playing",
    platform: "pc",
    hours: 0,
    date: new Date().toISOString(),
    scores: { gameplay: 5, story: 5, graphics: 5, sound: 5, atmosphere: 5, replay: 5 },
    review: "",
    pros: [],
    cons: [],
    tags: [],
    favorite: false,
    cover: null,
    description: null,
    steamAppId: null,
    languages: [],
    pcRequirements: null,
    screenshots: [],
    videos: [],
  };
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

export function formatHours(hours: number): string {
  if (hours <= 0) return "—";
  if (Number.isInteger(hours)) return `${hours} ч`;
  return `${hours.toFixed(1)} ч`;
}

export function scoreLabel(score: number): string {
  if (score >= 9) return "Шедевр";
  if (score >= 7.5) return "Отлично";
  if (score >= 6) return "Хорошо";
  if (score >= 4) return "Средне";
  if (score > 0) return "Слабо";
  return "Без оценки";
}

export function computeStats(entries: GameEntry[]): GameStats {
  const total = entries.length;
  const rated = entries.filter((e) => averageScore(e) > 0);
  const avg =
    rated.length > 0
      ? rated.reduce((s, e) => s + averageScore(e), 0) / rated.length
      : 0;
  const best = [...rated].sort((a, b) => averageScore(b) - averageScore(a))[0] ?? null;
  const hoursTotal = entries.reduce((s, e) => s + e.hours, 0);
  const favorites = entries.filter((e) => e.favorite).length;

  const byPlatform = new Map<GamePlatform, number>();
  for (const e of entries) {
    byPlatform.set(e.platform, (byPlatform.get(e.platform) ?? 0) + 1);
  }
  const platformBars = [...byPlatform.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([platform, count]) => ({
      platform,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    }));

  const statusCounts = STATUSES.map((s) => ({
    status: s.value,
    label: s.label,
    count: entries.filter((e) => e.status === s.value).length,
  }));

  const tagCounts = new Map<string, number>();
  for (const e of entries) {
    for (const t of e.tags) {
      tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    }
  }
  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([tag, count]) => ({ tag, count }));

  return { total, avg, best, hoursTotal, favorites, platformBars, statusCounts, topTags };
}
