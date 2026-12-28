"use client";

import { normalizeEntry } from "./gaming-diary";
import type { GameEntry } from "./gaming-diary-types";

const ACCOUNT_STORAGE_KEY = "gaming-diary:github-account:v1";
const SYNC_FILE_NAME = "video-game-journal-sync.json";
const GITHUB_API = "https://api.github.com";

export interface GitHubAccount {
  token: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  gistId: string;
  lastSyncedAt: string | null;
}

export interface SyncPayload {
  version: 1;
  updatedAt: string;
  entries: GameEntry[];
}

export interface AccountSyncResult {
  account: GitHubAccount;
  entries: GameEntry[];
}

export type AccountSyncStatus = "idle" | "syncing" | "synced" | "error";

export class GitHubSyncError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubSyncError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStoredAccount(raw: unknown): GitHubAccount | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.token !== "string" || !raw.token.trim()) return null;
  if (typeof raw.login !== "string" || !raw.login.trim()) return null;
  if (typeof raw.gistId !== "string" || !raw.gistId.trim()) return null;
  return {
    token: raw.token.trim(),
    login: raw.login.trim(),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : null,
    avatarUrl:
      typeof raw.avatarUrl === "string" && raw.avatarUrl.startsWith("https://")
        ? raw.avatarUrl
        : null,
    gistId: raw.gistId.trim(),
    lastSyncedAt:
      typeof raw.lastSyncedAt === "string" ? raw.lastSyncedAt : null,
  };
}

function readAccountFromStorage(): GitHubAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    return parseStoredAccount(JSON.parse(raw));
  } catch {
    return null;
  }
}

const EMPTY_ACCOUNT: GitHubAccount | null = null;
let accountSnapshot: GitHubAccount | null | undefined;
const accountListeners = new Set<() => void>();

export function getAccountSnapshot(): GitHubAccount | null {
  if (accountSnapshot === undefined) {
    accountSnapshot = readAccountFromStorage();
  }
  return accountSnapshot;
}

export function getServerAccountSnapshot(): GitHubAccount | null {
  return EMPTY_ACCOUNT;
}

export function subscribeAccount(listener: () => void): () => void {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
  };
}

function commitAccount(account: GitHubAccount | null): void {
  accountSnapshot = account;
  if (typeof window !== "undefined") {
    try {
      if (account) {
        window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
      } else {
        window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
      }
    } catch {
      // localStorage недоступен — аккаунт живёт до перезагрузки
    }
  }
  for (const listener of accountListeners) listener();
}

export function setAccount(account: GitHubAccount): void {
  commitAccount(account);
}

export function clearAccount(): void {
  commitAccount(null);
}

export function updateAccountSyncTime(lastSyncedAt: string): void {
  const current = getAccountSnapshot();
  if (!current) return;
  commitAccount({ ...current, lastSyncedAt });
}

function normalizeEntries(value: unknown): GameEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map(normalizeEntry)
    .filter((entry): entry is GameEntry => entry !== null);
}

function entryScore(entry: GameEntry): number {
  const rated = Object.values(entry.scores).some((score) => score > 0);
  return (
    entry.review.trim().length +
    (entry.pros.length + entry.cons.length) * 20 +
    (rated ? 30 : 0) +
    (entry.cover ? 5 : 0) +
    entry.screenshots.length * 2 +
    entry.tags.length * 2
  );
}

/** Объединяет локальные и удалённые записи: уникальные id сохраняются,
 *  для одинаковых id остаётся более заполненная версия. */
export function mergeEntries(
  local: GameEntry[],
  remote: GameEntry[]
): GameEntry[] {
  const remoteById = new Map(remote.map((entry) => [entry.id, entry]));
  const result: GameEntry[] = [];
  for (const localEntry of local) {
    const remoteEntry = remoteById.get(localEntry.id);
    if (!remoteEntry) {
      result.push(localEntry);
      continue;
    }
    result.push(
      entryScore(remoteEntry) > entryScore(localEntry)
        ? remoteEntry
        : localEntry
    );
    remoteById.delete(localEntry.id);
  }
  for (const remoteEntry of remote) {
    if (remoteById.has(remoteEntry.id)) {
      result.push(remoteEntry);
      remoteById.delete(remoteEntry.id);
    }
  }
  return result;
}

async function githubFetch<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    let message = "";
    try {
      const data: unknown = await response.json();
      if (isRecord(data) && typeof data.message === "string") {
        message = data.message;
      }
    } catch {
      // тело ошибки может быть не JSON
    }
    throw new GitHubSyncError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

async function fetchViewer(token: string): Promise<{
  login: string;
  name: string | null;
  avatarUrl: string | null;
}> {
  const data = await githubFetch<Record<string, unknown>>(token, "/user");
  if (typeof data.login !== "string") {
    throw new GitHubSyncError(500, "GitHub не вернул логин пользователя");
  }
  return {
    login: data.login,
    name: typeof data.name === "string" && data.name.trim() ? data.name : null,
    avatarUrl:
      typeof data.avatar_url === "string" &&
      data.avatar_url.startsWith("https://")
        ? data.avatar_url
        : null,
  };
}

async function findSyncGist(token: string): Promise<string | null> {
  const maxPages = 5;
  for (let page = 1; page <= maxPages; page += 1) {
    const gists = await githubFetch<unknown[]>(
      token,
      `/gists?per_page=100&page=${page}`
    );
    if (!Array.isArray(gists) || gists.length === 0) return null;
    for (const item of gists) {
      if (!isRecord(item) || typeof item.id !== "string") continue;
      const files = item.files;
      if (isRecord(files) && SYNC_FILE_NAME in files) return item.id;
    }
    if (gists.length < 100) return null;
  }
  return null;
}

