import { NextResponse } from "next/server";

export async function GET() {
  const iceServers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];

  const rawTurn =
    process.env.NEXT_PUBLIC_TURN_URL || process.env.TURN_SERVER_URLS || "";
  const turnUrls = rawTurn
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  if (turnUrls.length > 0) {
    iceServers.push({
      urls: turnUrls,
      username:
        process.env.NEXT_PUBLIC_TURN_USERNAME ||
        process.env.TURN_USERNAME ||
        undefined,
      credential:
        process.env.NEXT_PUBLIC_TURN_CREDENTIAL ||
        process.env.TURN_CREDENTIAL ||
        undefined,
    });
  }

  return NextResponse.json({
    iceServers,
    turnConfigured: turnUrls.length > 0,
  });
}
