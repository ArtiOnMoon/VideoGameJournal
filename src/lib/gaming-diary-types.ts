export type PlayStatus = "completed" | "playing" | "dropped" | "planned";

export type GamePlatform =
  | "pc"
  | "playstation"
  | "xbox"
  | "nintendo"
  | "mobile"
  | "other";

export interface GameScores {
  gameplay: number;
  story: number;
  graphics: number;
  sound: number;
  atmosphere: number;
  replay: number;
}

export interface GameEntry {
  id: string;
  title: string;
  status: PlayStatus;
  platform: GamePlatform;
  hours: number;
  date: string;
  scores: GameScores;
  review: string;
  pros: string[];
  cons: string[];
  tags: string[];
  favorite: boolean;
  cover: string | null;
  description: string | null;
}

export interface PlatformBar {
  platform: GamePlatform;
  count: number;
  percent: number;
}

export interface StatusCount {
  status: PlayStatus;
  label: string;
  count: number;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface GameStats {
  total: number;
  avg: number;
  best: GameEntry | null;
  hoursTotal: number;
  favorites: number;
  platformBars: PlatformBar[];
  statusCounts: StatusCount[];
  topTags: TagCount[];
}

export type EntrySort =
  | "newest"
  | "oldest"
  | "rating-desc"
  | "rating-asc"
  | "title";

export type StatusFilter = PlayStatus | "all";
