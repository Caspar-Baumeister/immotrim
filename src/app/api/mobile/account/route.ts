import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { deleteAccountData } from "@/lib/data/account";
import { unauthorized } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

// DELETE /api/mobile/account → { ok }: the account with all its data.
export async function DELETE(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const result = await deleteAccountData(user.uid);
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: 502 });
}
