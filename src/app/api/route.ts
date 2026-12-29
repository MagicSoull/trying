import { after, NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sql as s } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  run,
  runner,
  actor,
  mutate,
  check,
  available,
  slot,
  hash,
  token,
  Fault,
  id,
} from "../../db";
import { botConfig, configureBot, removeAdmin, equalSecret, type Bot } from "../../telegram";
import sharp from "sharp";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import {
  PutObjectCommand,
  DeleteObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
const env = process.env;
const opts = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};
const json = (data: unknown = { ok: true }, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function telegram(bot: Bot, method: string, data: object) {
  const r = await fetch(`https://api.telegram.org/bot${bot.token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(6000),
  });
  check(r.ok, "Telegram недоступен", 502);
}
async function webhook(req: NextRequest) {
  const bot = await botConfig(run);
  check(
    bot &&
      equalSecret(
        req.headers.get("x-telegram-bot-api-secret-token") || "",
        bot.secret,
      ),
  );
  const { message: m, callback_query: c } = await req.json();
  if (m?.chat?.type === "private" && m.text === "/id" && m.from?.id === m.chat.id) {
    await telegram(bot, "sendMessage", {
      chat_id: m.chat.id,
      text: "Ваш Telegram ID: " + m.from.id,
    });
  } else if (m?.chat?.type === "private" && m.text === "/start") {
    const [admin] = await run(
      s`select tg from admin_ids where tg=${String(m.chat.id)}`,
    );
    await telegram(bot, "sendMessage", {
      chat_id: m.chat.id,
      text:
        "Откройте " +
        (process.env.APP_URL || "") +
        (admin ? "/admin" : "/profile") +
        " и нажмите вход через Telegram. Для подтверждения используйте ссылку с сайта. Узнать свой Telegram ID — /id.",
    });
  } else if (m?.chat?.type === "private" && m.text?.startsWith("/start ")) {
    const key = m.text.slice(7);
    if (
      /^[a-f0-9]{64}$/.test(key) &&
      (
        await run(
          s`select token from tickets where token=${hash(key)} and expires>now() and tg is null`,
        )
      ).length
    )
      await telegram(bot, "sendMessage", {
        chat_id: m.chat.id,
        text: "Подтвердите вход на сайт, только если сами запросили его. Никому не пересылайте ссылку.",
        reply_markup: {
          inline_keyboard: [[{ text: "Подтвердить вход", callback_data: key }]],
        },
      });
  } else if (
    c?.message?.chat?.type === "private" &&
    c.from.id === c.message.chat.id &&
    typeof c.data === "string"
  ) {
    const result = await run(
      s`update tickets set tg=${String(c.from.id)},name=${[c.from.first_name, c.from.last_name].filter(Boolean).join(" ").slice(0, 70)} where token=${hash(c.data)} and expires>now() and tg is null returning token`,
    );
    await telegram(bot, "answerCallbackQuery", {
      callback_query_id: c.id,
      text: result.length ? "Вернитесь на сайт" : "Ссылка недействительна",
      show_alert: true,
    });
  }
  return json();
}
export async function POST(req: NextRequest) {
  try {
    check(
      Number(req.headers.get("content-length") || 0) <= 4200000,
      "Слишком большой файл",
      413,
    );
    if (req.nextUrl.searchParams.has("telegram")) return await webhook(req);
    check(
      req.headers.get("origin") ===
        (env.APP_URL ||
          (env.NODE_ENV === "development" ? "http://localhost:3000" : "")) &&
        req.headers.get("x-lazur") === "1",
    );
    const jar = await cookies(),
      sid = jar.get("sid")?.value || "",
      browser = jar.get("browser")?.value || "";
    const upload = req.headers
      .get("content-type")
      ?.startsWith("multipart/form-data");
    const { action: a, data: b } = upload
      ? { action: "upload", data: null }
      : await req.json();
    const k = hash(
      (env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for") || "shared"
        : "local") +
        ":" +
        (a === "setupBot"
          ? "setup"
          : a === "start"
            ? "login"
            : a === "finish"
              ? "poll"
              : "api"),
    );
    const [rate] = await run(
      s`insert into limits values(${k},1,now()+interval '60 seconds') on conflict(k) do update set n=case when limits.until_at<now() then 1 else limits.n+1 end,until_at=case when limits.until_at<now() then now()+interval '60 seconds' else limits.until_at end returning n`,
    );
    check(
      Number(rate.n) <= (a === "setupBot" ? 5 : a === "start" ? 10 : 150),
      "Подождите минуту",
      429,
    );
    if (a === "slots" || a === "days") {
      const p = a === "slots" ? slot.parse(b) : z.object({
        oid: id, date: z.iso.date().refine((value) => value.endsWith("-01")),
      }).parse({ oid: b.oid, date: b.month });
      let ignore = 0;
      if (b.move) {
        const uid = await actor(run, sid);
        check(uid, "Войдите снова", 401);
        const [old] = await run(
          s`select id from visits where id=${id.parse(b.move)} and oid=${p.oid} and status in ('new','confirmed') and (uid=${uid.id} or ${uid.role === "admin"} or mid=${uid.mid})`,
        );
        check(old);
        ignore = Number(old.id);
      }
      if (a === "days")
        return json((await run(
          s`select to_char(d.day,'YYYY-MM-DD') as day
          from generate_series(${p.date}::date,(${p.date}::date+interval '1 month'-interval '1 day')::date,interval '1 day') d(day)
          where exists(select from (${available(p.oid, s`d.day`, ignore)}) slots)
          order by d.day`,
        )).map((row) => row.day));
      return json(
        (await run(available(p.oid, p.date, ignore))).map((t) => t.x),
      );
    }
    if (a === "start") {
      const bot = await botConfig(run);
      check(bot, "Вход через Telegram пока недоступен", 503);
      const secret = token(),
        key = token();
      await run(
        s`delete from tickets where expires<now() or browser=${hash(browser)}`,
      );
      await run(s`delete from sessions where expires<now()`);
      await run(s`delete from limits where until_at<now()`);
      await run(
        s`insert into tickets(token,browser,expires) values(${hash(key)},${hash(secret)},now()+interval '5 minutes')`,
      );
      jar.set("browser", secret, { ...opts, maxAge: 300 });
      return json({ url: `https://t.me/${bot.name}?start=${key}` });
    }
    if (a === "finish") {
      check(browser, "Ссылка истекла", 401);
      const secret = token();
      const ok = await db.transaction(async (tx) => {
        const q = runner(tx);
        const [ticket] = await q(
          s`delete from tickets where browser=${hash(browser)} and tg is not null and expires>now() returning tg,name`,
        );
        if (!ticket) return false;
        const [user] = await q(
          s`insert into users(tg,name) values(${ticket.tg},${ticket.name}) on conflict(tg) do update set name=case when users.renamed then users.name else excluded.name end returning id`,
        );
        await q(
          s`update users set role='admin' where id=${user.id} and tg in (select tg from admin_ids)`,
        );
        await q(s`delete from sessions where token=${hash(sid)}`);
        await q(
          s`insert into sessions values(${hash(secret)},${user.id},now()+interval '14 days')`,
        );
        return true;
      });
      if (ok) {
        jar.delete("browser");
        jar.set("sid", secret, { ...opts, maxAge: 1209600 });
      }
      return json({ ok });
    }
    if (a === "logout") {
      await run(s`delete from sessions where token=${hash(sid)}`);
      jar.delete("sid");
      return json();
    }
    if (a === "setupBot" || a === "configureBot") {
      await db.transaction(async (tx) => {
        const q = runner(tx);
        const u = await actor(q, sid);
        if (a === "configureBot") check(u?.role === "admin");
        await configureBot(q, b, a === "setupBot" ? null : u!.id);
      });
      return json();
    }
    if (a === "removeAdmin") {
      await db.transaction(async (tx) => {
        const q = runner(tx);
        const u = await actor(q, sid);
        check(u?.role === "admin");
        await removeAdmin(q, b, u.id);
      });
      return json();
    }
    if (upload) {
      check((await actor(run, sid))?.role === "admin");
      const form = await req.formData(),
        file = form.get("file"),
        kind = z
          .enum(["photo", "work", "general", "logo", "hero"])
          .parse(form.get("kind")),
        mid =
          kind === "photo" || kind === "work"
            ? id.parse(form.get("mid"))
            : null;
      if (mid)
        check(
          (await run(s`select id from masters where id=${mid}`)).length,
          "Мастер не найден",
          404,
        );
      check(file instanceof File && file.size <= 4000000, "Максимум 4 МБ", 413);
      check(
        env.LOCAL_MEDIA_DIR || (env.S3_BUCKET && env.MEDIA_URL) || env.DB_MEDIA === "true",
        "Хранилище не подключено",
        503,
      );
      const image = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 24000000,
      });
      check(
        ["png", "jpeg", "webp"].includes((await image.metadata()).format),
        "Нужен JPEG, PNG или WebP",
        400,
      );
      const key = token() + ".webp";
      const body = await image
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .webp()
        .toBuffer();
      if (env.LOCAL_MEDIA_DIR) {
        await mkdir(env.LOCAL_MEDIA_DIR, { recursive: true });
        await writeFile(join(env.LOCAL_MEDIA_DIR, key), body);
      } else if (env.S3_BUCKET && env.MEDIA_URL) {
        await new S3Client({
          endpoint: env.S3_ENDPOINT,
          region: env.AWS_REGION || "auto",
          forcePathStyle: true,
        }).send(
          new PutObjectCommand({
            Bucket: env.S3_BUCKET,
            Key: key,
            ContentType: "image/webp",
            Body: body,
          }),
        );
      } else {
        check(body.length <= 4000000, "Максимум 4 МБ", 413);
        await run(s`insert into media_objects(key,body) values(${key},${body})`);
      }
      await run(
        kind === "photo"
          ? s`update masters set photo=${key} where id=${mid}`
          : kind === "logo"
            ? s`update branding set logo=${key}`
            : kind === "hero"
              ? s`update branding set hero_image=${key}`
              : s`insert into works(mid,key) values(${mid},${key})`,
      );
      return json();
    }
    const notice = await db.transaction(async (tx) => {
      const q = runner(tx),
        u = await actor(q, sid);
      check(u, "Войдите снова", 401);
      return mutate(q, u, a, b);
    });
    const deliveries =
      notice && "notices" in notice
        ? (notice.notices ?? [])
        : notice && "notice" in notice
          ? [notice]
          : [];
    const cleanup = notice && "cleanup" in notice ? (notice.cleanup ?? []) : [];
    if (deliveries.length || cleanup.length)
      after(async () => {
        for (const key of cleanup) {
          if (!/^[a-f0-9]{64}\.webp$/.test(key)) continue;
          try {
            if (env.LOCAL_MEDIA_DIR)
              await unlink(join(env.LOCAL_MEDIA_DIR, key));
            else if (env.S3_BUCKET)
              await new S3Client({
                endpoint: env.S3_ENDPOINT,
                region: env.AWS_REGION || "auto",
                forcePathStyle: true,
              }).send(
                new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
              );
            else if (env.DB_MEDIA === "true")
              await run(s`delete from media_objects where key=${key}`);
          } catch {
            console.warn("Media cleanup failed");
          }
        }
        const bot = await botConfig(run);
        if (!bot) return;
        const [brand] = await run(s`select name from branding`);
        for (const item of deliveries) {
          const masterName = "masterName" in item ? item.masterName : "";
          const recipients = await run(
            s`select distinct u.tg,coalesce(m.name,${masterName}) name,a.body,u.id=${item.client} as customer from alerts a left join masters m on m.id=a.mid cross join users u where a.id=${item.notice} and ((exists(select from admin_ids ai where ai.tg=u.tg) and ${item.toAdmins}) or (u.id=${item.client} and ${item.toClient})) and u.tg is not null`,
          );
          await Promise.all(
            recipients.map(async (r) => {
              try {
                await telegram(bot, "sendMessage", {
                  chat_id: r.tg,
                  text:
                    String(brand?.name || "Студия") + " · " +
                    r.name +
                    "\n" +
                    (r.customer
                      ? item.action +
                        "\n" +
                        String(r.body).split(" · ").slice(1).join(" · ")
                      : r.body),
                });
              } catch {
                console.warn("Telegram delivery failed", item.notice);
              }
            }),
          );
        }
      });
    return json();
  } catch (e) {
    if (e instanceof Fault) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return json({ error: "Проверьте заполненные поля" }, 400);
    const code = (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23P01" || code === "23505")
      return json({ error: "Время или данные уже заняты" }, 409);
    return json(
      { error: "Не удалось выполнить операцию. Попробуйте позже" },
      500,
    );
  }
}
