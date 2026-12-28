import type { GameEntry } from "./gaming-diary-types";

export type HardwareFilter = "all" | "minimum" | "recommended";

export interface PcProfile {
  ramGb: number;
  vramGb: number;
  storageGb: number;
  gpu: string;
}

export const DEFAULT_PC_PROFILE: PcProfile = {
  ramGb: 16,
  vramGb: 8,
  storageGb: 120,
  gpu: "RTX 3060",
};

const PROFILE_STORAGE_KEY = "gaming-diary:pc-profile:v1";

function clampNumber(value: unknown, fallback: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.round(n * 10) / 10);
}

export function normalizePcProfile(raw: unknown): PcProfile {
  if (typeof raw !== "object" || raw === null) return { ...DEFAULT_PC_PROFILE };
  const rec = raw as Record<string, unknown>;
  return {
    ramGb: clampNumber(rec.ramGb, DEFAULT_PC_PROFILE.ramGb, 2048),
    vramGb: clampNumber(rec.vramGb, DEFAULT_PC_PROFILE.vramGb, 512),
    storageGb: clampNumber(rec.storageGb, DEFAULT_PC_PROFILE.storageGb, 100000),
    gpu:
      typeof rec.gpu === "string"
        ? rec.gpu.trim().slice(0, 80)
        : DEFAULT_PC_PROFILE.gpu,
  };
}

export function loadPcProfile(): PcProfile {
  if (typeof window === "undefined") return { ...DEFAULT_PC_PROFILE };
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PC_PROFILE };
    return normalizePcProfile(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PC_PROFILE };
  }
}

export function savePcProfile(profile: PcProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // storage blocked/full — фильтр продолжает работать в памяти
  }
}

/**
 * Грубая шкала производительности видеокарт (1–10).
 * Нужна только для сравнения «моя GPU не слабее требуемой»; неизвестные
 * модели игнорируются, чтобы не отсеивать игры ошибочно.
 */
const GPU_TIERS: { pattern: RegExp; tier: number }[] = [
  { pattern: /rtx\s*(?:50)?90|rtx\s*4090|rx\s*7900\s*xtx/i, tier: 10 },
  {
    pattern:
      /rtx\s*(?:50)?80|rtx\s*4080|rtx\s*3080|rx\s*7900\s*xt|rx\s*6900\s*xt|rx\s*6800\s*xt/i,
    tier: 9,
  },
  {
    pattern:
      /rtx\s*4070|rtx\s*3070|rx\s*7800\s*xt|rx\s*6800|rx\s*7700\s*xt|rx\s*6750\s*xt/i,
    tier: 8,
  },
  {
    pattern:
      /rtx\s*4060\s*ti|rtx\s*3060\s*ti|rtx\s*2080|rx\s*6700|rx\s*7600\s*xt|arc\s*a770/i,
    tier: 7,
  },
  {
    pattern:
      /rtx\s*4060|rtx\s*3060|rtx\s*2070|rtx\s*2060\s*super|rx\s*6600\s*xt|rx\s*5700\s*xt|arc\s*a750/i,
    tier: 6,
  },
  {
    pattern:
      /rtx\s*3050|rtx\s*2060|gtx\s*1080|gtx\s*1660\s*ti|rx\s*6600|rx\s*5600\s*xt|arc\s*a580/i,
    tier: 5,
  },
  {
    pattern:
      /gtx\s*1660|gtx\s*1070|gtx\s*1060\s*6|rx\s*5500\s*xt|rx\s*580|rx\s*6500\s*xt/i,
    tier: 4,
  },
  {
    pattern:
      /gtx\s*1060|gtx\s*1650|gtx\s*1050\s*ti|rx\s*570|rx\s*5600|arc\s*a380/i,
    tier: 3,
  },
  {
    pattern: /gtx\s*1050|gtx\s*750\s*ti|gt\s*1030|rx\s*560|rx\s*550/i,
    tier: 2,
  },
  {
    pattern: /uhd|hd\s*graphics|vega\s*8|intel\s*iris/i,
    tier: 1,
  },
];

function detectedGpuTiers(textValue: string): number[] {
  const tiers: number[] = [];
  for (const segment of textValue.split(/[\/,;]|\s+или\s+|\s+or\s+/i)) {
    const segmentTiers = GPU_TIERS.filter(({ pattern }) =>
      pattern.test(segment)
    ).map(({ tier }) => tier);
    if (segmentTiers.length > 0) tiers.push(Math.max(...segmentTiers));
  }
  return tiers;
}

/** Для профиля пользователя берём максимум из распознанных GPU. */
function userGpuTier(gpu: string): number | null {
  const tiers = detectedGpuTiers(gpu);
  return tiers.length > 0 ? Math.max(...tiers) : null;
}

/** В требованиях Steam перечислены альтернативы — достаточно самой слабой из них. */
function requiredGpuTier(gpu: string): number | null {
  const tiers = detectedGpuTiers(gpu);
  return tiers.length > 0 ? Math.min(...tiers) : null;
}

export function matchesRequirementSpec(
  spec: NonNullable<GameEntry["pcRequirements"]>["minimum"],
  profile: PcProfile
): boolean {
  if (!spec) return false;

  if (spec.ramGb !== null && profile.ramGb < spec.ramGb) return false;
  if (spec.vramGb !== null && profile.vramGb < spec.vramGb) return false;
  if (spec.storageGb !== null && profile.storageGb < spec.storageGb) {
    return false;
  }
  if (spec.gpu) {
    const required = requiredGpuTier(spec.gpu);
    const mine = userGpuTier(profile.gpu);
    if (required !== null && mine !== null && mine < required) return false;
  }
  // Если в требованиях только текст без распознанных чисел/моделей,
  // не отсеиваем игру вслепую — показываем её пользователю.
  return true;
}

export function matchesPcHardware(
  entry: GameEntry,
  profile: PcProfile,
  level: Exclude<HardwareFilter, "all">
): boolean {
  const requirements = entry.pcRequirements;
  if (!requirements) return false;
  const spec =
    level === "recommended"
      ? requirements.recommended ?? requirements.minimum
      : requirements.minimum ?? requirements.recommended;
  if (!spec) return false;
  return matchesRequirementSpec(spec, profile);
}

export function formatRequirementSpec(
  spec: NonNullable<GameEntry["pcRequirements"]>["minimum"]
): string[] {
  if (!spec) return [];
  const lines: string[] = [];
  if (spec.os) lines.push(`ОС: ${spec.os}`);
  if (spec.cpu) lines.push(`Процессор: ${spec.cpu}`);
  if (spec.gpu) lines.push(`Видеокарта: ${spec.gpu}`);
  if (spec.ramGb !== null) lines.push(`ОЗУ: ${spec.ramGb} ГБ`);
  if (spec.vramGb !== null) lines.push(`Видеопамять: ${spec.vramGb} ГБ`);
  if (spec.storageGb !== null) lines.push(`Диск: ${spec.storageGb} ГБ`);
  if (spec.notes) lines.push(spec.notes);
  return lines;
}
