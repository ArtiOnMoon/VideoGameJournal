export type SteamCoverQuality = "hero" | "capsule" | "header" | "tiny";

const STEAM_CDN = "https://cdn.cloudflare.steamstatic.com/steam/apps";

function assetUrl(appId: number, file: string): string {
  return `${STEAM_CDN}/${appId}/${file}`;
}

/** Ссылка на страницу игры в магазине Steam. */
export function steamStoreUrl(appId: number): string {
  return `https://store.steampowered.com/app/${appId}/`;
}

/** Запасная ссылка на поиск в Steam для записей без appid. */
export function steamSearchUrl(title: string): string {
  return `https://store.steampowered.com/search/?term=${encodeURIComponent(title.trim())}`;
}

/**
 * Обложка высокого разрешения.
 * library_hero.jpg — баннер 3840×1240, capsule_616x353 — 616×353,
 * header — 460×215 (старый заголовок, заметно мылится на широких карточках).
 */
export function steamCoverUrl(
  appId: number,
  quality: SteamCoverQuality = "hero"
): string {
  switch (quality) {
    case "hero":
      return assetUrl(appId, "library_hero.jpg");
    case "capsule":
      return assetUrl(appId, "capsule_616x353.jpg");
    case "tiny":
      return assetUrl(appId, "capsule_231x87.jpg");
    case "header":
    default:
      return assetUrl(appId, "header.jpg");
  }
}

/** Упорядоченный список кандидатов: если высокое разрешение недоступно — откатываемся ниже. */
export function steamCoverCandidates(
  appId: number,
  quality: SteamCoverQuality = "hero"
): string[] {
  const order: Record<SteamCoverQuality, SteamCoverQuality[]> = {
    hero: ["hero", "capsule", "header"],
    capsule: ["capsule", "header", "hero"],
    header: ["header", "capsule", "hero"],
    tiny: ["tiny", "header", "capsule"],
  };
  const seen = new Set<string>();
  const result: string[] = [];
  for (const q of order[quality]) {
    const url = steamCoverUrl(appId, q);
    if (!seen.has(url)) {
      seen.add(url);
      result.push(url);
    }
  }
  return result;
}

/** Достаёт appid из ссылки на обложку Steam или страницу магазина. */
export function extractSteamAppIdFromUrl(
  url: string | null | undefined
): number | null {
  if (!url) return null;
  const patterns = [/\/apps\/(\d+)(?:\/|$)/i, /\/app\/(\d+)(?:\/|$)/i];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (!match) continue;
    const id = Number(match[1]);
    if (Number.isInteger(id) && id > 0) return id;
  }
  return null;
}

export function isSteamCoverUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /steamstatic\.com\/.*\/apps\/\d+\//i.test(url);
}
