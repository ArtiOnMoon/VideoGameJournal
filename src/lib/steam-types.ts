import type { GameVideo, PcRequirements } from "./gaming-diary-types";

export interface GameSuggestion {
  appId: number;
  name: string;
  image: string;
}

export interface SteamGameDetails {
  appId: number;
  name: string;
  cover: string | null;
  description: string | null;
  steamUrl: string;
  genres: string[];
  languages: string[];
  pcRequirements: PcRequirements | null;
  screenshots: string[];
  videos: GameVideo[];
}
