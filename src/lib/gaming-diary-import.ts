"use client";

import type { GameEntry, GamePlatform, PlayStatus } from "./gaming-diary-types";
import {
  normalizeEntry,
  PLATFORMS,
  STATUSES,
} from "./gaming-diary";

/**
 * Модуль импорта JSON-файла со списком игр.
 *
 * Ожидаемый формат — массив записей дневника:
 * [
 *   {
 *     "title": "Ведьмак 3",
 *     "status": "completed",
 *     "platform": "pc",
 *     "hours": 128,
 *     "date": "2026-12-19T18:30:00.000Z",
 *     "scores": { "gameplay": 10, "story": 10, ... },
 *     "review": "...",
 *     "pros": ["..."],
 *     "cons": ["..."],
 *     "tags": ["rpg"],
 *     "favorite": true,
 *     "cover": "https://...",
 *     "description": "..."
 *   }
 * ]
 *
 * Также поддерживаются:
 *  - объект-обёртка: { "games": [...] } / { "entries": [...] } / { "items": [...] }
 *  - одиночная запись (не массив) — оборачивается в список
 *  - "name" вместо "title"
 *  - общий балл "score"/"rating" вместо детальных "scores" (копируется во все критерии)
 *  - статус и платформа русскими словами: "пройдена", "пк", "switch" и т.п.
 *  - id отсутствует — генерируется автоматически
 *  - date числом (timestamp) — конвертируется в ISO-строку
 */

export interface ImportParseResult {
  entries: GameEntry[];
  invalidCount: number;
  totalCount: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const STATUS_ALIASES: Record<string, PlayStatus> = {
  completed: "completed",
  "пройдена": "completed",
  "пройдено": "completed",
  "завершена": "completed",
  playing: "playing",
  "играю": "playing",
  "в процессе": "playing",
  dropped: "dropped",
  "брошена": "dropped",
  "заброшена": "dropped",
  planned: "planned",
  "в планах": "planned",
  "планирую": "planned",
  "хочу поиграть": "planned",
  "хочу сыграть": "planned",
  "бэклог": "planned",
  "в бэклоге": "planned",
  backlog: "planned",
  "want to play": "planned",
};

const PLATFORM_ALIASES: Record<string, GamePlatform> = {
  pc: "pc",
  "пк": "pc",
  "компьютер": "pc",
  "steam": "pc",
  playstation: "playstation",
  ps: "playstation",
  ps4: "playstation",
  ps5: "playstation",
  "соня": "playstation",
  xbox: "xbox",
  "иксбокс": "xbox",
  nintendo: "nintendo",
  switch: "nintendo",
  "свич": "nintendo",
  mobile: "mobile",
  "мобильное": "mobile",
  android: "mobile",
  ios: "mobile",
  other: "other",
  "другое": "other",
};

function generateId(): string {
  return `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Приводит произвольную запись из JSON к виду, который понимает normalizeEntry. */
function coerceRawRecord(input: unknown): Record<string, unknown> | null {
  if (!isRecord(input)) return null;
  const raw: Record<string, unknown> = { ...input };

  if (typeof raw.title !== "string" && typeof raw.name === "string") {
    raw.title = raw.name;
  }

  if (typeof raw.id !== "string" || raw.id.trim() === "") {
    raw.id = generateId();
  }

  // Русские/разговорные значения статуса и платформы → внутренние enum'ы
  if (typeof raw.status === "string") {
    raw.status = STATUS_ALIASES[raw.status.trim().toLowerCase()] ?? raw.status;
  }
  if (typeof raw.platform === "string") {
    raw.platform =
      PLATFORM_ALIASES[raw.platform.trim().toLowerCase()] ?? raw.platform;
  }

  // Числовой timestamp → ISO-строка
  if (typeof raw.date === "number" && Number.isFinite(raw.date)) {
    raw.date = new Date(raw.date).toISOString();
  }

  // Общий балл без детальных критериев → одинаковые значения по всем критериям
  const hasScores = isRecord(raw.scores);
  if (!hasScores) {
    const overall = Number(raw.score ?? raw.rating);
    if (Number.isFinite(overall) && overall >= 0 && overall <= 10) {
      raw.scores = {
        gameplay: overall,
        story: overall,
        graphics: overall,
        sound: overall,
        atmosphere: overall,
        replay: overall,
      };
    }
  }
  delete raw.score;
  delete raw.rating;

  return raw;
}

/** Достаёт список записей из распарсенного JSON любой из поддерживаемых форм. */
function extractList(data: unknown): { list: unknown[]; single: boolean } {
  if (Array.isArray(data)) return { list: data, single: false };
  if (isRecord(data)) {
    for (const key of ["games", "entries", "items", "list", "diary"]) {
      if (Array.isArray(data[key])) return { list: data[key], single: false };
    }
    // одиночная запись
    return { list: [data], single: true };
  }
  return { list: [], single: false };
}

/**
 * Разбирает текст JSON-файла в валидные записи дневника.
 * Бросает Error с понятным сообщением, если файл вообще не подходит.
 */
export function parseImportedGames(text: string): ImportParseResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    throw new Error("Файл пуст — нечего импортировать.");
  }

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Не удалось разобрать JSON: ${message}`);
  }

  const { list, single } = extractList(data);
  if (list.length === 0) {
    throw new Error(
      "В файле нет списка игр. Ожидается массив записей или объект с полем games / entries / items."
    );
  }

  const seenIds = new Set<string>();
  const entries: GameEntry[] = [];
  let invalidCount = 0;

  for (const item of list) {
    const coerced = coerceRawRecord(item);
    const entry = coerced ? normalizeEntry(coerced) : null;
    if (!entry || seenIds.has(entry.id)) {
      invalidCount += 1;
      continue;
    }
    seenIds.add(entry.id);
    entries.push(entry);
  }

  if (entries.length === 0) {
    if (single) {
      throw new Error(
        "Файл не похож на запись дневника: не найдено название игры (поля title / name)."
      );
    }
    throw new Error(
      `Не удалось распознать ни одной корректной записи из ${list.length}. ` +
        "У каждой записи должно быть непустое поле title."
    );
  }

  return { entries, invalidCount, totalCount: list.length };
}

export function platformLabel(value: GamePlatform): string {
  return PLATFORMS.find((p) => p.value === value)?.label ?? value;
}

export function statusLabel(value: PlayStatus): string {
  return STATUSES.find((s) => s.value === value)?.label ?? value;
}
