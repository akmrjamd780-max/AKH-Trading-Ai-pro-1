export interface TradingSession {
  name: string;
  startHour: number; // UTC
  endHour: number;   // UTC
  color: string;
  importance: number;
}

export const TRADING_SESSIONS: TradingSession[] = [
  { name: "Sydney", startHour: 21, endHour: 6, color: "#8B5CF6", importance: 1 },
  { name: "Tokyo", startHour: 0, endHour: 9, color: "#3B82F6", importance: 2 },
  { name: "London", startHour: 7, endHour: 16, color: "#10B981", importance: 3 },
  { name: "New York", startHour: 12, endHour: 21, color: "#F59E0B", importance: 3 },
];

export interface SessionOverlap {
  sessions: string[];
  startHour: number;
  endHour: number;
  duration: number;
  importance: number;
  label: string;
}

export function getCurrentSession(): TradingSession[] {
  const now = new Date();
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  return TRADING_SESSIONS.filter((s) => {
    if (s.startHour <= s.endHour) {
      return utcHour >= s.startHour && utcHour < s.endHour;
    }
    return utcHour >= s.startHour || utcHour < s.endHour;
  });
}

export function getSessionOverlaps(): SessionOverlap[] {
  const overlaps: SessionOverlap[] = [];
  for (let i = 0; i < TRADING_SESSIONS.length; i++) {
    for (let j = i + 1; j < TRADING_SESSIONS.length; j++) {
      const a = TRADING_SESSIONS[i];
      const b = TRADING_SESSIONS[j];
      const overlap = computeOverlap(a.startHour, a.endHour, b.startHour, b.endHour);
      if (overlap.duration > 0) {
        overlaps.push({
          sessions: [a.name, b.name],
          startHour: overlap.start,
          endHour: overlap.end,
          duration: overlap.duration,
          importance: a.importance + b.importance,
          label: `${a.name} + ${b.name}`,
        });
      }
    }
  }
  return overlaps.sort((a, b) => b.importance - a.importance);
}

function computeOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): { start: number; end: number; duration: number } {
  const normalize = (h: number) => (h + 24) % 24;
  const aS = normalize(aStart);
  const aE = normalize(aEnd);
  const bS = normalize(bStart);
  const bE = normalize(bEnd);

  // Simple case: same day sessions
  if (aS < aE && bS < bE) {
    const start = Math.max(aS, bS);
    const end = Math.min(aE, bE);
    if (start < end) return { start, end, duration: end - start };
  }

  return { start: 0, end: 0, duration: 0 };
}

export function formatSessionTime(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function getSessionLabel(session: TradingSession): string {
  return `${session.name} (${formatSessionTime(session.startHour)} - ${formatSessionTime(session.endHour)} UTC)`;
}
