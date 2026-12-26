import { NextResponse } from "next/server";
import webpush, { type PushSubscription } from "web-push";
import { getStoredSubscription } from "@/lib/pushStore";

export async function POST(request: Request) {
  try {
    const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
    const vapidSubject = process.env.VAPID_SUBJECT || "mailto:admin@anlik.app";

    if (!vapidPublic || !vapidPrivate) {
      return NextResponse.json(
        {
          ok: false,
          skipped: true,
          reason: "VAPID anahtarları .env.local içinde tanımlı değil.",
        },
        { status: 200 }
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const body = (await request.json()) as {
      targetUid?: string;
      subscription?: PushSubscription;
      title: string;
      body: string;
      url?: string;
    };

    const sub =
      body.subscription ??
      (body.targetUid ? getStoredSubscription(body.targetUid) : undefined);

    if (!sub) {
      return NextResponse.json(
        { ok: false, error: "Hedef push aboneliği bulunamadı." },
        { status: 404 }
      );
    }

    await webpush.sendNotification(
      sub,
      JSON.stringify({
        title: body.title || "Anlık",
        body: body.body || "Yeni mesajınız var",
        url: body.url || "/messages",
      })
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Push gönderilemedi";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
