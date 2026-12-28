"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Gamepad2,
  LayoutGrid,
  Library,
  List,
  ListPlus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

import {
  applyEntryFilters,
  DEFAULT_FILTERS,
  EntryFilters,
  type FilterState,
} from "./entry-filters";
import { EntryCard } from "./entry-card";
import { EntryDetail } from "./entry-detail";
import {
  EntryForm,
  entryToForm,
  formToEntry,
  type EntryFormValues,
} from "./entry-form";
import { StatsDashboard } from "./stats-dashboard";
import { AccountSyncDialog } from "./account-sync-dialog";
import { ExportSurveyDialog } from "./export-survey-dialog";
import { ImportDialog } from "./import-dialog";
import { RecommendationsCarousel } from "./recommendations-carousel";
import { SwitchLibraryDialog } from "./switch-library-dialog";
import type { SelectionGame } from "@/lib/game-selection";
import { selectionToEntry } from "@/lib/game-selection";
import {
  loadPcProfile,
  savePcProfile,
  type PcProfile,
} from "@/lib/pc-hardware";
import {
  switchGameToEntry,
  type SwitchGame,
} from "@/lib/switch-library";
import {
  addEntry,
  computeStats,
  deleteEntry,
  ensureTestEntry,
  getEntriesSnapshot,
  getServerEntriesSnapshot,
  importEntries,
  mergeTags,
  newEntry,
  replaceAllEntries,
  subscribeEntries,
  toggleEntryFavorite,
  updateEntry,
  type ImportMode,
} from "@/lib/gaming-diary";
import {
  clearAccount,
  getAccountSnapshot,
  getServerAccountSnapshot,
  pushEntries,
  setAccount,
  subscribeAccount,
  syncAccount,
  updateAccountSyncTime,
  type AccountSyncResult,
  type AccountSyncStatus,
} from "@/lib/account-sync";
import type { GameEntry, PlayStatus } from "@/lib/gaming-diary-types";
import type { SteamGameDetails } from "@/lib/steam-types";
import { cn } from "@/lib/utils";

/**
 * Фоново дозаполняет запись данными Steam (описание, языки, требования,
 * жанры-теги). Если API недоступен (например, статическая сборка), запись
 * остаётся с базовыми данными.
 */
async function enrichEntryFromSteam(
  entryId: string,
  appId: number | null
): Promise<void> {
  if (!appId) return;
  try {
    const response = await fetch(`/api/games/${appId}`);
    if (!response.ok) return;
    const details = (await response.json()) as Partial<SteamGameDetails>;
    if (!details || details.appId !== appId) return;
    const current = getEntriesSnapshot().find((entry) => entry.id === entryId);
    if (!current) return;
    const languages =
      current.languages.length > 0
        ? current.languages
        : Array.isArray(details.languages)
          ? details.languages
          : [];
    const genres = Array.isArray(details.genres) ? details.genres : [];
    const screenshots =
      current.screenshots.length > 0
        ? current.screenshots
        : Array.isArray(details.screenshots)
          ? details.screenshots
          : [];
    const videos =
      current.videos.length > 0
        ? current.videos
        : Array.isArray(details.videos)
          ? details.videos
          : [];
    const next: GameEntry = {
      ...current,
      steamAppId: current.steamAppId ?? appId,
      cover:
        current.cover ??
        (typeof details.cover === "string" ? details.cover : null),
      description:
        current.description ??
        (typeof details.description === "string" ? details.description : null),
      languages,
      pcRequirements: current.pcRequirements ?? details.pcRequirements ?? null,
      screenshots,
      videos,
      tags: mergeTags(current.tags, genres),
    };
    const changed =
      next.cover !== current.cover ||
      next.description !== current.description ||
      next.languages !== current.languages ||
      next.pcRequirements !== current.pcRequirements ||
      next.screenshots !== current.screenshots ||
      next.videos !== current.videos ||
      next.tags.join("|") !== current.tags.join("|");
    if (changed) updateEntry(next);
  } catch {
    // оффлайн или статический хостинг — молча оставляем базовые данные
  }
}

