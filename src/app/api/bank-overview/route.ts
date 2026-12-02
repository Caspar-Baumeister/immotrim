import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/firebase/session";
import { hasPlus } from "@/lib/dal";
import { launchBrowser } from "@/lib/pdf/chromium";
import { bankOverviewHtml } from "@/features/bank-overview/for-user";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET /api/bank-overview          → HTML preview (every account)
// GET /api/bank-overview?pdf=1    → PDF download (Plus)
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const wantPdf = new URL(request.url).searchParams.has("pdf");
  if (wantPdf && !(await hasPlus(user.uid))) {
    return NextResponse.json({ error: "payment_required" }, { status: 402 });
  }

  const html = await bankOverviewHtml(user.uid, user.email);

  if (!wantPdf) {
    return new NextResponse(html, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Immotrim-Portfoliouebersicht-${stamp}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[bank-overview] pdf failed", e);
    return NextResponse.json({ error: "render_failed" }, { status: 502 });
  } finally {
    await browser.close();
  }
}
