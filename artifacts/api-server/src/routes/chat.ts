import { Router, type IRouter } from "express";

const router: IRouter = Router();

const SYSTEM_PROMPT = `You are SAHM, an institutional-grade trading copilot.`;

type ChatTurn = { role: "user" | "assistant"; content: string };

const MODEL = "claude-3-5-sonnet-20241022";

router.post("/chat", async (req, res) => {
  const body = req.body ?? {};
  const messages: ChatTurn[] = Array.isArray(body.messages) ? body.messages : [];
  const lang: string = typeof body.lang === "string" ? body.lang : "en";

  if (messages.length === 0) {
    res.status(400).json({ error: "messages_required" });
    return;
  }

  const lastUser = messages.filter((m) => m.role === "user").pop()?.content ?? "";
  const reply = lang === "ar"
    ? `مرحباً، أنا SAHM. سأقوم بتحليل السوق والإجابة على استفساراتك حول التداول.`
    : `Hello, I'm SAHM. I'll analyze the market and answer your trading questions.`;

  res.json({ content: reply, model: MODEL });
});

export default router;
