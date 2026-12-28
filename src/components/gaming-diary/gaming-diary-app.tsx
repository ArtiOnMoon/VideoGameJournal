"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Gamepad2, Library, ListPlus, Plus, Sparkles, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  subscribeEntries,
  toggleEntryFavorite,
  updateEntry,
  type ImportMode,
} from "@/lib/gaming-diary";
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

export function GamingDiaryApp() {
  const entries = useSyncExternalStore(
    subscribeEntries,
    getEntriesSnapshot,
    getServerEntriesSnapshot
  );
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [view, setView] = useState<DiaryView>("diary");
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const [formValues, setFormValues] = useState<EntryFormValues | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [pcProfile, setPcProfile] = useState<PcProfile>(() => loadPcProfile());
  // инкремент при каждом открытии: диалог опроса монтируется заново
  // и подхватывает сохранённый прогресс из localStorage
  const [surveySession, setSurveySession] = useState(0);
  const openSurvey = () => {
    setSurveySession((session) => session + 1);
    setSurveyOpen(true);
  };

  useEffect(() => {
    ensureTestEntry();
  }, []);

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

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:py-10">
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
          stats={stats}
          onOpenEntry={(id) => {
            const entry = entries.find((e) => e.id === id);
            if (entry) setDialog({ mode: "detail", entry });
          }}
        />
      )}

      {baseEntries.length > 0 && (
        <EntryFilters
          filters={filters}
          onChange={setFilters}
          availableTags={availableTags}
          resultCount={visible.length}
          totalCount={baseEntries.length}
          pcProfile={pcProfile}
          onPcProfileChange={changePcProfile}
          hideStatus={view === "backlog"}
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

      {baseEntries.length > 0 && visible.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          По выбранным фильтрам ничего не найдено.
        </p>
      )}

      <div className="grid gap-3">
        {visible.map((entry) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            onOpen={() => setDialog({ mode: "detail", entry })}
            onEdit={() => openEdit(entry)}
            onDelete={() => setDialog({ mode: "delete", entry })}
            onToggleFavorite={() => toggleFavorite(entry.id)}
            onMoveToBacklog={() => moveToBacklog(entry)}
            onStartPlaying={
              view === "backlog" ? () => startPlaying(entry) : undefined
            }
          />
        ))}
      </div>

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
      />

      <Toaster position="bottom-right" />
    </div>
  );
}
