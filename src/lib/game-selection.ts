"use client";

import type { CatalogGame } from "./game-catalog";
import type { GameEntry, GamePlatform, PlayStatus } from "./gaming-diary-types";
import { catalogGameToEntry } from "./recommendations";
import {
  switchCatalog,
  switchGameToEntry,
  type SwitchGame,
} from "./switch-library";

/**
 * Единая игра для подбора: либо Steam-каталог, либо библиотека Nintendo Switch.
 * ключ (`key`) стабилен и используется в прогрессе опроса и рекомендациях.
 */
export interface SelectionGame {
  key: string;
  title: string;
  cover: string | null;
  genres: string[];
  platform: GamePlatform;
  /** Steam appid, если он известен (в т.ч. у мультиплатформенных игр Switch). */
  steamAppId: number | null;
  /** id игры в курируемой библиотеке Switch. */
  switchId: string | null;
  /** Ссылка на магазин (Steam или Nintendo). */
  storeUrl: string | null;
}

export function steamSelectionKey(appid: number): string {
  return `steam:${appid}`;
}

export function switchSelectionKey(id: string): string {
  return `switch:${id}`;
}

export function selectionFromCatalog(games: CatalogGame[]): SelectionGame[] {
  return games.map((game) => ({
    key: steamSelectionKey(game.appid),
    title: game.title,
    cover: game.cover,
    genres: game.genres,
    platform: "pc",
    steamAppId: game.appid,
    switchId: null,
    storeUrl: `https://store.steampowered.com/app/${game.appid}/`,
  }));
}

export function switchGameToSelection(game: SwitchGame): SelectionGame {
  return {
    key: switchSelectionKey(game.id),
    title: game.title,
    cover: game.cover ?? null,
    genres: game.genres,
    platform: "nintendo",
    steamAppId: game.steamAppId ?? null,
    switchId: game.id,
    storeUrl: game.slug
      ? `https://www.nintendo.com/us/store/products/${game.slug}/`
      : null,
  };
}

export function selectionFromSwitch(games: SwitchGame[]): SelectionGame[] {
  return games.map(switchGameToSelection);
}

export function allSelectionGames(catalog: CatalogGame[]): SelectionGame[] {
  return [
    ...selectionFromCatalog(catalog),
    ...selectionFromSwitch(switchCatalog()),
  ];
}

/** Выбранная игра (Steam-каталог или Switch) → запись дневника/бэклога. */
export function selectionToEntry(
  game: SelectionGame,
  status: PlayStatus = "planned"
): GameEntry {
  if (game.switchId) {
    const switchGame = switchCatalog().find(
      (item) => item.id === game.switchId
    );
    if (switchGame) {
      return switchGameToEntry(switchGame, status);
    }
  }
  if (game.steamAppId) {
    return catalogGameToEntry(
      {
        appid: game.steamAppId,
        title: game.title,
        cover: game.cover,
        genres: game.genres,
      },
      status
    );
  }
  throw new Error(`Не удалось создать запись для «${game.title}»`);
}