async function fetchRawText(token: string, url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.raw",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) {
    throw new GitHubSyncError(response.status, "");
  }
  return response.text();
}

async function readSyncGist(
  token: string,
  gistId: string
): Promise<SyncPayload | null> {
  const gist = await githubFetch<Record<string, unknown>>(
    token,
    `/gists/${encodeURIComponent(gistId)}`
  );
  const files = isRecord(gist.files) ? gist.files : null;
  const file = files && isRecord(files[SYNC_FILE_NAME]) ? files[SYNC_FILE_NAME] : null;
  if (!isRecord(file)) return null;
  let content = typeof file.content === "string" ? file.content : "";
  if (file.truncated === true && typeof file.raw_url === "string") {
    content = await fetchRawText(token, file.raw_url);
  }
  if (!content.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new GitHubSyncError(422, "Файл синхронизации повреждён");
  }
  if (!isRecord(parsed)) return null;
  return {
    version: 1,
    updatedAt:
      typeof parsed.updatedAt === "string"
        ? parsed.updatedAt
        : new Date(0).toISOString(),
    entries: normalizeEntries(parsed.entries),
  };
}

async function createSyncGist(
  token: string,
  payload: SyncPayload
): Promise<string> {
  const gist = await githubFetch<Record<string, unknown>>(token, "/gists", {
    method: "POST",
    body: JSON.stringify({
      description: "Игровой дневник — синхронизация списка игр",
      public: false,
      files: {
        [SYNC_FILE_NAME]: { content: JSON.stringify(payload) },
      },
    }),
  });
  if (typeof gist.id !== "string") {
    throw new GitHubSyncError(500, "GitHub не вернул id созданного Gist");
  }
  return gist.id;
}

async function writeSyncGist(
  token: string,
  gistId: string,
  payload: SyncPayload
): Promise<void> {
  await githubFetch<unknown>(token, `/gists/${encodeURIComponent(gistId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      files: {
        [SYNC_FILE_NAME]: { content: JSON.stringify(payload) },
      },
    }),
  });
}

/** Вход через GitHub: проверяет токен, находит/создаёт приватный Gist и
 *  объединяет локальный список с уже сохранённым в аккаунте. */
export async function loginWithGitHubToken(
  token: string,
  localEntries: GameEntry[]
): Promise<AccountSyncResult> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new GitHubSyncError(401, "Введите токен GitHub");
  }
  const viewer = await fetchViewer(cleanToken);
  let gistId = await findSyncGist(cleanToken);
  let remote: SyncPayload | null = null;
  if (gistId) {
    try {
      remote = await readSyncGist(cleanToken, gistId);
    } catch (error) {
      if (error instanceof GitHubSyncError && error.status === 404) {
        gistId = null;
      } else {
        throw error;
      }
    }
  }
  const entries = remote ? mergeEntries(localEntries, remote.entries) : localEntries;
  const payload: SyncPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries,
  };
  if (gistId) {
    await writeSyncGist(cleanToken, gistId, payload);
  } else {
    gistId = await createSyncGist(cleanToken, payload);
  }
  return {
    account: {
      token: cleanToken,
      login: viewer.login,
      name: viewer.name,
      avatarUrl: viewer.avatarUrl,
      gistId,
      lastSyncedAt: payload.updatedAt,
    },
    entries,
  };
}

/** Ручная синхронизация: скачивает Gist, объединяет с локальными записями
 *  и сохраняет результат обратно. */
export async function syncAccount(
  account: GitHubAccount,
  localEntries: GameEntry[]
): Promise<AccountSyncResult> {
  let gistId = account.gistId;
  let remote: SyncPayload | null = null;
  try {
    remote = await readSyncGist(account.token, gistId);
  } catch (error) {
    if (error instanceof GitHubSyncError && error.status === 404) {
      remote = null;
      gistId = "";
    } else {
      throw error;
    }
  }
  const entries = remote
    ? mergeEntries(localEntries, remote.entries)
    : localEntries;
  const payload: SyncPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries,
  };
  if (gistId) {
    await writeSyncGist(account.token, gistId, payload);
  } else {
    gistId = await createSyncGist(account.token, payload);
  }
  return {
    account: { ...account, gistId, lastSyncedAt: payload.updatedAt },
    entries,
  };
}

/** Фоновая отправка текущего списка записей в Gist. */
export async function pushEntries(
  token: string,
  gistId: string,
  entries: GameEntry[]
): Promise<{ updatedAt: string }> {
  const payload: SyncPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries,
  };
  await writeSyncGist(token, gistId, payload);
  return { updatedAt: payload.updatedAt };
}

export function describeGitHubError(error: unknown): string {
  if (error instanceof GitHubSyncError) {
    if (error.status === 401) {
      return "Неверный или просроченный токен GitHub. Проверьте токен и попробуйте снова.";
    }
    if (error.status === 403) {
      return "GitHub отклонил запрос: у токена нет права gist или превышен лимит запросов.";
    }
    if (error.status === 404) {
      return "Не найдено в GitHub: проверьте токен и доступ к Gist.";
    }
    if (error.status === 422) {
      return "Файл синхронизации в Gist повреждён или имеет неверный формат.";
    }
    return `Ошибка GitHub (${error.status})${error.message ? `: ${error.message}` : ""}`;
  }
  if (error instanceof TypeError) {
    return "Не удалось связаться с GitHub. Проверьте подключение к интернету.";
  }
  return error instanceof Error ? error.message : "Неизвестная ошибка";
}
