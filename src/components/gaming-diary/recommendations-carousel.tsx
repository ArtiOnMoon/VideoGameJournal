"use client";

import { useMemo } from "react";
import { ExternalLink, ListPlus, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { GameCover } from "@/components/game-cover";
import { staticCatalog } from "@/lib/game-catalog";
import {
  allSelectionGames,
  type SelectionGame,
} from "@/lib/game-selection";
import { buildRecommendations } from "@/lib/recommendations";
import type { GameEntry } from "@/lib/gaming-diary-types";

export function RecommendationsCarousel({
  entries,
  onAddToBacklog,
}: {
  entries: GameEntry[];
  onAddToBacklog: (game: SelectionGame) => void;
}) {
  const recommendations = useMemo(
    () => buildRecommendations(entries, allSelectionGames(staticCatalog()), 12),
    [entries]
  );

  if (recommendations.length === 0) return null;

  return (
    <section aria-label="Рекомендации игр" className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="text-base font-semibold">Рекомендации для вас</h2>
        <span className="text-xs text-muted-foreground">
          по вашим оценкам и тегам
        </span>
      </div>
      <Carousel opts={{ align: "start", loop: false }} className="relative">
        <CarouselContent className="-ml-3 py-1">
          {recommendations.map(({ game, reason }) => (
            <CarouselItem
              key={game.key}
              className="basis-full pl-3 sm:basis-1/2 lg:basis-1/3"
            >
              <div className="flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
                <div className="relative aspect-[16/9] w-full bg-muted">
                  <GameCover
                    appId={game.steamAppId}
                    src={game.cover}
                    title={game.title}
                    quality="capsule"
                    className="h-full w-full"
                  />
                  {game.platform === "nintendo" && (
                    <span className="absolute left-2 top-2 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-semibold text-foreground shadow-sm">
                      Nintendo Switch
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
                    {game.title}
                  </h3>
                  <p className="line-clamp-1 text-xs text-muted-foreground">
                    {reason}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {game.genres.slice(0, 2).map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => onAddToBacklog(game)}
                    >
                      <ListPlus className="h-3.5 w-3.5" aria-hidden />
                      Хочу поиграть
                    </Button>
                    {game.storeUrl && (
                      <a
                        href={game.storeUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Открыть «${game.title}» в ${
                          game.platform === "nintendo" ? "Nintendo" : "Steam"
                        }`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {game.platform === "nintendo" ? "Nintendo" : "Steam"}
                        <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious className="-left-3 h-8 w-8 shadow-sm" />
        <CarouselNext className="-right-3 h-8 w-8 shadow-sm" />
      </Carousel>
    </section>
  );
}
