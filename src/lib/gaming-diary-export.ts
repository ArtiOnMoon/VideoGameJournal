"use client";

import type { GameEntry } from "./gaming-diary-types";

/** Сборка JSON для экспорта: массив записей, совместимый с модулем импорта. */
export function buildExportJson(entries: GameEntry[]): string {
  return JSON.stringify(entries, null, 2);
}

export function exportFileName(prefix = "game-journal"): string {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.json`;
}

/** Скачивает JSON как файл (только в браузере). */
export function downloadJsonFile(filename: string, json: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
