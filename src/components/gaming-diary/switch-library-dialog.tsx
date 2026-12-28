"use client";

import { useMemo, useState } from "react";
import { ListPlus, Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GameCover } from "@/components/game-cover";
import { STATUSES } from "@/lib/gaming-diary";
import type { GameEntry, PlayStatus } from "@/lib/gaming-diary-types";
import {
  switchCatalog,
  switchLibraryGenres,
  type SwitchGame,
} from "@/lib/switch-library";
import { cn } from "@/lib/utils";

interface SwitchLibraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: GameEntry[];
  onAddGame: (game: SwitchGame, status: PlayStatus) => void;
}

export function SwitchLibraryDialog({
  open,
  onOpenChange,
  entries,
  onAddGame,
}: SwitchLibraryDialogProps) {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const games = useMemo(() => switchCatalog(), []);
  const genres = useMemo(() => switchLibraryGenres(), []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return games.filter((game) => {
      if (genre && !game.genres.includes(genre)) return false;
      if (term && !game.title.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [games, query, genre]);

  const findExisting = (game: SwitchGame): GameEntry | undefined =>
    entries.find(
      (entry) =>
        (game.steamAppId !== undefined &&
          entry.steamAppId === game.steamAppId) ||
        entry.title.trim().toLowerCase() === game.title.trim().toLowerCase()
    );

  const statusText = (status: PlayStatus) =>
    STATUSES.find((s) => s.value === status)?.label ?? status;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Библиотека игр Nintendo Switch</DialogTitle>
          <DialogDescription>
            Подборка популярных игр Switch: добавляйте их в дневник или в
            бэклог «Хочу поиграть».
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              placeholder="Поиск игры в библиотеке Switch…"
              className="pl-9"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={genre === null}
              onClick={() => setGenre(null)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                genre === null
                  ? "bg-primary text-primary-foreground"
                  : "border bg-secondary text-secondary-foreground hover:bg-accent"
              )}
            >
              Все жанры
            </button>
            {genres.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={genre === item}
                onClick={() => setGenre(genre === item ? null : item)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                  genre === item
                    ? "bg-primary text-primary-foreground"
                    : "border bg-secondary text-secondary-foreground hover:bg-accent"
                )}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            Ничего не нашлось — попробуйте изменить запрос или жанр.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((game) => {
              const existing = findExisting(game);
              return (
                <div
                  key={game.id}
                  className="flex gap-3 rounded-xl border bg-card p-3"
                >
                  <GameCover
                    appId={game.steamAppId ?? null}
                    src={game.cover}
                    title={game.title}
                    quality="capsule"
                    className="aspect-[16/10] w-28 shrink-0 rounded-lg border sm:w-32"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
                      {game.title}
                    </h3>
                    <div className="flex flex-wrap gap-1">
                      {game.genres.slice(0, 3).map((item) => (
                        <span
                          key={item}
                          className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                    {existing ? (
                      <p className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        В дневнике: {statusText(existing.status)}
                      </p>
                    ) : (
                      <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => onAddGame(game, "planned")}
                        >
                          <ListPlus className="h-3.5 w-3.5" aria-hidden />
                          В бэклог
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => onAddGame(game, "playing")}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                          В дневник
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