type DialogState =
  | { mode: "closed" }
  | { mode: "add" }
  | { mode: "edit"; entry: GameEntry }
  | { mode: "detail"; entry: GameEntry }
  | { mode: "delete"; entry: GameEntry };

type DiaryView = "diary" | "backlog";
type EntriesLayout = "list" | "tile";

const LAYOUT_STORAGE_KEY = "gaming-diary:layout:v1";

const layoutListeners = new Set<() => void>();
let layoutCache: EntriesLayout | null = null;

function getLayoutSnapshot(): EntriesLayout {
  if (layoutCache === null) {
    try {
      const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
      layoutCache = saved === "tile" || saved === "list" ? saved : "list";
    } catch {
      layoutCache = "list";
    }
  }
  return layoutCache;
}

function getServerLayoutSnapshot(): EntriesLayout {
  return "list";
}

function subscribeLayout(listener: () => void): () => void {
  layoutListeners.add(listener);
  return () => {
    layoutListeners.delete(listener);
  };
}

function saveLayoutPreference(next: EntriesLayout): void {
  layoutCache = next;
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, next);
  } catch {
    // localStorage недоступен — вид сохранится только до перезагрузки
  }
  for (const listener of layoutListeners) listener();
}

export function GamingDiaryApp() {
  const entries = useSyncExternalStore(
    subscribeEntries,
    getEntriesSnapshot,
    getServerEntriesSnapshot
  );
  const account = useSyncExternalStore(
    subscribeAccount,
    getAccountSnapshot,
    getServerAccountSnapshot
  );
  const layout = useSyncExternalStore(
    subscribeLayout,
    getLayoutSnapshot,
    getServerLayoutSnapshot
  );
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [view, setView] = useState<DiaryView>("diary");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<AccountSyncStatus>("idle");
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const [formValues, setFormValues] = useState<EntryFormValues | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [pcProfile, setPcProfile] = useState<PcProfile>(() => loadPcProfile());
  // инкремент при каждом открытии: диалог опроса монтируется заново
  // и подхватывает сохранённый прогресс из localStorage
  const [surveySession, setSurveySession] = useState(0);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const readyAccountKeyRef = useRef<string | null>(null);
  const lastPushedRef = useRef<string | null>(null);
  const syncErrorNotifiedRef = useRef(false);
  const openSurvey = () => {
    setSurveySession((session) => session + 1);
    setSurveyOpen(true);
  };

  useEffect(() => {
    ensureTestEntry();
  }, []);

  const applyAccountResult = useCallback((result: AccountSyncResult) => {
    setAccount(result.account);
    const merged = replaceAllEntries(result.entries);
    lastPushedRef.current = JSON.stringify(merged);
    readyAccountKeyRef.current = `${result.account.login}:${result.account.gistId}`;
    syncErrorNotifiedRef.current = false;
    setSyncStatus("synced");
  }, []);

  // При загрузке с сохранённым аккаунтом или после входа подтягиваем Gist
  // и объединяем записи до того, как включится авто-отправка изменений.
  useEffect(() => {
    if (!account) {
      readyAccountKeyRef.current = null;
      return;
    }
    const key = `${account.login}:${account.gistId}`;
    if (readyAccountKeyRef.current === key) return;
    let cancelled = false;
    void (async () => {
      setSyncStatus("syncing");
      try {
        const result = await syncAccount(account, getEntriesSnapshot());
        if (cancelled) return;
        applyAccountResult(result);
      } catch {
        if (!cancelled) setSyncStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [account, applyAccountResult]);

  // Автоматическая отправка локальных изменений в Gist (с задержкой,
  // чтобы не отправлять запрос на каждое нажатие клавиши).
  useEffect(() => {
    if (!account) return;
    const key = `${account.login}:${account.gistId}`;
    if (readyAccountKeyRef.current !== key) return;
    const serialized = JSON.stringify(entries);
    if (serialized === lastPushedRef.current) return;
    const { token, gistId } = account;
    const timer = window.setTimeout(() => {
      setSyncStatus("syncing");
      void (async () => {
        try {
          const { updatedAt } = await pushEntries(token, gistId, entries);
          lastPushedRef.current = serialized;
          syncErrorNotifiedRef.current = false;
          updateAccountSyncTime(updatedAt);
          setSyncStatus("synced");
        } catch {
          setSyncStatus("error");
          if (!syncErrorNotifiedRef.current) {
            syncErrorNotifiedRef.current = true;
            toast.error("Не удалось синхронизировать дневник с GitHub");
          }
        }
      })();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [account, entries]);

  const logoutAccount = () => {
    clearAccount();
    readyAccountKeyRef.current = null;
    lastPushedRef.current = null;
    syncErrorNotifiedRef.current = false;
    setSyncStatus("idle");
  };

  const changeLayout = (next: EntriesLayout) => {
    saveLayoutPreference(next);
  };

  const filterByWord = (word: string) => {
    setFilters((current) => ({
      ...DEFAULT_FILTERS,
      sort: current.sort,
      query: word,
    }));
    window.requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  // Фоновое дозаполнение старых записей: описание, языки, требования и теги
  // из Steam для тех, у кого уже известен appid (например, из ссылки обложки).
  useEffect(() => {
    const pending = getEntriesSnapshot().filter(
      (entry) =>
        entry.steamAppId !== null &&
        (!entry.description ||
          entry.languages.length === 0 ||
          entry.pcRequirements === null ||
          (entry.screenshots.length === 0 && entry.videos.length === 0))
    );
    if (pending.length === 0) return;
    let cancelled = false;
    void (async () => {
      for (const entry of pending.slice(0, 20)) {
        if (cancelled) return;
        await enrichEntryFromSteam(entry.id, entry.steamAppId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const changePcProfile = (profile: PcProfile) => {
    setPcProfile(profile);
    savePcProfile(profile);
  };

  const stats = useMemo(() => computeStats(entries), [entries]);
  const backlogEntries = useMemo(
    () => entries.filter((entry) => entry.status === "planned"),
    [entries]
  );
  const baseEntries = view === "backlog" ? backlogEntries : entries;

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of baseEntries) {
      for (const t of e.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts.keys()].sort((a, b) => a.localeCompare(b, "ru"));
  }, [baseEntries]);

  const visible = useMemo(
    () => applyEntryFilters(baseEntries, filters, pcProfile),
    [baseEntries, filters, pcProfile]
  );

  const openAdd = (status: PlayStatus = "playing") => {
    const base = newEntry();
    const entry =
      status === "planned"
        ? {
            ...base,
            status,
            // Игра в бэклоге ещё не оценена
            scores: {
              gameplay: 0,
              story: 0,
              graphics: 0,
              sound: 0,
              atmosphere: 0,
              replay: 0,
            },
          }
        : { ...base, status };
    setFormValues(entryToForm(entry));
    setDialog({ mode: "add" });
  };

  const openEdit = (entry: GameEntry) => {
    setFormValues(entryToForm(entry));
    setDialog({ mode: "edit", entry });
  };

  const submitForm = () => {
    if (!formValues) return;
    if (dialog.mode === "add") {
      const created = formToEntry(formValues, newEntry());
      addEntry(created);
      toast.success(`«${created.title}» добавлена в дневник`);
    } else if (dialog.mode === "edit") {
      const updated = formToEntry(formValues, dialog.entry);
      updateEntry(updated);
      toast.success("Запись сохранена");
    }
    setDialog({ mode: "closed" });
    setFormValues(null);
  };

  const confirmDelete = () => {
    if (dialog.mode !== "delete") return;
    const { entry } = dialog;
    deleteEntry(entry.id);
    toast.success(`«${entry.title}» удалена из дневника`);
    setDialog({ mode: "closed" });
  };

  const toggleFavorite = (id: string) => {
    toggleEntryFavorite(id);
  };

  const applyImport = (imported: GameEntry[], mode: ImportMode) => {
    const { added, skipped } = importEntries(imported, mode);
    if (added > 0) {
      toast.success(
        `Импортировано записей: ${added}` +
          (skipped > 0 ? `, пропущено дубликатов: ${skipped}` : "")
      );
    } else {
      toast.info("Новых записей нет — все уже есть в дневнике");
    }
    setImportOpen(false);
  };

  const addToDiaryFromSurvey = (imported: GameEntry[]) => {
    const { added, skipped } = importEntries(imported, "merge");
    if (added > 0) {
      toast.success(
        `Добавлено записей: ${added}` +
          (skipped > 0 ? `, пропущено дубликатов: ${skipped}` : "")
      );
    } else {
      toast.info("Эти игры уже есть в дневнике");
    }
    for (const entry of imported) {
      if (!entry.steamAppId) continue;
      const added = getEntriesSnapshot().find((item) => item.id === entry.id);
      if (added) void enrichEntryFromSteam(added.id, entry.steamAppId);
    }
    setSurveyOpen(false);
  };

  const findExistingEntry = (candidate: GameEntry): GameEntry | undefined =>
    entries.find(
      (entry) =>
        (candidate.steamAppId !== null &&
          entry.steamAppId === candidate.steamAppId) ||
        entry.title.trim().toLowerCase() ===
          candidate.title.trim().toLowerCase()
    );

  const addRecommendedToBacklog = (game: SelectionGame) => {
    const candidate = selectionToEntry(game, "planned");
    const existing = findExistingEntry(candidate);
    if (existing) {
      toast.info(
        existing.status === "planned"
          ? `«${game.title}» уже в бэклоге`
          : `«${game.title}» уже есть в дневнике`
      );
      return;
    }
    addEntry(candidate);
    void enrichEntryFromSteam(candidate.id, candidate.steamAppId);
    toast.success(`«${game.title}» добавлена в бэклог`);
  };

  const addSwitchGame = (game: SwitchGame, status: PlayStatus) => {
    const candidate = switchGameToEntry(game, status);
    const existing = findExistingEntry(candidate);
    if (existing) {
      toast.info(`«${game.title}» уже есть в дневнике`);
      return;
    }
    addEntry(candidate);
    void enrichEntryFromSteam(candidate.id, candidate.steamAppId);
    toast.success(
      status === "planned"
        ? `«${game.title}» добавлена в бэклог`
        : `«${game.title}» добавлена в дневник`
    );
  };

  const moveToBacklog = (entry: GameEntry) => {
    updateEntry({ ...entry, status: "planned" });
    toast.success(`«${entry.title}» добавлена в бэклог`);
  };

  const startPlaying = (entry: GameEntry) => {
    updateEntry({ ...entry, status: "playing" });
    toast.success(`«${entry.title}» теперь в статусе «Играю»`);
  };

  const changeView = (next: DiaryView) => {
    setView(next);
    setFilters({ ...DEFAULT_FILTERS });
  };

  const isFormOpen = dialog.mode === "add" || dialog.mode === "edit";
  const activeFilterCount = [
    filters.query.trim() !== "",
    filters.status !== "all",
    filters.platform !== "all",
    filters.tag !== null,
    filters.favoritesOnly,
    filters.hardware !== "all",
  ].filter(Boolean).length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:py-10">
      <header className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Gamepad2 className="h-6 w-6" aria-hidden />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Игровой дневник</h1>
              <p className="text-sm text-muted-foreground">
                Впечатления и разбор игровых сессий
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="lg" onClick={openSurvey}>
              <Sparkles aria-hidden /> Подбор игр
            </Button>
            <Button variant="outline" size="lg" onClick={() => setSwitchOpen(true)}>
              <Library aria-hidden /> Библиотека Switch
            </Button>
            <Button variant="outline" size="lg" onClick={() => setImportOpen(true)}>
              <Upload aria-hidden /> Импорт JSON
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => setAccountOpen(true)}
              title={
                account
                  ? "Синхронизация дневника с GitHub"
                  : "Войти в аккаунт для синхронизации между устройствами"
              }
            >
              <User aria-hidden />
              <span className="max-w-[10rem] truncate">
                {account
                  ? syncStatus === "syncing"
                    ? "Синхронизация…"
                    : account.login
                  : "Войти в аккаунт"}
              </span>
            </Button>
            <Button size="lg" onClick={() => openAdd()}>
              <Plus aria-hidden /> Новая запись
            </Button>
          </div>
        </div>

        <RecommendationsCarousel
          entries={entries}
          onAddToBacklog={addRecommendedToBacklog}
        />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Разделы дневника"
          className="inline-flex rounded-lg bg-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "diary"}
            onClick={() => changeView("diary")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              view === "diary"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Дневник
            <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary">
              {entries.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "backlog"}
            onClick={() => changeView("backlog")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              view === "backlog"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ListPlus className="h-3.5 w-3.5" aria-hidden />
            Бэклог
            <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary">
              {backlogEntries.length}
            </span>
          </button>
        </div>
        <p className="text-sm text-muted-foreground">
          {view === "backlog"
            ? "Игры, в которые хочется поиграть"
            : "Все ваши игровые записи"}
        </p>
      </div>

      {view === "diary" && (
        <StatsDashboard
          entries={entries}
          stats={stats}
          onSelectWord={filterByWord}
          onOpenEntry={(id) => {
            const entry = entries.find((e) => e.id === id);
            if (entry) setDialog({ mode: "detail", entry });
          }}
        />
      )}

      {view === "diary" && entries.length === 0 && (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted">
            <Gamepad2 className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
          <h2 className="mt-4 text-lg font-semibold">Дневник пока пуст</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Добавьте первую запись: оцените игру по шести критериям, запишите
            плюсы, минусы и впечатления от сессий.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => openAdd()}>
              <Plus aria-hidden /> Добавить игру
            </Button>
            <Button variant="outline" onClick={openSurvey}>
              <Sparkles aria-hidden /> Подобрать игры
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload aria-hidden /> Импортировать из JSON
            </Button>
          </div>
        </div>
      )}

      {view === "backlog" && backlogEntries.length === 0 && (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted">
            <ListPlus className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
          <h2 className="mt-4 text-lg font-semibold">В бэклоге пока пусто</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Добавьте игры из рекомендаций выше, из библиотеки Switch или
            создайте запись со статусом «Хочу поиграть».
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => openAdd("planned")}>
              <Plus aria-hidden /> Добавить в бэклог
            </Button>
            <Button variant="outline" onClick={() => setSwitchOpen(true)}>
              <Library aria-hidden /> Библиотека Switch
            </Button>
          </div>
        </div>
      )}

      {baseEntries.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <aside className="hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:pr-1">
            <EntryFilters
              idPrefix="sidebar"
              filters={filters}
              onChange={setFilters}
              availableTags={availableTags}
              resultCount={visible.length}
              totalCount={baseEntries.length}
              pcProfile={pcProfile}
              onPcProfileChange={changePcProfile}
              hideStatus={view === "backlog"}
            />
          </aside>

          <div ref={resultsRef} className="min-w-0 scroll-mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="lg:hidden"
                  onClick={() => setFiltersOpen(true)}
                >
                  <SlidersHorizontal aria-hidden /> Фильтры
                  {activeFilterCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">
                      {activeFilterCount}
                    </span>
                  )}
                </Button>
                {filters.query.trim() && (
                  <button
                    type="button"
                    onClick={() => setFilters({ ...filters, query: "" })}
                    className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent"
                  >
                    Поиск: «{filters.query.trim()}»
                    <X className="h-3 w-3" aria-hidden />
                    <span className="sr-only">Очистить поиск</span>
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Вид отображения записей"
                className="inline-flex rounded-lg bg-muted p-1"
              >
                <button
                  type="button"
                  aria-pressed={layout === "list"}
                  onClick={() => changeLayout("list")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    layout === "list"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <List className="h-3.5 w-3.5" aria-hidden /> Список
                </button>
                <button
                  type="button"
                  aria-pressed={layout === "tile"}
                  onClick={() => changeLayout("tile")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    layout === "tile"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> Плитка
                </button>
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                По выбранным фильтрам ничего не найдено.
              </p>
            ) : (
              <div
                className={cn(
                  "grid gap-3",
                  layout === "tile" && "sm:grid-cols-2 xl:grid-cols-3"
                )}
              >
                {visible.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    layout={layout}
                    onOpen={() => setDialog({ mode: "detail", entry })}
                    onEdit={() => openEdit(entry)}
                    onDelete={() => setDialog({ mode: "delete", entry })}
                    onToggleFavorite={() => toggleFavorite(entry.id)}
                    onMoveToBacklog={() => moveToBacklog(entry)}
                    onStartPlaying={
                      view === "backlog"
                        ? () => startPlaying(entry)
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {baseEntries.length > 0 && (
        <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
          <SheetContent
            side="left"
            className="w-[90vw] max-w-sm overflow-y-auto"
          >
            <SheetHeader>
              <SheetTitle>Фильтры</SheetTitle>
              <SheetDescription>
                Поиск, сортировка и отбор записей дневника.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4">
              <EntryFilters
                idPrefix="sheet"
                filters={filters}
                onChange={setFilters}
                availableTags={availableTags}
                resultCount={visible.length}
                totalCount={baseEntries.length}
                pcProfile={pcProfile}
                onPcProfileChange={changePcProfile}
                hideStatus={view === "backlog"}
                className="border-0 p-0 shadow-none"
              />
            </div>
          </SheetContent>
        </Sheet>
      )}

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDialog({ mode: "closed" });
            setFormValues(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {dialog.mode === "edit" ? "Редактирование записи" : "Новая запись"}
            </DialogTitle>
            <DialogDescription>
              Оцените игру по критериям и зафиксируйте впечатления — всё
              сохранится на этом устройстве.
            </DialogDescription>
          </DialogHeader>
          {formValues && (
            <EntryForm
              values={formValues}
              onChange={setFormValues}
              onCancel={() => {
                setDialog({ mode: "closed" });
                setFormValues(null);
              }}
              onSubmit={submitForm}
              isEdit={dialog.mode === "edit"}
            />
          )}
        </DialogContent>
      </Dialog>

      <EntryDetail
        entry={dialog.mode === "detail" ? dialog.entry : null}
        open={dialog.mode === "detail"}
        onOpenChange={(open) => {
          if (!open) setDialog({ mode: "closed" });
        }}
        onEdit={() => {
          if (dialog.mode === "detail") openEdit(dialog.entry);
        }}
      />

      <AlertDialog
        open={dialog.mode === "delete"}
        onOpenChange={(open) => {
          if (!open) setDialog({ mode: "closed" });
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить запись?</AlertDialogTitle>
            <AlertDialogDescription>
              {dialog.mode === "delete" && `«${dialog.entry.title}» будет удалена безвозвратно вместе с оценками и разбором.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onApply={applyImport}
      />

      <SwitchLibraryDialog
        open={switchOpen}
        onOpenChange={setSwitchOpen}
        entries={entries}
        onAddGame={addSwitchGame}
      />

      <ExportSurveyDialog
        key={surveySession}
        open={surveyOpen}
        onOpenChange={setSurveyOpen}
        onAddToDiary={addToDiaryFromSurvey}
        knownEntries={entries}
      />

      <AccountSyncDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        account={account}
        entries={entries}
        status={syncStatus}
        onAuthResult={applyAccountResult}
        onLogout={logoutAccount}
      />

      <Toaster position="bottom-right" />
    </div>
  );
}
