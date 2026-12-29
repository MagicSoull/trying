import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const enabled = existsSync(".env.telegram");
if (enabled) process.loadEnvFile(".env.telegram");
const secret = randomBytes(32).toString("hex");
const endpoint = "https://api.telegram.org/bot" + process.env.BOT_TOKEN + "/";
let username = "";
if (enabled) {
  try {
    const me = await (
      await fetch(endpoint + "getMe", { signal: AbortSignal.timeout(8000) })
    ).json();
    if (!me.ok) throw Error();
    username = me.result.username;
    console.log("Telegram @" + username);
  } catch {
    console.warn("Telegram недоступен");
  }
}
process.env.LOCAL_PREVIEW = "1";
await import("./local.mjs");
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3180"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: "postgres://postgres@127.0.0.1:55493/postgres",
      APP_URL: "http://127.0.0.1:3180",
      PG_MAX: "1",
      BOT_TOKEN: username ? process.env.BOT_TOKEN : "",
      BOT_NAME: username,
      WEBHOOK_SECRET: username ? secret : "",
      ADDRESS: "Москва, ул. Цветочная, 12",
      PHONE: "+7 (000) 000-00-00",
      CONTACT_EMAIL: "studio@example.com",
      OPENING_HOURS: "Пн–Сб, 10:00–20:00",
      MEDIA_URL: "",
      S3_BUCKET: "",
    },
  },
);
child.on("exit", (code) => process.exit(code ?? 0));
process.on("exit", () => child.kill());
if (username) {
  let offset = 0;
  while (child.exitCode === null) {
    try {
      const r = await fetch(endpoint + "getUpdates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offset,
          timeout: 15,
          allowed_updates: ["message", "callback_query"],
        }),
        signal: AbortSignal.timeout(23000),
      });
      if (r.status === 409) {
        console.warn("Бот уже подключён в другом месте");
        break;
      }
      if (!r.ok) throw Error();
      for (const update of (await r.json()).result) {
        const res = await fetch("http://127.0.0.1:3180/api?telegram=1", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-telegram-bot-api-secret-token": secret,
          },
          body: JSON.stringify(update),
          redirect: "error",
        });
        if (!res.ok && res.status !== 502) throw Error();
        offset = update.update_id + 1;
      }
    } catch {
      console.warn("Повтор подключения Telegram");
      await wait(5000);
    }
  }
}
