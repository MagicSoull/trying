import pg from "pg";
import { open } from "./crypto.mjs";
import { setTimeout as wait } from "node:timers/promises";
export async function poll(
  child,
  fallback,
  { port = 3180, dbPort = 55493 } = {},
) {
  let connected = false;
  let offset = 0,
    previous = "";
  while (child.exitCode === null) {
    let bot = fallback;
    const db = new pg.Client({
      connectionString: `postgres://postgres@127.0.0.1:${dbPort}/postgres`,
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
    let stage = "getUpdates",
      status = 0;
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
      status = r.status;
      if (!r.ok) throw Error();
      if (!connected) {
        console.log("Telegram polling подключён");
        connected = true;
      }
      const data = await r.json();
      for (const update of data.result || []) {
        stage = "webhook";
        const response = await fetch(
          `http://127.0.0.1:${port}/api?telegram=1`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-telegram-bot-api-secret-token": bot.secret,
            },
            body: JSON.stringify(update),
            redirect: "error",
          },
        );
        status = response.status;
        if (!response.ok && response.status !== 502) throw Error();
        offset = update.update_id + 1;
      }
    } catch {
      connected = false;
      console.warn("Повтор подключения Telegram", stage, status);
      await wait(5000);
    }
  }
}
