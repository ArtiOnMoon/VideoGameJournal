"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Gamepad2, Plus, Sparkles, Upload } from "lucide-react";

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
import {
  addEntry,
  computeStats,
  deleteEntry,
  ensureTestEntry,
  getEntriesSnapshot,
  getServerEntriesSnapshot,
  importEntries,
  newEntry,
  subscribeEntries,
  toggleEntryFavorite,
  updateEntry,
  type ImportMode,
} from "@/lib/gaming-diary";
import type { GameEntry } from "@/lib/gaming-diary-types";

type DialogState =
  | { mode: "closed" }
  | { mode: "add" }
  | { mode: "edit"; entry: GameEntry }
  | { mode: "detail"; entry: GameEntry }
  | { mode: "delete"; entry: GameEntry };

export function GamingDiaryApp() {
  const entries = useSyncExternalStore(
    subscribeEntries,
    getEntriesSnapshot,
    getServerEntriesSnapshot
  );
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const [formValues, setFormValues] = useState<EntryFormValues | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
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

  const stats = useMemo(() => computeStats(entries), [entries]);

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      for (const t of e.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts.keys()].sort((a, b) => a.localeCompare(b, "ru"));
  }, [entries]);

  const visible = useMemo(
    () => applyEntryFilters(entries, filters),
    [entries, filters]
  );

  const openAdd = () => {
    const entry = newEntry();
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
    setSurveyOpen(false);
  };

  const isFormOpen = dialog.mode === "add" || dialog.mode === "edit";

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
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
          <Button variant="outline" size="lg" onClick={() => setImportOpen(true)}>
            <Upload aria-hidden /> Импорт JSON
          </Button>
          <Button size="lg" onClick={openAdd}>
            <Plus aria-hidden /> Новая запись
          </Button>
        </div>
      </header>

      <StatsDashboard
        stats={stats}
        onOpenEntry={(id) => {
          const entry = entries.find((e) => e.id === id);
          if (entry) setDialog({ mode: "detail", entry });
        }}
      />

      {entries.length > 0 && (
        <EntryFilters
          filters={filters}
          onChange={setFilters}
          availableTags={availableTags}
          resultCount={visible.length}
          totalCount={entries.length}
        />
      )}

      {entries.length === 0 && (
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
            <Button onClick={openAdd}>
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

      {entries.length > 0 && visible.length === 0 && (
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
