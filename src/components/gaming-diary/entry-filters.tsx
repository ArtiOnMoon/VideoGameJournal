"use client";

import { Filter, Monitor, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PLATFORMS,
  SORTS,
  STATUSES,
  averageScore,
} from "@/lib/gaming-diary";
import {
  matchesPcHardware,
  type HardwareFilter,
  type PcProfile,
} from "@/lib/pc-hardware";
import type {
  EntrySort,
  GameEntry,
  GamePlatform,
  StatusFilter,
} from "@/lib/gaming-diary-types";

export interface FilterState {
  query: string;
  status: StatusFilter;
  platform: GamePlatform | "all";
  tag: string | null;
  sort: EntrySort;
  favoritesOnly: boolean;
  hardware: HardwareFilter;
}

export const DEFAULT_FILTERS: FilterState = {
  query: "",
  status: "all",
  platform: "all",
  tag: null,
  sort: "newest",
  favoritesOnly: false,
  hardware: "all",
};

export function applyEntryFilters(
  entries: GameEntry[],
  filters: FilterState,
  pcProfile?: PcProfile
): GameEntry[] {
  const query = filters.query.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (filters.favoritesOnly && !e.favorite) return false;
    if (filters.status !== "all" && e.status !== filters.status) return false;
    if (filters.platform !== "all" && e.platform !== filters.platform) return false;
    if (filters.tag && !e.tags.includes(filters.tag)) return false;
    if (filters.hardware !== "all") {
      if (!pcProfile) return false;
      if (!matchesPcHardware(e, pcProfile, filters.hardware)) return false;
    }
    if (query) {
      const haystack = `${e.title} ${e.review} ${e.description ?? ""} ${e.languages.join(" ")} ${e.tags.join(" ")}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  const sorted = [...filtered];
  switch (filters.sort) {
    case "oldest":
      sorted.reverse();
      break;
    case "rating-desc":
      sorted.sort((a, b) => averageScore(b) - averageScore(a));
      break;
    case "rating-asc":
      sorted.sort((a, b) => averageScore(a) - averageScore(b));
      break;
    case "title":
      sorted.sort((a, b) => a.title.localeCompare(b.title, "ru"));
      break;
    default:
      break;
  }
  return sorted;
}

export function EntryFilters({
  filters,
  onChange,
  availableTags,
  resultCount,
  totalCount,
  pcProfile,
  onPcProfileChange,
  hideStatus = false,
}: {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  availableTags: string[];
  resultCount: number;
  totalCount: number;
  pcProfile: PcProfile;
  onPcProfileChange: (profile: PcProfile) => void;
  hideStatus?: boolean;
}) {
  const patch = (p: Partial<FilterState>) => onChange({ ...filters, ...p });
  const isFiltered =
    filters.query.trim() !== "" ||
    filters.status !== "all" ||
    filters.platform !== "all" ||
    filters.tag !== null ||
    filters.favoritesOnly ||
    filters.hardware !== "all";

  const updateProfile = (p: Partial<PcProfile>) =>
    onPcProfileChange({ ...pcProfile, ...p });

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div
        className={
          hideStatus
            ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        }
      >
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="filter-search">Поиск</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="filter-search"
              value={filters.query}
              placeholder="Название, текст, тег, язык…"
              className="pl-9"
              onChange={(e) => patch({ query: e.target.value })}
            />
          </div>
        </div>
        {!hideStatus && (
          <div className="space-y-1.5">
            <Label>Статус</Label>
            <Select
              value={filters.status}
              onValueChange={(v) => patch({ status: v as StatusFilter })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все статусы</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label>Платформа</Label>
          <Select
            value={filters.platform}
            onValueChange={(v) => patch({ platform: v as GamePlatform | "all" })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Все платформы</SelectItem>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {availableTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          {availableTags.map((tag) => {
            const active = filters.tag === tag;
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => patch({ tag: active ? null : tag })}
                className={
                  active
                    ? "rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                    : "rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent"
                }
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-3 rounded-lg border border-dashed p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <Label className="flex items-center gap-1.5 text-sm">
              <Monitor className="h-4 w-4" aria-hidden /> Фильтр по железу ПК
            </Label>
            <p className="text-xs text-muted-foreground">
              Показывает игры, которые потянет ваш компьютер (по требованиям Steam)
            </p>
          </div>
          <Select
            value={filters.hardware}
            onValueChange={(v) => patch({ hardware: v as HardwareFilter })}
          >
            <SelectTrigger className="h-9 w-[250px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Не фильтровать по железу</SelectItem>
              <SelectItem value="minimum">Проходит по минимальным</SelectItem>
              <SelectItem value="recommended">Проходит по рекомендуемым</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {filters.hardware !== "all" && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="pc-gpu" className="text-xs">
                Видеокарта
              </Label>
              <Input
                id="pc-gpu"
                value={pcProfile.gpu}
                placeholder="Например, RTX 3060"
                maxLength={80}
                onChange={(e) => updateProfile({ gpu: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pc-ram" className="text-xs">
                ОЗУ, ГБ
              </Label>
              <Input
                id="pc-ram"
                type="number"
                min={1}
                max={2048}
                value={pcProfile.ramGb}
                onChange={(e) =>
                  updateProfile({ ramGb: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pc-vram" className="text-xs">
                Видеопамять, ГБ
              </Label>
              <Input
                id="pc-vram"
                type="number"
                min={1}
                max={512}
                value={pcProfile.vramGb}
                onChange={(e) =>
                  updateProfile({ vramGb: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pc-storage" className="text-xs">
                Свободно на диске, ГБ
              </Label>
              <Input
                id="pc-storage"
                type="number"
                min={1}
                max={100000}
                value={pcProfile.storageGb}
                onChange={(e) =>
                  updateProfile({
                    storageGb: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Показано {resultCount} из {totalCount}
        </p>
        <div className="flex items-center gap-2">
          <Select
            value={filters.sort}
            onValueChange={(v) => patch({ sort: v as EntrySort })}
          >
            <SelectTrigger className="h-9 w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isFiltered && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}
            >
              <X aria-hidden /> Сбросить
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
