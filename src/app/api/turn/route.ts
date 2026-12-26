import { NextResponse } from "next/server";

export async function GET() {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];

  const turnUrls = process.env.TURN_SERVER_URLS?.split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  if (turnUrls && turnUrls.length > 0) {
    iceServers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }

  return NextResponse.json({
    iceServers,
    turnConfigured: Boolean(turnUrls && turnUrls.length > 0),
  });
}
