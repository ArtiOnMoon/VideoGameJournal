export type GameStatus = "completed" | "playing" | "planned";

export interface GameEntry {
  id: string;
  title: string;
  platform: string;
  genre: string;
  status: GameStatus;
  rating: number;
  hoursPlayed: number;
  finishedAt: string | null;
  notes: string;
}

export const games: GameEntry[] = [
  {
    id: "the-witcher-3",
    title: "The Witcher 3: Wild Hunt",
    platform: "PC",
    genre: "RPG",
    status: "completed",
    rating: 10,
    hoursPlayed: 120,
    finishedAt: "2025-12-01",
    notes:
      "Одна из лучших RPG в жанре: живой мир, сильные побочные квесты и дополнения, которые не уступают основной игре.",
  },
];
