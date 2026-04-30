import { Router, type IRouter } from "express";
import { anthropic } from "@workspace/integrations-anthropic-ai";

const router: IRouter = Router();

const SYSTEM_PROMPT = `You are SAHM, an institutional-grade trading copilot embedded inside the Sahm trading platform.
You receive structured market context (symbol, timeframe, mode, indicator readings, current signal, levels) on every turn.
Reply concisely. Lead with the actionable answer. Use western digits only. Never use emojis.
Always respect the user's language (Arabic or English) and reply in the same language as the latest user message.
When asked about a trade, cite which indicators support or oppose it and call out the reversal risk.
If asked about something outside the provided context, ask one short clarifying question.`;

type ChatTurn = { role: "user" | "assistant"; content: string };

router.post("/chat", async (req, res) => {
  const body = req.body ?? {};
  const messages: ChatTurn[] = Array.isArray(body.messages) ? body.messages : [];
  const context: unknown = body.context ?? null;
  const lang: string = typeof body.lang === "string" ? body.lang : "en";

  if (messages.length === 0) {
    res.status(400).json({ error: "messages required" });
    return;
  }

  const ctxBlock = context
    ? `\n\nCURRENT MARKET CONTEXT (JSON):\n${JSON.stringify(context, null, 2)}`
    : "";
  const sys = `${SYSTEM_PROMPT}\nUser language preference: ${lang}.${ctxBlock}`;

  try {
    const reply = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      system: sys,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });
    const text = reply.content
      .filter((b) => b.type === "text")
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("");
    res.json({ content: text });
  } catch (err) {
    req.log.error({ err }, "chat error");
    res.status(500).json({ error: "chat_failed" });
  }
});

export default router;
