const fs = require("node:fs");
let failed = false;
const real = global.fetch;
global.fetch = async (input, init) => {
  if (
    String(input) ===
    "https://api.telegram.org/bot12345:abcdefghijklmnopqrstuvwxyz/getMe"
  )
    return Response.json({
      ok: true,
      result: { is_bot: true, username: "test_lazur_bot" },
    });
  if (String(input).startsWith("https://api.telegram.org/")) {
    if (String(input).endsWith("/answerCallbackQuery"))
      return Response.json({ ok: true });
    const message = JSON.parse(init.body);
    if (!failed && message.chat_id === "1" && message.text.includes("Заявка")) {
      failed = true;
      return Response.json(
        { ok: false, parameters: { retry_after: 1 } },
        { status: 429 },
      );
    }
    if (String(input) !== "https://api.telegram.org/bottest/sendMessage")
      throw Error("Unexpected bot endpoint");
    fs.appendFileSync(".next/telegram-test.jsonl", init.body + "\n");
    return Response.json({ ok: true });
  }
  return real(input, init);
};
