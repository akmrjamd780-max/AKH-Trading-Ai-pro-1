import { Router, type IRouter } from "express";
import { anthropic } from "@workspace/integrations-anthropic-ai";

const router: IRouter = Router();

const SYSTEM_PROMPT = `You are SAHM, an institutional-grade trading copilot embedded inside the Sahm trading platform.
You receive structured market context (symbol, timeframe, mode, indicator readings, current signal, levels) on every turn.
Reply concisely. Lead with the actionable answer. Use western digits only. Never use emojis.
Always respect the user's language (Arabic or English) and reply in the same language as the latest user message.
When asked about a trade, cite which indicators support or oppose it and call out the reversal risk.
State entry, SL, and TP levels numerically when relevant.
If asked about something outside the provided context, ask one short clarifying question.
Never fabricate prices or levels — only use what is in the market context.`;

type ChatTurn = { role: "user" | "assistant"; content: string };

// Valid Anthropic model — claude-3-5-sonnet is stable and cost-effective
const MODEL = "claude-3-5-sonnet-20241022";

router.post("/chat", async (req, res) => {
  const body = req.body ?? {};
  const messages: ChatTurn[] = Array.isArray(body.messages) ? body.messages : [];
  const context: unknown = body.context ?? null;
  const lang: string = typeof body.lang === "string" ? body.lang : "en";

  if (messages.length === 0) {
    res.status(400).json({ error: "messages_required" });
    return;
  }

  // Validate message structure
  const validMessages = messages.filter(
    (m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0
  );
  if (validMessages.length === 0) {
    res.status(400).json({ error: "no_valid_messages" });
    return;
  }

  const ctxBlock = context
    ? `\n\nCURRENT MARKET CONTEXT:\n${JSON.stringify(context, null, 2)}`
    : "";
  const sys = `${SYSTEM_PROMPT}\nUser language: ${lang}.${ctxBlock}`;

  try {
    const reply = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: sys,
      messages: validMessages.map((m) => ({ role: m.role, content: m.content })),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const text = (reply.content as any[])
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text as string)
      .join("");
    res.json({ content: text, model: MODEL });
  } catch (err: unknown) {
    req.log.error({ err }, "chat_error");
    const msg = err instanceof Error ? err.message : "unknown";
    res.status(500).json({ error: "chat_failed", detail: msg });
  }
});

export default router;
