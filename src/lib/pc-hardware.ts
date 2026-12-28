import type { GameEntry } from "./gaming-diary-types";

export type HardwareFilter = "all" | "minimum" | "recommended";

export interface PcProfile {
  ramGb: number;
  vramGb: number;
  gpu: string;
  cpu: string;
}

export const DEFAULT_PC_PROFILE: PcProfile = {
  ramGb: 16,
  vramGb: 8,
  gpu: "RTX 3060",
  cpu: "Ryzen 5 3600",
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
    gpu:
      typeof rec.gpu === "string"
        ? rec.gpu.trim().slice(0, 80)
        : DEFAULT_PC_PROFILE.gpu,
    cpu:
      typeof rec.cpu === "string"
        ? rec.cpu.trim().slice(0, 80)
        : DEFAULT_PC_PROFILE.cpu,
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

/**
 * Грубая шкала производительности процессоров (1–10).
 * Как и для GPU, неизвестные модели игнорируются, чтобы не отсеивать игры
 * ошибочно; сравниваются только распознанные CPU.
 */
const CPU_TIERS: { pattern: RegExp; tier: number }[] = [
  {
    pattern:
      /(?:i9[\s-]?(?:13900|14900)|ultra\s*9|ryzen\s*9\s*(?:7900|7950|9900|9950)|ryzen\s*7\s*(?:9800x3d|7800x3d))/i,
    tier: 10,
  },
  {
    pattern:
      /(?:i7[\s-]?(?:12700|13700|14700)|i9[\s-]?(?:11900|12900|10900)|ultra\s*7|ryzen\s*9\s*(?:3900|3950|5900|5950)|ryzen\s*7\s*(?:5700x3d|5800x3d|7700|9700))/i,
    tier: 9,
  },
  {
    pattern:
      /(?:i5[\s-]?(?:12600|13600|14600)|i7[\s-]?(?:10700|11700)|ryzen\s*7\s*(?:3700|3800|5700|5800)|ryzen\s*5\s*(?:7600|9600))/i,
    tier: 8,
  },
  {
    pattern:
      /(?:i5[\s-]?(?:10400|11400|12400|13400|14400)|i7[\s-]?(?:7700|8700|9700)|ryzen\s*5\s*(?:3600|5500|5600)|ryzen\s*3\s*3300)/i,
    tier: 7,
  },
  {
    pattern:
      /(?:i3[\s-]?(?:12100|13100|14100)|i5[\s-]?(?:8400|8600|9400|9600)|i7[\s-]?(?:6700|7700)|ryzen\s*5\s*(?:1600|2600|4500)|ryzen\s*3\s*(?:3100|4100|4300|5300))/i,
    tier: 6,
  },
  {
    pattern:
      /(?:i5[\s-]?(?:6500|6600|7500)|i7[\s-]?(?:4770|4790)|ryzen\s*5\s*1500|ryzen\s*5\s*1400|ryzen\s*3\s*(?:2200g|3200g))/i,
    tier: 5,
  },
  {
    pattern:
      /(?:i3[\s-]?(?:8100|9100|10100|10300)|i5[\s-]?(?:4460|4570|4590)|fx[\s-]?(?:8350|8370)|ryzen\s*3\s*(?:1200|1300))/i,
    tier: 4,
  },
  {
    pattern:
      /(?:i3[\s-]?(?:4130|4150|4160|6100)|i5[\s-]?(?:2400|2500|3470|3570)|fx[\s-]?(?:6300|6350|8320)|pentium\s*g4560)/i,
    tier: 3,
  },
  {
    pattern:
      /(?:core\s*2\s*(?:quad|duo)|phenom\s*ii|athlon\s*(?:ii|x4)|pentium|celeron|dual\s*core)/i,
    tier: 2,
  },
];

function detectedTiers(
  textValue: string,
  table: { pattern: RegExp; tier: number }[]
): number[] {
  const tiers: number[] = [];
  for (const segment of textValue.split(/[\/,;()]|\s+или\s+|\s+or\s+/i)) {
    const segmentTiers = table
      .filter(({ pattern }) => pattern.test(segment))
      .map(({ tier }) => tier);
    if (segmentTiers.length > 0) tiers.push(Math.max(...segmentTiers));
  }
  return tiers;
}

/** Для профиля пользователя берём максимум из распознанных компонентов. */
function userTier(
  value: string,
  table: { pattern: RegExp; tier: number }[]
): number | null {
  const tiers = detectedTiers(value, table);
  return tiers.length > 0 ? Math.max(...tiers) : null;
}

/** В требованиях Steam перечислены альтернативы — достаточно самой слабой из них. */
function requiredTier(
  value: string,
  table: { pattern: RegExp; tier: number }[]
): number | null {
  const tiers = detectedTiers(value, table);
  return tiers.length > 0 ? Math.min(...tiers) : null;
}

export function matchesRequirementSpec(
  spec: NonNullable<GameEntry["pcRequirements"]>["minimum"],
  profile: PcProfile
): boolean {
  if (!spec) return false;

  if (spec.ramGb !== null && profile.ramGb < spec.ramGb) return false;
  if (spec.vramGb !== null && profile.vramGb < spec.vramGb) return false;
  // Место на диске больше не обязательное условие: его легко освободить,
  // и в Steam оно часто указано в разных форматах.
  if (spec.gpu) {
    const required = requiredTier(spec.gpu, GPU_TIERS);
    const mine = userTier(profile.gpu, GPU_TIERS);
    if (required !== null && mine !== null && mine < required) return false;
  }
  if (spec.cpu) {
    const required = requiredTier(spec.cpu, CPU_TIERS);
    const mine = userTier(profile.cpu, CPU_TIERS);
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
