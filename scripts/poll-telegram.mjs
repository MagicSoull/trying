import pg from "pg";
import { open } from "./crypto.mjs";
import { setTimeout as wait } from "node:timers/promises";
export async function poll(child, fallback) {
  let offset = 0,
    previous = "";
  while (child.exitCode === null) {
    let bot = fallback;
    const db = new pg.Client({
      connectionString: "postgres://postgres@127.0.0.1:55493/postgres",
      connectionTimeoutMillis: 4000,
      query_timeout: 4000,
    });
    try {
      await db.connect();
      const row = (await db.query("select credentials from telegram_settings"))
        .rows[0];
      if (row) bot = open(row.credentials);
    } catch {
      console.warn("Не удалось прочитать настройки Telegram");
      bot = null;
    } finally {
      await db.end().catch(() => {});
    }
    if (!bot?.token || !bot.secret) {
      await wait(5000);
      continue;
    }
    if (previous !== bot.token) {
      offset = 0;
      previous = bot.token;
    }
    try {
      const r = await fetch(
        "https://api.telegram.org/bot" + bot.token + "/getUpdates",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offset,
            timeout: 8,
            allowed_updates: ["message", "callback_query"],
          }),
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!r.ok) throw Error();
      const data = await r.json();
      for (const update of data.result || []) {
        const response = await fetch("http://127.0.0.1:3180/api?telegram=1", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-telegram-bot-api-secret-token": bot.secret,
          },
          body: JSON.stringify(update),
          redirect: "error",
        });
        if (!response.ok && response.status !== 502) throw Error();
        offset = update.update_id + 1;
      }
    } catch {
      console.warn("Повтор подключения Telegram");
      await wait(5000);
    }
  }
}
