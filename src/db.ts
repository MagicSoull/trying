import { icons } from "./icons";
import { normalizePhone } from "./phone";
import { socialUrl } from "./social";
import { mapSettings } from "./maps";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql as s, SQL } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
export const db = drizzle(
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_MAX || 4),
    connectionTimeoutMillis: 5000,
  }),
);
export type Run = <T extends Record<string, unknown> = Record<string, unknown>>(
  q: SQL,
) => Promise<T[]>;
export function runner(client: Pick<typeof db, "execute">): Run {
  return async <T extends Record<string, unknown>>(q: SQL) =>
    (await client.execute(q)).rows as T[];
}
export const run = runner(db);
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export class Fault extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  message = "Нет доступа",
  status = 403,
): asserts value {
  if (!value) throw new Fault(message, status);
}
export const zone = process.env.SALON_TZ || "Europe/Moscow";
export type Actor = {
  id: number;
  name: string;
  tg: string | null;
  role: string;
  mid: number | null;
};
export async function actor(q: Run, cookie: string) {
  return (
    await q<Actor>(
      s`select u.id,u.name,u.tg,
        case when exists(select from admin_ids a where a.tg=u.tg) then 'admin'
          when u.role='admin' then case when m.id is null then 'client' else 'master' end
          else u.role end as role,
        m.id mid from sessions t join users u on t.uid=u.id
        left join masters m on m.uid=u.id and m.active
        where t.token=${hash(cookie)} and expires>now()`,
    )
  )[0];
}
export const staff = (u?: Actor) =>
  u?.role === "admin" || (u?.role === "master" && !!u.mid);
export function scope(u: Actor, mid: number) {
  check(u.role === "admin" || (u.role === "master" && u.mid === mid));
}
const numeric = z.union([
  z.number(),
  z.string().regex(/^\d+$/).transform(Number),
]);
const phone = z
  .string()
  .trim()
  .refine(
    (v) => !!normalizePhone(v),
    "Введите московский городской номер или мобильный номер РФ",
  )
  .transform((v) => normalizePhone(v)!);
const positive = (max: number) =>
  numeric.pipe(z.number().int().positive().max(max));
export const id = positive(2147483647);
const name = z.string().trim().min(1).max(70);
const day = z.iso.date();
const minute = numeric.pipe(z.number().int().min(0).max(1439).multipleOf(15));
export const slot = z.object({ oid: id, date: day });
export function available(oid: number, date: string | SQL, ignore = 0) {
  return s`with times as (
select m.id mid,m.name master_name,o.id oid,title,price,minutes,gap,x,
(${date}::date+x*interval '1 minute') at time zone ${zone} t
from offers o join masters m on o.mid=m.id left join shifts h on h.mid=m.id and h.day=${date}::date cross join policy p
cross join lateral (
  select generate_series(coalesce(h.opens,m.opens),coalesce(h.closes,m.closes)-minutes-gap,15) x where not m.window_mode
  union all
  select w.minute x from booking_windows w where m.window_mode and w.mid=m.id and w.day=${date}::date
) slots
where exists(select from users u join admin_ids a on a.tg=u.tg) and o.id=${oid} and o.price is not null and o.minutes>0 and o.active and m.active and (m.pause_start is null or x>=m.pause_end or x+minutes+gap<=m.pause_start) and (m.window_mode or coalesce(not h.offday,extract(isodow from ${date}::date)=any(days))) and ${date}::date <= (now() at time zone ${zone})::date+p.horizon and (p.from_day is null or ${date}::date>=p.from_day) and (p.to_day is null or ${date}::date<=p.to_day))
select * from times where t>now() and not exists(select from visits v where v.mid=times.mid and v.id<>${ignore} and v.status!='cancel' and v.start_at<t+(times.minutes+times.gap)*interval '1 minute' and v.end_at>t) order by x`;
}
const when = slot.extend({
  x: minute,
  request: z.uuid(),
  guest: name.optional(),
  phone: phone.optional(),
});
const alert = (mid: number, body: string, visitId: number) =>
  s`insert into alerts(mid,body,visit_id) values(${mid},${body},${visitId}) returning id`;
