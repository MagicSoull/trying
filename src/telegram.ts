import { sql as s } from "drizzle-orm";
import { timingSafeEqual } from "node:crypto";
import { open, seal } from "../scripts/crypto.mjs";
import { check, hash, token, type Run } from "./db";
import { z } from "zod";

export type Bot = { token: string; secret: string; name: string };
export async function botConfig(q: Run): Promise<Bot | null> {
  const [row] = await q(s`select bot_name,credentials from telegram_settings`);
  if (row) {
    const data = open(String(row.credentials));
    return { ...data, name: String(row.bot_name) };
  }
  const {
    BOT_TOKEN: token,
    WEBHOOK_SECRET: secret,
    BOT_NAME: name,
  } = process.env;
  return token && secret && name ? { token, secret, name } : null;
}
export function equalSecret(a: string, b: string) {
  return timingSafeEqual(
    Buffer.from(hash(a), "hex"),
    Buffer.from(hash(b), "hex"),
  );
}
export function setupAllowed(value: unknown) {
  const key = process.env.SETUP_KEY || "";
  return (
    key.length >= 32 && typeof value === "string" && equalSecret(key, value)
  );
}
const input = z.object({
  token: z.string().trim().max(120).optional(),
  admins: z
    .array(z.string().regex(/^[1-9][0-9]{0,19}$/))
    .min(1)
    .max(20),
  setupKey: z.string().optional(),
});
async function callBot(botToken: string, method: string, body: object) {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/${method}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = await response.json();
    check(response.ok && data.ok, "Telegram отклонил запрос", 400);
    return data.result;
  } catch {
    check(false, "Не удалось проверить бота или настроить webhook", 400);
  }
}
export async function configureBot(
  q: Run,
  body: unknown,
  userId: number | null,
) {
  const p = input.parse(body),
    admins = [...new Set(p.admins)];
  await q(s`select pg_advisory_xact_lock(672801)`);
  if (userId === null) {
    check(setupAllowed(p.setupKey), "Неверный ключ настройки");
    const [existing] = await q(
      s`select exists(select from users where role='admin' and tg is not null) present`,
    );
    check(!existing.present, "Администратор уже настроен", 409);
    check(p.token, "Укажите токен бота", 400);
  } else {
    const [user] = await q(
      s`select tg,role from users where id=${userId} for update`,
    );
    check(
      user?.role === "admin" && user.tg && admins.includes(String(user.tg)),
      "Сохраните свой Telegram ID в списке администраторов",
      400,
    );
  }
  if (p.token) {
    check(
      /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/.test(p.token),
      "Проверьте токен бота",
      400,
    );
    check(
      /^[a-f0-9]{64}$/i.test(process.env.CONFIG_ENCRYPTION_KEY || ""),
      "Настройте CONFIG_ENCRYPTION_KEY на сервере",
      503,
    );
    const me = await callBot(p.token, "getMe", {});
    check(
      me?.is_bot && /^[A-Za-z0-9_]{5,32}$/.test(me.username),
      "Неверный бот",
      400,
    );
    const url = process.env.APP_URL || "";
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url);
    check(
      local || (url.startsWith("https://") && new URL(url).origin === url),
      "Настройте APP_URL",
      503,
    );
    const secret =
      local && process.env.WEBHOOK_SECRET
        ? process.env.WEBHOOK_SECRET
        : token();
    if (!local)
      await callBot(p.token, "setWebhook", {
        url: url + "/api?telegram=1",
        secret_token: secret,
        allowed_updates: ["message", "callback_query"],
      });
    const credentials = seal({ token: p.token, secret });
    await q(
      s`insert into telegram_settings(singleton,bot_name,credentials) values(true,${me.username},${credentials}) on conflict(singleton) do update set bot_name=excluded.bot_name,credentials=excluded.credentials`,
    );
  } else check(await botConfig(q), "Укажите токен бота", 400);
  const list = JSON.stringify(admins);
  await q(
    s`delete from admin_ids where tg not in (select jsonb_array_elements_text(${list}::jsonb))`,
  );
  await q(
    s`insert into admin_ids(tg) select jsonb_array_elements_text(${list}::jsonb) on conflict do nothing`,
  );
  await q(
    s`update users set role=case when exists(select from masters where uid=users.id) then 'master' else 'client' end where role='admin' and tg not in (select tg from admin_ids)`,
  );
  await q(
    s`update users set role='admin' where tg in (select tg from admin_ids)`,
  );
}
