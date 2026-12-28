"use client";

import { useCallback, useRef, useState } from "react";
import { AlertTriangle, FileUp, ListPlus, RefreshCw, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import {
  parseImportedGames,
  platformLabel,
  statusLabel,
} from "@/lib/gaming-diary-import";
import type { ImportMode } from "@/lib/gaming-diary";
import type { GameEntry } from "@/lib/gaming-diary-types";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (entries: GameEntry[], mode: ImportMode) => void;
}

type ParseState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: ReturnType<typeof parseImportedGames> };

export function ImportDialog({ open, onOpenChange, onApply }: ImportDialogProps) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ImportMode>("merge");
  const [state, setState] = useState<ParseState>({ kind: "idle" });
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setText("");
    setState({ kind: "idle" });
    setFileName(null);
    setMode("merge");
  }, []);

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const readFile = useCallback((file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setText(content);
      try {
        setState({ kind: "ready", result: parseImportedGames(content) });
      } catch (err) {
        setState({
          kind: "error",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    };
    reader.onerror = () => {
      setState({ kind: "error", message: "Не удалось прочитать файл." });
    };
    reader.readAsText(file, "utf-8");
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) readFile(file);
    event.target.value = "";
  };

  const handleParseText = () => {
    try {
      setState({ kind: "ready", result: parseImportedGames(text) });
    } catch (err) {
      setState({
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const result = state.kind === "ready" ? state.result : null;
  const canApply = result !== null && result.entries.length > 0;

  const handleApply = () => {
    if (!canApply || !result) return;
    onApply(result.entries, mode);
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Импорт игр из JSON</DialogTitle>
          <DialogDescription>
            Загрузите файл со списком игр или вставьте JSON вручную. Поддерживаются
            массив записей и объекты с полем games / entries / items.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div
            className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-5 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) readFile(file);
            }}
          >
            <FileUp className="h-6 w-6 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">
              {fileName
                ? `Файл: ${fileName}`
                : "Перетащите .json-файл сюда или выберите на диске"}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload aria-hidden /> Выбрать файл
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="import-json">…или вставьте JSON вручную</Label>
            <Textarea
              id="import-json"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setState({ kind: "idle" });
                setFileName(null);
              }}
              placeholder='[ { "title": "Hades", "status": "completed", "platform": "pc", ... } ]'
              rows={6}
              className="font-mono text-xs"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleParseText}
              disabled={text.trim() === ""}
            >
              Проверить
            </Button>
          </div>

          {state.kind === "error" && (
            <Alert variant="destructive">
              <AlertTriangle aria-hidden />
              <AlertTitle>Ошибка импорта</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}

          {result && (
            <Alert>
              <ListPlus aria-hidden />
              <AlertTitle>
                Найдено записей: {result.totalCount}. Готовы к импорту:{" "}
                {result.entries.length}.
                {result.invalidCount > 0 &&
                  ` Пропущено некорректных: ${result.invalidCount}.`}
              </AlertTitle>
              <AlertDescription>
                <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs">
                  {result.entries.slice(0, 12).map((entry) => (
                    <li key={entry.id} className="flex items-baseline gap-2">
                      <span className="font-medium">{entry.title}</span>
                      <span className="text-muted-foreground">
                        {platformLabel(entry.platform)} · {statusLabel(entry.status)} ·{" "}
                        {entry.hours > 0 ? `${entry.hours} ч` : "—"}
                      </span>
                    </li>
                  ))}
                  {result.entries.length > 12 && (
                    <li className="text-muted-foreground">
                      …и ещё {result.entries.length - 12}
                    </li>
                  )}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          <RadioGroup
            value={mode}
            onValueChange={(value) => setMode(value as ImportMode)}
            className="gap-3"
          >
            <div className="flex items-start gap-2">
              <RadioGroupItem value="merge" id="import-mode-merge" className="mt-1" />
              <div>
                <Label htmlFor="import-mode-merge">Добавить к дневнику</Label>
                <p className="text-xs text-muted-foreground">
                  Новые записи добавятся, совпадающие по id — пропустятся.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <RadioGroupItem value="replace" id="import-mode-replace" className="mt-1" />
              <div>
                <Label htmlFor="import-mode-replace">Заменить дневник</Label>
                <p className="text-xs text-muted-foreground">
                  Текущие записи будут удалены и заменены импортированными.
                </p>
              </div>
            </div>
          </RadioGroup>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            Отмена
          </Button>
          <Button type="button" onClick={handleApply} disabled={!canApply}>
            {mode === "replace" ? (
              <RefreshCw aria-hidden />
            ) : (
              <ListPlus aria-hidden />
            )}
            Импортировать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
