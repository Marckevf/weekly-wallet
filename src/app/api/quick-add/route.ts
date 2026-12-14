// Quick-add inbox for the iOS Shortcut. The Shortcut POSTs a purchase here
// with the user's quick-add token (from Settings), then opens the PWA, which
// picks the pending row up and shows a pre-filled form.
//
// Body (JSON or form-encoded):
//   user_token  required — or send it as "Authorization: Bearer <token>"
//   amount      required, > 0 ("6.50" and "$6.50" both work)
//   category    optional, one of CATEGORIES (anything else → Miscellaneous)
//   merchant, notes  optional
//   date        optional, YYYY-MM-DD (defaults to today)
//
// No session cookie here, so this uses the anon key and the security-definer
// submit_quick_add() RPC validates the token. Middleware lets this path through.

import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

async function readBody(req: NextRequest): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const json = await req.json().catch(() => null);
    if (!json || typeof json !== "object") return {};
    return Object.fromEntries(
      Object.entries(json).map(([k, v]) => [k, v == null ? "" : String(v)])
    );
  }
  const form = await req.formData().catch(() => null);
  if (!form) return {};
  return Object.fromEntries(
    Array.from(form.entries()).map(([k, v]) => [k, typeof v === "string" ? v : ""])
  );
}

export async function POST(req: NextRequest) {
  const body = await readBody(req);
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const token = (body.user_token || bearer).trim();
  if (!token) {
    return NextResponse.json({ error: "Missing user_token" }, { status: 401 });
  }

  const amount = parseFloat((body.amount ?? "").replace(/[$,\s]/g, ""));
  if (!isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "amount must be a number greater than 0" }, { status: 400 });
  }

  const date = body.date?.trim() || null;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must be YYYY-MM-DD" }, { status: 400 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );
  const { data, error } = await supabase.rpc("submit_quick_add", {
    p_token: token,
    p_amount: Math.round(amount * 100) / 100,
    p_category: body.category?.trim() || null,
    p_merchant: body.merchant?.trim() ?? "",
    p_notes: body.notes?.trim() ?? "",
    p_occurred_on: date,
  });

  if (error) {
    if (error.code === "28000") {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }
    if (error.code === "54000") {
      return NextResponse.json(
        { error: "Too many pending purchases — open the app to log them" },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: "Could not save purchase" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: data }, { status: 201 });
}
