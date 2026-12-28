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

/** Разобранные системные требования одной ступени (минимальные / рекомендуемые). */
export interface PcRequirementSpec {
  os: string | null;
  cpu: string | null;
  gpu: string | null;
  ramGb: number | null;
  vramGb: number | null;
  storageGb: number | null;
  notes: string | null;
}

export interface PcRequirements {
  minimum: PcRequirementSpec | null;
  recommended: PcRequirementSpec | null;
}

/** Видеоролик игры (трейлер из Steam или Nintendo). */
export interface GameVideo {
  url: string;
  poster: string | null;
  name: string | null;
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
  /** Steam appid игры — источник обложки, ссылки, языков и требований. */
  steamAppId: number | null;
  /** Поддерживаемые языки из Steam. */
  languages: string[];
  /** Системные требования ПК из Steam. */
  pcRequirements: PcRequirements | null;
  /** Скриншоты игры из Steam или Nintendo. */
  screenshots: string[];
  /** Трейлеры и видеоролики из Steam или Nintendo. */
  videos: GameVideo[];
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
