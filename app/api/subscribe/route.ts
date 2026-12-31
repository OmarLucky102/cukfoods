import { NextResponse } from "next/server";

import { isValidEmail } from "@/lib/email";
import { defaultLocale, hasLocale } from "@/lib/locale";
import { saveSubscriber } from "@/lib/server/newsletter";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
  }

  const locale =
    typeof body?.locale === "string" && hasLocale(body.locale)
      ? body.locale
      : defaultLocale;

  try {
    await saveSubscriber(email, locale);
    // Same response for new and existing subscribers, so the endpoint does not
    // reveal who is already on the list.
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[subscribe] Failed to save subscriber:", error);
    return NextResponse.json(
      { error: "SUBSCRIPTION_FAILED" },
      { status: 500 }
    );
  }
}
