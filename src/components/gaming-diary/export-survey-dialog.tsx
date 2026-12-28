"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Heart,
  ListPlus,
  RotateCcw,
  SkipForward,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Meh,
} from "lucide-react";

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
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { GameCover } from "@/components/game-cover";
import { toast } from "sonner";

import { loadCatalog, staticCatalog } from "@/lib/game-catalog";
import {
  excludeKnownSelectionGames,
  selectionFromCatalog,
  selectionFromSwitch,
  type SelectionGame,
} from "@/lib/game-selection";
import { switchCatalog } from "@/lib/switch-library";
import {
  REACTIONS,
  buildSurveyEntries,
  computeTasteProfile,
  emptySurveyState,
  loadSurveyState,
  pickNextGame,
  reactionPreset,
  resetSurveyState,
  saveSurveyState,
  type SurveyReaction,
  type SurveySource,
  type SurveyState,
} from "@/lib/gaming-survey";
import { PLATFORMS, formatHours } from "@/lib/gaming-diary";
import { exportFileName, downloadJsonFile } from "@/lib/gaming-diary-export";
import type {
  GameEntry,
  GamePlatform,
  PlayStatus,
} from "@/lib/gaming-diary-types";

import { cn } from "@/lib/utils";

interface ExportSurveyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** «Добавить в дневник» — вливает собранные записи (merge) */
  onAddToDiary: (entries: GameEntry[]) => void;
  /** Записи дневника: игры из них не предлагаются в подборе. */
  knownEntries: GameEntry[];
}

type Phase = "intro" | "card" | "done";

const HOURS_OPTIONS: { label: string; value: number }[] = [
  { label: "не помню", value: 0 },
  { label: "< 5 ч", value: 3 },
  { label: "5–20 ч", value: 12 },
  { label: "20–50 ч", value: 35 },
  { label: "50–100 ч", value: 75 },
  { label: "100+ ч", value: 130 },
];

const STATUS_OPTIONS: { value: PlayStatus; label: string }[] = [
  { value: "completed", label: "Пройдена" },
  { value: "playing", label: "Играю" },
  { value: "dropped", label: "Брошена" },
  { value: "planned", label: "Хочу поиграть" },
];

