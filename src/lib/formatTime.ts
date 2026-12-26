const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return "";
  const now = Date.now();
  const diff = Math.max(0, now - timestamp);

  if (diff < MINUTE) return "Şimdi";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} dk`;

  const date = new Date(timestamp);
  const today = new Date(now);
  const isSameDay =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  if (isSameDay) {
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const yesterday = new Date(now - DAY);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return "Dün";

  return date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
  });
}

export function formatMessageTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeHeader(timestamp: number): string {
  const now = Date.now();
  const date = new Date(timestamp);
  const today = new Date(now);
  const timeStr = formatMessageTime(timestamp);

  if (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  ) {
    return `Bugün ${timeStr}`;
  }

  const yesterday = new Date(now - DAY);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return `Dün ${timeStr}`;
  }

  return `${date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
  })} ${timeStr}`;
}

export function formatLastSeen(online: boolean, lastSeen?: number): string {
  if (online) return "Çevrimiçi";
  if (!lastSeen) return "Çevrimdışı";
  const now = Date.now();
  const diff = now - lastSeen;
  if (diff < MINUTE) return "Az önce görüldü";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} dk önce görüldü`;

  const date = new Date(lastSeen);
  const today = new Date(now);
  const timeStr = formatMessageTime(lastSeen);

  if (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  ) {
    return `Son görülme bugün ${timeStr}`;
  }

  const yesterday = new Date(now - DAY);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return `Son görülme dün ${timeStr}`;
  }

  return `Son görülme ${date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
  })} ${timeStr}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}
