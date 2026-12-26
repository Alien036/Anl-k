import { NextResponse } from "next/server";
import type { PushSubscription } from "web-push";
import { saveStoredSubscription } from "@/lib/pushStore";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      uid?: string;
      subscription?: PushSubscription;
    };

    if (!body.uid || !body.subscription?.endpoint) {
      return NextResponse.json(
        { error: "Geçersiz abonelik verisi." },
        { status: 400 }
      );
    }

    saveStoredSubscription(body.uid, body.subscription);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Abonelik kaydedilemedi." },
      { status: 500 }
    );
  }
}
