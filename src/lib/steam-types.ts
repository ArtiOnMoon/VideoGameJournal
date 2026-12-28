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
}
