const API_BASE = (process.env.EXPO_PUBLIC_API_BASE as string | undefined) ?? "/api";

export type ChatRole = "user" | "assistant";
export interface ChatMsg { role: ChatRole; content: string }

function buildUrl(path: string): string {
  const dev = process.env.EXPO_PUBLIC_DOMAIN as string | undefined;
  if (dev && !API_BASE.startsWith("http")) return `https://${dev}${API_BASE}${path}`;
  return `${API_BASE}${path}`;
}

export async function chat(messages: ChatMsg[], context: unknown, lang: "en" | "ar"): Promise<string> {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 60_000);
  try {
    const r = await fetch(buildUrl("/chat"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages, context, lang }),
      signal: ctl.signal,
    });
    if (!r.ok) {
      throw new Error(`http:${r.status}`);
    }
    const j = await r.json();
    return typeof j.content === "string" ? j.content : "";
  } finally {
    clearTimeout(to);
  }
}
