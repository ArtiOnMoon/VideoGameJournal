import { NextResponse, type NextRequest } from "next/server";

import { searchSteamGames } from "@/lib/steam";

export async function GET(request: NextRequest) {
  const term = (request.nextUrl.searchParams.get("term") ?? "").trim();
  if (term.length < 2) {
    return NextResponse.json({ results: [] });
  }
  const results = await searchSteamGames(term.slice(0, 80));
  return NextResponse.json(
    { results },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}
