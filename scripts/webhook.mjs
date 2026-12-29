const { APP_URL, BOT_TOKEN, WEBHOOK_SECRET } = process.env;
if (
  !BOT_TOKEN ||
  !APP_URL?.startsWith("https://") ||
  new URL(APP_URL).origin !== APP_URL ||
  !/^[-_a-zA-Z0-9]{32,256}$/.test(WEBHOOK_SECRET || "")
)
  throw Error("Проверьте APP_URL, BOT_TOKEN и WEBHOOK_SECRET");
try {
  const r = await fetch(
    "https://api.telegram.org/bot" + BOT_TOKEN + "/setWebhook",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: APP_URL + "/api?telegram=1",
        secret_token: WEBHOOK_SECRET,
        allowed_updates: ["message", "callback_query"],
      }),
    },
  );
  if (!(await r.json()).ok) throw Error();
  console.log("Webhook зарегистрирован");
} catch {
  console.error("Не удалось зарегистрировать webhook");
  process.exitCode = 1;
}