const REACTION_ICONS: Record<SurveyReaction, typeof Heart> = {
  favorite: Heart,
  liked: ThumbsUp,
  meh: Meh,
  dropped: ThumbsDown,
};

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background hover:bg-accent hover:text-accent-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function ExportSurveyDialog({
  open,
  onOpenChange,
  onAddToDiary,
  knownEntries,
}: ExportSurveyDialogProps) {
  const [phase, setPhase] = useState<Phase>("intro");
  // Компонент монтируется заново при каждом открытии (key у родителя),
  // поэтому сохранённый опрос подхватывается ленивой инициализацией.
  const [state, setState] = useState<SurveyState>(
    () => loadSurveyState() ?? emptySurveyState()
  );
  const hasSaved = state.answers.length > 0 || state.skipped.length > 0;
  const [catalog, setCatalog] = useState<SelectionGame[]>(() =>
    selectionFromCatalog(staticCatalog())
  );
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [current, setCurrent] = useState<SelectionGame | null>(null);
  const [reaction, setReaction] = useState<SurveyReaction | null>(null);
  const [score, setScore] = useState(8);
  const [status, setStatus] = useState<PlayStatus>("completed");
  const [hours, setHours] = useState(0);
  const [comment, setComment] = useState("");
  const [jsonPreview, setJsonPreview] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPhase("intro");
      setCurrent(null);
      setReaction(null);
    }
    onOpenChange(next);
  };

  const startSurvey = useCallback(
    async (
      source: SurveySource,
      restored: SurveyState | null,
      platform: GamePlatform
    ) => {
      setLoadingCatalog(true);
      let games: SelectionGame[];
      let loadedSource: SurveySource = source;
      if (source === "switch") {
        games = selectionFromSwitch(switchCatalog());
      } else {
        const loaded = await loadCatalog(source);
        games = selectionFromCatalog(loaded.games);
        loadedSource = loaded.source;
        if (loaded.degraded) {
          toast.warning(
            "Динамический каталог недоступен (нужен серверный режим) — использую встроенный"
          );
        }
      }
      // Игры, которые уже есть в дневнике/бэклоге, в подборе не показываем:
      // остаются только новые, ещё не виденные игры.
      games = excludeKnownSelectionGames(games, knownEntries);
      setLoadingCatalog(false);
      setCatalog(games);
      const base = restored ?? emptySurveyState(platform, source);
      const nextState: SurveyState = { ...base, source: loadedSource };
      setState(nextState);
      const nextGame = pickNextGame(games, nextState);
      if (!nextGame) {
        setPhase("done");
        return;
      }
      setCurrent(nextGame);
      setReaction(null);
      setComment("");
      setPhase("card");
    },
    [knownEntries]
  );

  const answer = useCallback(
    (game: SelectionGame, reactionValue: SurveyReaction) => {
      const next: SurveyState = {
        ...state,
        answers: [
          {
            key: game.key,
            appid: game.steamAppId,
            switchId: game.switchId,
            title: game.title,
            cover: game.cover,
            genres: game.genres,
            reaction: reactionValue,
            status,
            hours,
            score,
            comment,
            answeredAt: new Date().toISOString(),
          },
          ...state.answers,
        ],
      };
      setState(next);
      saveSurveyState(next);
      const nextGame = pickNextGame(catalog, next);
      setReaction(null);
      setComment("");
      if (!nextGame) {
        setPhase("done");
        return;
      }
      setCurrent(nextGame);
    },
    [catalog, state, status, score, hours, comment]
  );

  const skip = useCallback(
    (game: SelectionGame) => {
      const next: SurveyState = {
        ...state,
        skipped: [game.key, ...state.skipped],
      };
      setState(next);
      saveSurveyState(next);
      const nextGame = pickNextGame(catalog, next);
      setReaction(null);
      setComment("");
      if (!nextGame) {
        setPhase("done");
        return;
      }
      setCurrent(nextGame);
    },
    [catalog, state]
  );

  const finish = useCallback(() => {
    const surveyEntries = buildSurveyEntries(state);
    setJsonPreview(
      surveyEntries.length > 0 ? JSON.stringify(surveyEntries, null, 2) : ""
    );
    setPhase("done");
  }, [state]);

  const taste = useMemo(() => computeTasteProfile(state), [state]);
  const entries = useMemo(() => buildSurveyEntries(state), [state]);
  const canContinue = useMemo(() => pickNextGame(catalog, state) !== null, [catalog, state]);

  const handleDownload = () => {
    if (entries.length === 0) return;
    downloadJsonFile(exportFileName(), JSON.stringify(entries, null, 2));
    toast.success(`Файл ${exportFileName()} скачан`);
  };

  const handleCopy = async () => {
    if (entries.length === 0) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(entries, null, 2));
      toast.success("JSON скопирован в буфер обмена");
    } catch {
      toast.error("Не удалось скопировать — буфер обмена недоступен");
    }
  };

  const handleAddToDiary = () => {
    if (entries.length === 0) return;
    onAddToDiary(entries);
  };

  const restart = () => {
    resetSurveyState();
    setState(emptySurveyState(state.platform, state.source));
    setPhase("intro");
    setCurrent(null);
    setReaction(null);
    setComment("");
  };

  const totalCatalog = catalog.length;
  const progressPercent =
    totalCatalog > 0
      ? Math.round(((state.answers.length + state.skipped.length) / totalCatalog) * 100)
      : 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        {phase === "intro" && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles aria-hidden /> Быстрый подбор игр
              </DialogTitle>
              <DialogDescription>
                Показываем популярные игры по одной — вы быстро реагируете, а мы
                формируем ваш вкус и собираем JSON со списком игр. Игры, которые
                уже есть в дневнике или бэклоге, в подбор не попадают. Можно
                прерваться в любой момент: прогресс сохраняется.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5">
              <div className="space-y-2">
                <Label>Основная платформа</Label>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => (
                    <Chip
                      key={p.value}
                      active={state.platform === p.value}
                      onClick={() =>
                        setState((s) => ({
                          ...s,
                          platform: p.value,
                          ...(p.value === "nintendo"
                            ? { source: "switch" as const }
                            : s.source === "switch"
                              ? { source: "static" as const }
                              : {}),
                        }))
                      }
                    >
                      {p.label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Каталог</Label>
                <RadioGroup
                  value={state.source}
                  onValueChange={(value) =>
                    setState((s) => ({
                      ...s,
                      source: value as SurveySource,
                      ...(value === "switch"
                        ? { platform: "nintendo" as const }
                        : {}),
                    }))
                  }
                  className="gap-3"
                >
                  <div className="flex items-start gap-2">
                    <RadioGroupItem value="static" id="catalog-static" className="mt-1" />
                    <div>
                      <Label htmlFor="catalog-static">
                        Статический — встроен в приложение ({staticCatalog().length} игр)
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Курируемый список популярных игр, работает всегда и офлайн.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <RadioGroupItem value="dynamic" id="catalog-dynamic" className="mt-1" />
                    <div>
                      <Label htmlFor="catalog-dynamic">
                        Динамический — из Steam в реальном времени
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Свежий список из магазина Steam. Доступен в серверном режиме;
                        на GitHub Pages будет откат на статический каталог.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <RadioGroupItem value="switch" id="catalog-switch" className="mt-1" />
                    <div>
                      <Label htmlFor="catalog-switch">
                        Библиотека Nintendo Switch ({switchCatalog().length} игр)
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Эксклюзивы и популярные игры Switch с обложками,
                        скриншотами и трейлерами Nintendo.
                      </p>
                    </div>
                  </div>
                </RadioGroup>
              </div>
            </div>

            <DialogFooter className="flex-col gap-2 sm:flex-row">
              {hasSaved && (
                <Button
                  variant="outline"
                  onClick={() =>
                    startSurvey(state.source, state, state.platform)
                  }
                  disabled={loadingCatalog}
                >
                  Продолжить ({state.answers.length} ответов)
                </Button>
              )}
              <Button
                onClick={() =>
                  startSurvey(state.source, null, state.platform)
                }
                disabled={loadingCatalog}
              >
                {loadingCatalog ? "Загружаю каталог…" : "Начать опрос"}
              </Button>
            </DialogFooter>
          </>
        )}

        {phase === "card" && current && (
          <>
            <DialogHeader>
              <DialogTitle>Как вам игра?</DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  Ответлено: {state.answers.length} · Пропущено: {state.skipped.length}
                </span>
                <span>
                  Каталог:{" "}
                  {state.source === "dynamic"
                    ? "динамический (Steam)"
                    : state.source === "switch"
                      ? `библиотека Switch (${totalCatalog})`
                      : `статический (${totalCatalog})`}
                </span>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={finish}>
                  Завершить и получить JSON
                </Button>
              </DialogDescription>
            </DialogHeader>

            <Progress value={progressPercent} className="h-1.5" />

            <div className="flex flex-col gap-4 sm:flex-row">
              {(current.cover || current.steamAppId) && (
                <GameCover
                  appId={current.steamAppId}
                  src={current.cover}
                  title={current.title}
                  quality="capsule"
                  className="h-[86px] w-[184px] shrink-0 overflow-hidden rounded-md border"
                />
              )}
              <div className="min-w-0 space-y-1">
                <h3 className="text-lg font-semibold leading-tight">{current.title}</h3>
                {current.genres.length > 0 && (
                  <p className="flex flex-wrap gap-1">
                    {current.genres.map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full border bg-secondary px-2 py-0.5 text-xs font-medium"
                      >
                        {genre}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {REACTIONS.map((r) => {
                const Icon = REACTION_ICONS[r.value];
                return (
                  <Chip
                    key={r.value}
                    active={reaction === r.value}
                    onClick={() => {
                      const preset = reactionPreset(r.value);
                      setReaction(r.value);
                      setScore(preset.score);
                      setStatus(preset.status);
                    }}
                  >
                    <Icon className="mr-1.5 inline h-4 w-4" aria-hidden />
                    {r.label}
                  </Chip>
                );
              })}
              <button
                type="button"
                onClick={() => skip(current)}
                className="ml-auto inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                <SkipForward className="h-4 w-4" aria-hidden /> Не играл
              </button>
            </div>

            {reaction && (
              <div className="space-y-4 rounded-xl border p-4">
                <div className="space-y-2">
                  <Label>Статус</Label>
                  <div className="flex flex-wrap gap-2">
                    {STATUS_OPTIONS.map((s) => (
                      <Chip
                        key={s.value}
                        active={status === s.value}
                        onClick={() => setStatus(s.value)}
                      >
                        {s.label}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Часов в игре</Label>
                  <div className="flex flex-wrap gap-2">
                    {HOURS_OPTIONS.map((h) => (
                      <Chip
                        key={h.value}
                        active={hours === h.value}
                        onClick={() => setHours(h.value)}
                      >
                        {h.label}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Оценка — {score}/10</Label>
                  <div className="flex flex-wrap gap-2">
                    {[3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
                      <Chip
                        key={value}
                        active={score === value}
                        onClick={() => setScore(value)}
                      >
                        {value}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="survey-comment">Комментарий (необязательно)</Label>
                  <Textarea
                    id="survey-comment"
                    value={comment}
                    placeholder="Пара слов об игре — попадёт в «Впечатления» записи"
                    rows={2}
                    maxLength={2000}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>
                <Button className="w-full" onClick={() => answer(current, reaction)}>
                  <Check aria-hidden /> В список
                  {hours > 0 && ` · ${formatHours(hours)}`}
                </Button>
              </div>
            )}

            <DialogFooter>
              <Button variant="ghost" size="sm" onClick={finish}>
                Прерваться и собрать JSON
              </Button>
            </DialogFooter>
          </>
        )}

        {phase === "done" && (
          <>
            <DialogHeader>
              <DialogTitle>Готово — вкус сформирован</DialogTitle>
              <DialogDescription>
                Собрано записей: {entries.length}. Этот JSON совместим с модулем
                импорта игрового дневника.
              </DialogDescription>
            </DialogHeader>

            {entries.length === 0 ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                Пока ни одной игры. Пройдите опрос — и список появится.
              </p>
            ) : (
              <div className="space-y-4">
                {taste.topGenres.length > 0 && (
                  <Alert>
                    <Sparkles aria-hidden />
                    <AlertTitle>
                      Похоже, вам нравится:{" "}
                      {taste.topGenres.map((g) => g.genre).join(", ")}
                    </AlertTitle>
                    <AlertDescription>
                      Средняя оценка: {taste.avgScore}/10 · Любимых:{" "}
                      {taste.favoriteCount} · Брошено: {taste.droppedCount} ·
                      Пролистано: {taste.skippedCount}
                    </AlertDescription>
                  </Alert>
                )}

                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl border p-3 text-sm">
                  {[...state.answers].reverse().map((a) => (
                    <li key={a.key} className="space-y-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate">{a.title}</span>
                        <span className="shrink-0 text-muted-foreground">
                          {a.score}/10 · {formatHours(a.hours)}
                        </span>
                      </div>
                      {a.comment && (
                        <p className="truncate text-xs italic text-muted-foreground">
                          {a.comment}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="space-y-2">
                  <Label htmlFor="survey-json">JSON</Label>
                  <Textarea
                    id="survey-json"
                    readOnly
                    value={jsonPreview}
                    rows={6}
                    className="max-h-48 overflow-y-auto font-mono text-xs"
                  />
                </div>
              </div>
            )}

            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={restart}>
                <RotateCcw aria-hidden /> Сначала
              </Button>
              {entries.length > 0 && (
                <>
                  <Button variant="outline" onClick={handleCopy}>
                    <Copy aria-hidden /> Скопировать
                  </Button>
                  <Button variant="outline" onClick={handleDownload}>
                    <Download aria-hidden /> Скачать .json
                  </Button>
                  <Button onClick={handleAddToDiary}>
                    <ListPlus aria-hidden /> Добавить в дневник
                  </Button>
                </>
              )}
              {canContinue && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const nextGame = pickNextGame(catalog, state);
                    if (!nextGame) return;
                    setCurrent(nextGame);
                    setReaction(null);
                    setPhase("card");
                  }}
                >
                  <ArrowRight aria-hidden /> Продолжить опрос
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
