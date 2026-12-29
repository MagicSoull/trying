import { readFileSync, existsSync } from "node:fs";
import pg from "pg";
import { open } from "./crypto.mjs";
import { poll } from "./poll-telegram.mjs";

process.loadEnvFile(".env.local");
const root = ".env.salons/";
const sites = JSON.parse(readFileSync(root + "sites.json", "utf8"));
async function connect({ handle }, i) {
  const file = root + handle + "/bot.enc";
  if (!existsSync(file) || (process.argv[2] && process.argv[2] !== handle)) return;
  const credentials = readFileSync(file, "utf8");
  const bot = open(credentials);
  const port = 3211 + i,
    dbPort = 15421 + i;
  async function call(method) {
    const r = await fetch(
      "https://api.telegram.org/bot" + bot.token + "/" + method,
      { signal: AbortSignal.timeout(10000) },
    );
    const data = await r.json();
    if (!r.ok || !data.ok) throw Error();
    return data.result;
  }
  const me = await call("getMe");
  if (!me.is_bot || (await call("getWebhookInfo")).url) {
    console.log(handle, "Webhook already active, skipped");
    return;
  }
  const db = new pg.Client({
    host: "127.0.0.1",
    port: dbPort,
    user: "postgres",
    database: "postgres",
  });
  try {
    await db.connect();
    const site = (await db.query("select name from branding")).rows[0];
    if (site.name !== handle) throw Error();
    await db.query(
      "insert into telegram_settings(bot_name,credentials) values($1,$2) on conflict do nothing",
      [me.username, credentials],
    );
    const current = (
      await db.query("select credentials from telegram_settings")
    ).rows[0];
    if (open(current.credentials).token !== bot.token) throw Error();
  } finally {
    await db.end();
  }
  console.log(handle, me.username);
  await poll({ exitCode: null }, null, { port, dbPort });
}
for (const [i, site] of sites.entries())
  connect(site, i).catch(() => console.error(site.handle, "Connection failed"));
