import { z } from "zod";
import { after } from "next/server";
import { deliver } from "../../delivery";
import { salonHours } from "../../hours";
import type { Data } from "../shared";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { sql as s } from "drizzle-orm";
import { actor, run, staff, zone } from "../../db";
import Studio from "../studio";
import Desk from "../desk";
import { TelegramSetup } from "../telegram-settings";
import Link from "next/link";
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<Record<string,string|undefined>>; params: Promise<{ path?: string[] }> };
export async function generateMetadata({ params }: Props) {
  const [brand] = process.env.DATABASE_URL
    ? await run(s`select name,hero_text,hero_image from branding`)
    : [];
  const title = String(brand?.name || "Студия красоты");
  const description = String(brand?.hero_text || "Услуги мастеров и онлайн-запись.");
  const base = process.env.PUBLIC_SITE_URL || process.env.APP_URL;
  return {
    title,
    description,
    openGraph: {
      title, description, locale: "ru_RU", type: "website",
      images: base && brand?.hero_image && process.env.DB_MEDIA === "true"
        ? [base + "/api/media/" + brand.hero_image] : undefined,
    },
    robots: {
      index: !["admin", "profile", "booking", "setup"].includes(
        (await params).path?.[0] || "",
      ),
    },
  };
}
export default async function Page({ params, searchParams }: Props) {
  const page = (await params).path?.join("/") || "";
  if (page === "setup") {
    const [state] = process.env.DATABASE_URL
      ? await run(
          s`select exists(select from users u join admin_ids a on a.tg=u.tg) present`,
        )
      : [];
    return state?.present ? (
      <main className="wrap narrow">
        <article>
          <h2>Настройка завершена</h2>
          <p>Откройте /admin для управления.</p>
        </article>
      </main>
    ) : (
      <main className="wrap narrow">
        <article>
          <h2>Первичная настройка</h2>
          <TelegramSetup initial />
        </article>
      </main>
    );
  }
  if (
    ![
      "",
      "masters",
      "portfolio",
      "services",
      "contacts",
      "booking",
      "profile",
      "profile/appointments",
      "admin",
    ].includes(page) &&
    !/^masters\/\d+$/.test(page)
  )
    notFound();
  const admin = page === "admin",
    profile = page.startsWith("profile");
  const cookie = (await cookies()).get("sid")?.value;
  const u = cookie ? await actor(run, cookie) : null;
  if (admin && u && !staff(u)) return (
    <main className="wrap narrow">
      <article className="stack">
        <h2>Нет доступа к админке</h2>
        <p>Вы вошли с Telegram ID <b>{u.tg || "не указан"}</b>. Этот аккаунт не имеет доступа администратора.</p>
        <p>Проверьте ID в настройках Telegram у действующего администратора или смените аккаунт.</p>
        <Link className="btn" href="/profile">Перейти в профиль</Link>
      </article>
    </main>
  );
  const full = admin && u?.role === "admin";
  const execute = process.env.DATABASE_URL ? run : async () => [];
  const masters = await execute(
    s`select id,name,bio,photo,opens,closes,days,active,window_mode,pause_start,pause_end from masters where active or ${!!full} order by id`,
  );
  const offers = await execute(
    s`select o.* from offers o left join masters m on m.id=o.mid where o.active and m.active or ${!!full} order by o.id`,
  );
  const works = await execute(
    s`select w.* from works w left join masters m on m.id=w.mid where w.mid is null or m.active or ${!!full} order by w.id desc`,
  );
  if (
    page.includes("masters/") &&
    !masters.some((m) => String(m.id) === page.split("/")[1])
  )
    notFound();
  const query = await searchParams;
  const number = (v?:string) => v && /^\d{1,9}$/.test(v) ? Number(v) : 0;
  const day = z.iso.date().safeParse(query.day).data ?? null;
  const focus = number(query.visit);
  const history = number(query.history);
  const canceledPage = number(query.canceled);
  const notifications = number(query.notifications);
  const client = full ? number(query.client) : 0;
  if (admin && u) after(deliver);
  const visits =
    u && (admin || profile)
      ? await run(
          admin ? s`select v.*,c.name,c.phone from visits v left join users c on v.uid=c.id
          where (${!!full} or v.mid=${u.mid}) and (
            (v.status in ('new','confirmed') and v.end_at>now()) or v.id=${focus}
            or (v.start_at at time zone ${zone})::date between
            coalesce(${day}::date,(now() at time zone ${zone})::date) and
            coalesce(${day}::date,(now() at time zone ${zone})::date)+29)
          order by v.start_at` :
          s`select * from visits where uid=${u.id} and status in ('new','confirmed') and end_at>now()
          union all (select * from visits where uid=${u.id} and status!='cancel' and (status='done' or end_at<=now()) order by start_at desc,id desc limit 51 offset ${history*50})
          union all (select * from visits where uid=${u.id} and status='cancel' order by start_at desc,id desc limit 51 offset ${canceledPage*50})`,
        )
      : [];
  const alerts =
    admin && u
      ? await run(
          s`select a.*,seen.uid is null unread,count(*) filter(where seen.uid is null) over() total_unread from alerts a left join seen on aid=a.id and seen.uid=${u.id} where ${!!full} or a.mid=${u.mid} order by a.created desc,a.id desc limit 51 offset ${notifications*50}`,
        )
      : [];
  const clients = full
    ? await run(
        s`select u.id,u.name,u.phone,u.notes,count(*) filter(where status='cancel') canceled,coalesce(sum(price) filter(where status='done'),0) total from users u join visits v on v.uid=u.id group by u.id order by u.name`,
      )
    : [];
  const clientVisits = client ? await run(s`select id,title,status,start_at from visits where uid=${client} order by start_at desc,id desc limit 51 offset ${history*50}`) : [];
  const shifts =
    admin && u
      ? await run(
          s`select mid,day::text as "day",opens,closes,offday from shifts where ${!!full} or mid=${u.mid}`,
        )
      : [];
  const windows = admin && u
    ? await run(
        s`select mid,day::text as "day",array_agg(minute order by minute) times from booking_windows where ${!!full} or mid=${u.mid} group by mid,day order by day`,
      )
    : [];
  const [policy] = await execute(
    s`select extract(epoch from now())*1000 as millis,horizon,from_day::text as start,to_day::text as finish from policy`,
  );
  const [adminState] = await execute(
    s`select exists(select from admin_ids) present, exists(select from users join admin_ids using(tg)) and exists(select from offers o join masters m on o.mid=m.id where m.active and o.active and o.price is not null and o.minutes>0 and (not m.window_mode or exists(select from booking_windows w where w.mid=m.id and w.day>=current_date))) ready`,
  );
  const inquiry = process.env.BOOKING_HANDLE && !adminState?.ready && page === "booking";
  const publicWindows = inquiry ? await execute(s`select w.mid,w.day::text as day,array_agg(w.minute order by w.minute) times from booking_windows w join masters m on m.id=w.mid where m.active and m.window_mode and w.day >= (now() at time zone ${zone})::date and not exists(select from visits v where v.mid=w.mid and v.status!='cancel' and (w.day+w.minute*interval '1 minute') at time zone ${zone} >= v.start_at and (w.day+w.minute*interval '1 minute') at time zone ${zone} < v.end_at) group by w.mid,w.day order by w.day`) : [];
  const adminIds = full
    ? await execute(s`select a.tg,exists(select from users u where u.tg=a.tg) as registered from admin_ids a order by a.tg`)
    : [];
  const [bot] = full
    ? await execute(s`select bot_name from telegram_settings`)
    : [];
  const [branding] = await execute(
    s`select name,logo,hero_title,hero_accent,hero_text,hero_image from branding`,
  );
  const [contact] = await execute(
    s`select address,phone,email,map_url,map_widget,social_links from contacts`,
  );
  const exceptions = ["contacts", "booking", "admin"].includes(page)
    ? await execute(
        s`select mid,day::text as "day",opens,closes,offday from shifts where day >= (now() at time zone ${zone})::date`,
      )
    : [];
  const hours = salonHours(
    masters as Data["masters"],
    exceptions as Data["shifts"],
  );
  const data = JSON.parse(
    JSON.stringify({
      configured: !!adminState?.present,
      bookingReady: !!adminState?.ready,
      bookingContact: /^\w{5,32}$/.test(process.env.BOOKING_HANDLE || "") ? "https://t.me/" + process.env.BOOKING_HANDLE : undefined,
      telegram: full
        ? {
            name: bot?.bot_name || process.env.BOT_NAME || "",
            admins: adminIds.length ? adminIds.map((a) => String(a.tg)) : [],
            registeredAdmins: adminIds.filter((a) => a.registered).map((a) => String(a.tg)),
            encryptionReady: /^[a-f0-9]{64}$/i.test(
              process.env.CONFIG_ENCRYPTION_KEY || "",
            ),
          }
        : undefined,
      branding: branding ?? {
        name: "Лазурь",
        logo: null,
        hero_image: null,
        hero_title: "Время",
        hero_accent: "для себя",
        hero_text:
          "Маникюр, стрижки и укладки в уютной студии. Выбирайте мастера и удобное время онлайн.",
      },
      page,
      now: Number(policy?.millis ?? 0),
      policy,
      shifts,
      windows: inquiry ? publicWindows : windows,
      flexible: inquiry && process.env.BOOKING_HANDLE === 'Looyt' ? ['2027-01-03','2027-01-12'] : [],
      masters,
      offers,
      works,
      visits,
      alerts,
      clients, clientVisits, client, history, canceledPage, notifications, day,
      user: u && {
        id: u.id,
        name: u.name,
        telegramId: u.tg,
        role: u.role,
        mid: u.mid,
        admin: u.role === "admin",
      },
      zone,
      media: process.env.LOCAL_MEDIA_DIR || process.env.DB_MEDIA === "true"
        ? "/api/media/"
        : process.env.MEDIA_URL || "",
      map_url: contact?.map_url || "",
      social_links: Array.isArray(contact?.social_links) ? contact.social_links as string[] : [],
      map_widget: contact?.map_widget || "",
      address: contact?.address ?? process.env.ADDRESS,
      phone: contact?.phone ?? process.env.PHONE,
      email: contact?.email ?? process.env.CONTACT_EMAIL,
      hours,
    }),
  );
  return admin && u ? <Desk key={focus} data={data} /> : <Studio data={data} />;
}
