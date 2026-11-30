import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { createPropertyFor, listProperties } from "@/lib/data/portfolio";
import { badRequest, parsePropertyBody, readJson, unauthorized } from "../_shared";

export const runtime = "nodejs";

// GET  /api/mobile/properties → { properties }
// POST /api/mobile/properties { name, address, inputs } → { property }
// The app is free for now, so there is no property limit here.
export async function GET(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  return NextResponse.json({ properties: await listProperties(user.uid) });
}

export async function POST(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const input = parsePropertyBody(await readJson(request));
  if (!input) return badRequest("invalid_property");
  return NextResponse.json({ property: await createPropertyFor(user.uid, input) });
}
