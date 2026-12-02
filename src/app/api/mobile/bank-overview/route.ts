import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { bankOverviewHtml, htmlToPdf, pdfFileName } from "@/features/bank-overview/for-user";
import { unauthorized } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET /api/mobile/bank-overview?name=…&ids=a,b → the bank overview as PDF
// (free in the app for now).
export async function GET(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  try {
    const params = new URL(request.url).searchParams;
    const name = params.get("name")?.slice(0, 120) ?? null;
    const ids = params.get("ids")?.split(",").filter(Boolean).slice(0, 100) ?? null;
    const pdf = await htmlToPdf(await bankOverviewHtml(user.uid, user.email, { name, ids }));
    return new NextResponse(pdf, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${pdfFileName()}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[mobile bank-overview] pdf failed", e);
    return NextResponse.json({ error: "render_failed" }, { status: 502 });
  }
}