export async function mutate(q: Run, u: Actor, a: string, b: unknown) {
  if (a === "book" || a === "move") {
    const p = when.parse(b);
    const [offer] = await q(
      s`select mid from offers where id=${p.oid} for share`,
    );
    check(offer?.mid, "Услуга недоступна", 409);
    const mid = Number(offer.mid);
    if (p.guest) scope(u, mid);
    await q(s`select id from masters where id=${mid} for update`);
    if (
      a === "book" &&
      (
        await q(
          s`select id from visits where request=${p.request} and uid=${u.id}`,
        )
      ).length
    )
      return;
    if (a === "book" && !p.guest) {
      await q(s`select id from users where id=${u.id} for update`);
      const [n] = await q(
        s`select count(*) n from visits where uid=${u.id} and status in ('new','confirmed') and end_at>now()`,
      );
      check(
        Number(n.n) < 4,
        "У вас уже 4 активные записи. Отмените одну или перенесите её в личном кабинете.",
        409,
      );
    }
    let old = 0;
    let client = u.id;
    if (a === "move") {
      old = z.object({ id }).parse(b).id;
      const [prior] = await q(
        s`select uid from visits where id=${old} and mid=${mid} and oid=${p.oid} and (${u.role === "admin" || (u.role === "master" && u.mid === mid)} or (uid=${u.id} and start_at>now())) and status in ('new','confirmed') for update`,
      );
      check(prior, "Нельзя перенести", 409);
      client = Number(prior.uid);
    }
    const [t] = await q(
      s`select * from (${available(p.oid, p.date, old)}) slots where x=${p.x}`,
    );
    check(t, "Время недоступно. Выберите другое окно", 409);
    const start = new Date(String(t.t)).toISOString(),
      end = new Date(
        Date.parse(start) + (Number(t.minutes) + Number(t.gap)) * 60000,
      ).toISOString();
    let visitId = old;
    if (old)
      await q(
        s`update visits set start_at=${start},end_at=${end},minutes=${t.minutes} where id=${old}`,
      );
    else {
      client = Number(
        p.guest
          ? (
              await q(
                s`insert into users(name,phone) values(${p.guest},${p.phone ?? null}) returning id`,
              )
            )[0].id
          : u.id,
      );
      const [created] = await q(
        s`insert into visits(mid,master_name,uid,oid,title,price,minutes,start_at,end_at,request) values(${mid},${t.master_name},${client},${p.oid},${t.title},${t.price},${t.minutes},${start},${end},${p.request}) returning id`,
      );
      visitId = Number(created.id);
    }
    const notice = (
      await q(
        alert(
          mid,
          `${old ? "Перенос" : "Новая запись"} · ${t.title} · ${p.date} ${clock(p.x)}`,
          visitId,
        ),
      )
    )[0].id;
    return {
      notice,
      client,
      toAdmins: client === u.id,
      toClient: true,
      action: old ? "Ваша запись перенесена" : "Заявка на запись принята",
    };
  }
  if (a === "status") {
    const p = z
      .object({ id, status: z.enum(["confirmed", "done", "cancel"]) })
      .parse(b);
    const [v] = await q(
      s`select mid,title,status,start_at,uid,start_at>now() future from visits where id=${p.id} and status in ('new','confirmed','block') and (status!='block' or ${p.status}='cancel') for update`,
    );
    check(v, "Запись недоступна", 409);
    if (!(p.status === "cancel" && v.uid === u.id && v.future))
      scope(u, Number(v.mid));
    check(p.status !== "done" || !v.future, "Визит ещё не начался", 409);
    if (v.status === p.status) return;
    await q(s`update visits set status=${p.status} where id=${p.id}`);
    if (!v.uid) return;
    const notice = (
      await q(
        alert(
          Number(v.mid),
          `${p.status === "cancel" ? "Отмена" : p.status === "done" ? "Завершено" : "Подтверждено"} · ${v.title} · ${new Date(String(v.start_at)).toLocaleString("ru", { timeZone: zone })}`,
          p.id,
        ),
      )
    )[0].id;
    const byCustomer = p.status === "cancel" && v.uid === u.id;
    return {
      notice,
      client: Number(v.uid),
      toAdmins: byCustomer,
      toClient: true,
      action:
        p.status === "cancel"
          ? byCustomer
            ? "Вы отменили запись"
            : "Студия отменила вашу запись"
          : p.status === "confirmed"
            ? "Ваша запись подтверждена"
            : "Визит завершён",
    };
  }
  check(staff(u));
  if (a === "windows") {
    const p = z.object({
      mid: id, date: day, enabled: z.boolean(),
      times: z.array(minute).max(96),
    }).parse(b);
    scope(u, p.mid);
    const [master] = await q(s`select id from masters where id=${p.mid} for update`);
    check(master, "Мастер не найден", 404);
    await q(s`update masters set window_mode=${p.enabled} where id=${p.mid}`);
    await q(s`delete from booking_windows where mid=${p.mid} and day=${p.date}`);
    for (const x of [...new Set(p.times)])
      await q(s`insert into booking_windows(mid,day,minute) values(${p.mid},${p.date},${x})`);
    return;
  }
  if (a === "pause" || a === "unpause") {
    const mid = z.object({ mid: id }).parse(b).mid;
    scope(u, mid);
    await q(s`select id from masters where id=${mid} for update`);
    if (a === "unpause") {
      await q(
        s`update masters set pause_start=null,pause_end=null where id=${mid}`,
      );
      return;
    }
    const p = z
      .object({
        x: minute,
        to: numeric.pipe(z.number().int().positive().max(1440).multipleOf(15)),
      })
      .parse(b);
    check(p.x < p.to, "Конец перерыва должен быть позже начала", 400);
    const [conflict] = await q(
      s`select start_at from visits where mid=${mid} and status in ('new','confirmed') and end_at>now() and (start_at at time zone ${zone}) < date_trunc('day',start_at at time zone ${zone})+${p.to}*interval '1 minute' and (end_at at time zone ${zone}) > date_trunc('day',start_at at time zone ${zone})+${p.x}*interval '1 minute' order by start_at limit 1`,
    );
    check(
      !conflict,
      "Перерыв пересекает запись " +
        (conflict
          ? new Date(String(conflict.start_at)).toLocaleString("ru", {
              timeZone: zone,
            })
          : ""),
      409,
    );
    await q(
      s`update masters set pause_start=${p.x},pause_end=${p.to} where id=${mid}`,
    );
    return;
  }

  if (a === "shift" || a === "reset") {
    const p = z.object({ mid: id, date: day }).parse(b);
    scope(u, p.mid);
    await q(s`select id from masters where id=${p.mid} for update`);
    if (a === "reset") {
      await q(s`delete from shifts where mid=${p.mid} and day=${p.date}`);
      return;
    }
    const h = z
      .object({
        opens: minute,
        closes: positive(1440),
        offday: z.literal("on").optional(),
      })
      .parse(b);
    check(h.opens < h.closes, "Проверьте время", 400);
    await q(
      s`insert into shifts values(${p.mid},${p.date},${h.opens},${h.closes},${!!h.offday}) on conflict(mid,day) do update set opens=excluded.opens,closes=excluded.closes,offday=excluded.offday`,
    );
    return;
  }
  if (a === "block") {
    const p = z
      .object({
        mid: id,
        date: day,
        x: minute,
        to: numeric.pipe(z.number().int().min(0).max(1440)),
      })
      .parse(b);
    scope(u, p.mid);
    check(p.to > p.x, "Проверьте интервал", 400);
    await q(
      s`insert into visits(mid,title,start_at,end_at,status) select ${p.mid},'Перерыв',(${p.date}::date+${p.x}*interval '1 min') at time zone ${zone},(${p.date}::date+${p.to}*interval '1 min') at time zone ${zone},'block'`,
    );
    return;
  }
  if (a === "read") {
    await q(
      s`insert into seen select ${u.id},id from alerts where ${u.role}='admin' or mid=${u.mid} on conflict do nothing`,
    );
    return;
  }
  if (a === "hours") {
    const p = z
      .object({
        mid: id,
        opens: minute,
        closes: numeric.pipe(z.number().int().min(0).max(1440)),
        days: z.array(positive(7)).max(7),
      })
      .parse(b);
    scope(u, p.mid);
    check(p.opens < p.closes, "Проверьте часы", 400);
    await q(
      s`update masters set opens=${p.opens},closes=${p.closes},days=${"{" + p.days.join(",") + "}"}::int[] where id=${p.mid}`,
    );
    return;
  }
  check(u.role === "admin");
  if (a === "deleteMaster") {
    const mid = id.parse(b);
    const [master] = await q(
      s`select id,uid,name,photo from masters where id=${mid} for update`,
    );
    check(master, "Мастер не найден", 404);
    check(
      !(await q(s`select id from offers where mid=${mid} limit 1`)).length,
      "Сначала отвяжите все услуги от мастера",
      409,
    );
    const works = await q(s`delete from works where mid=${mid} returning key`);
    const canceled = await q(
      s`update visits set status='cancel' where mid=${mid} and status in ('new','confirmed') and start_at>now() and uid is not null returning id,uid,title,start_at`,
    );
    const notices = [];
    for (const v of canceled) {
      const [a] = await q(
        alert(
          mid,
          `Отмена · ${v.title} · ${new Date(String(v.start_at)).toLocaleString("ru", { timeZone: zone })}`,
          Number(v.id),
        ),
      );
      notices.push({
        notice: Number(a.id),
        client: Number(v.uid),
        toAdmins: false,
        toClient: true,
        action: "Студия отменила вашу запись",
        masterName: String(master.name),
      });
    }
    await q(
      s`update users set role='client' where id=${master.uid} and role='master'`,
    );
    await q(s`delete from shifts where mid=${mid}`);
    await q(s`delete from masters where id=${mid}`);
    return {
      cleanup: [
        ...works.map((w) => String(w.key)),
        ...(master.photo ? [String(master.photo)] : []),
      ],
      notices,
    };
  }
  if (a === "detachOffer" || a === "assignOffer" || a === "deleteOffer") {
    const p = z.object({ id, mid: id.optional() }).parse(b);
    const [offer] = await q(
      s`select id,mid from offers where id=${p.id} for update`,
    );
    check(offer, "Услуга не найдена", 404);
    if (a === "detachOffer") {
      await q(s`update offers set mid=null where id=${p.id}`);
    } else {
      check(offer.mid == null, "Сначала отвяжите услугу", 409);
      if (a === "deleteOffer") await q(s`delete from offers where id=${p.id}`);
      else {
        check(
          p.mid &&
            (await q(s`select id from masters where id=${p.mid} for update`))
              .length,
          "Мастер не найден",
          404,
        );
        await q(s`update offers set mid=${p.mid} where id=${p.id}`);
      }
    }
    return;
  }
  if (a === "resetHero") {
    await q(s`update branding set hero_image=null`);
    return;
  }
  if (a === "resetLogo") {
    await q(s`update branding set logo=null`);
    return;
  }
  if (a === "branding") {
    const p = z
      .object({
        name,
        hero_title: z.string().trim().min(1).max(80),
        hero_accent: z.string().trim().max(80),
        hero_text: z.string().trim().min(1).max(400),
      })
      .parse(b);
    await q(
      s`update branding set name=${p.name},hero_title=${p.hero_title},hero_accent=${p.hero_accent},hero_text=${p.hero_text}`,
    );
    return;
  }
  if (a === "contacts") {
    const p = z
      .object({
        address: z.string().trim().max(250),
        map_url: z.string().trim().max(1500).default(""),
        phone: z.union([phone, z.literal("")]),
        email: z
          .string()
          .trim()
          .max(254)
          .pipe(z.email().or(z.literal(""))),
        social_links: z.array(
          z.string().trim().max(1500)
            .refine((value) => !!socialUrl(value), "Укажите ссылку с https://")
            .transform((value) => socialUrl(value)!),
        ).max(12).default([]),
      })
      .parse(b);
    const map = await mapSettings(p.map_url);
    await q(
      s`insert into contacts(address,phone,email,map_url,map_widget,social_links) values(${p.address},${p.phone},${p.email},${map.url},${map.widget},${JSON.stringify([...new Set(p.social_links)])}::jsonb) on conflict(singleton) do update set address=excluded.address,phone=excluded.phone,email=excluded.email,map_url=excluded.map_url,map_widget=excluded.map_widget,social_links=excluded.social_links`,
    );
    return;
  }
  if (a === "policy") {
    const p = z
      .object({
        horizon: numeric.pipe(z.number().int().min(0).max(365)),
        from: day.or(z.literal("")),
        to: day.or(z.literal("")),
      })
      .parse(b);
    check(!p.from || !p.to || p.from <= p.to, "Проверьте период", 400);
    await q(
      s`update policy set horizon=${p.horizon},from_day=${p.from || null},to_day=${p.to || null}`,
    );
    return;
  }
  if (a === "note") {
    const p = z.object({ id, name, notes: z.string().max(1500) }).parse(b);
    await q(
      s`update users set renamed=renamed or name<>${p.name},name=${p.name},notes=${p.notes} where id=${p.id}`,
    );
    return;
  }
  if (a === "master") {
    const p = z
      .object({
        id: id.optional(),
        name,
        bio: z.string().max(500),
        tg: z
          .string()
          .regex(/^\d{1,20}$/)
          .optional(),
        active: z.boolean().default(true),
      })
      .parse(b);
    if (p.id)
      await q(
        s`update masters set name=${p.name},bio=${p.bio},active=${p.active} where id=${p.id}`,
      );
    else await q(s`insert into masters(name,bio) values(${p.name},${p.bio})`);
    if (p.tg && p.id) {
      const [user] = await q(
        s`update users set role='master' where tg=${p.tg} and role!='admin' returning id`,
      );
      check(user, "Пользователь не найден", 400);
      check(
        (
          await q(
            s`update masters set uid=${user.id} where id=${p.id} returning id`,
          )
        ).length,
      );
    }
    return;
  }
  if (a === "offer") {
    const p = z
      .object({
        id: id.optional(),
        mid: id,
        title: name,
        icon: z.enum(icons).default("auto"),
        price: numeric.pipe(z.number().int().min(0).max(1000000)),
        minutes: positive(720),
        gap: minute,
        active: z.boolean().default(true),
      })
      .parse(b);
    if (p.id)
      await q(
        s`update offers set icon=${p.icon},title=${p.title},price=${p.price},minutes=${p.minutes},gap=${p.gap},active=${p.active} where id=${p.id} and mid=${p.mid}`,
      );
    else
      await q(
        s`insert into offers(mid,title,price,minutes,gap,icon) values(${p.mid},${p.title},${p.price},${p.minutes},${p.gap},${p.icon})`,
      );
    return;
  }
  if (a === "remove") {
    await q(s`delete from works where id=${id.parse(b)}`);
    return;
  }
  throw new Fault("Неизвестная операция");
}
function clock(x: number) {
  return Math.floor(x / 60) + ":" + String(x % 60).padStart(2, "0");
}
