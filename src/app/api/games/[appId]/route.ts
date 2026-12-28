import { NextResponse, type NextRequest } from "next/server";

import { fetchSteamGameDetails } from "@/lib/steam";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const id = Number(appId);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "invalid_app_id" }, { status: 400 });
  }
  const details = await fetchSteamGameDetails(id);
  if (!details) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json(details, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
