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
type Props = { params: Promise<{ path?: string[] }> };
export async function generateMetadata({ params }: Props) {
  const [brand] = process.env.DATABASE_URL
    ? await run(s`select name,hero_text from branding`)
    : [];
  return {
    title: String(brand?.name || "Студия красоты"),
    description: String(brand?.hero_text || "Услуги мастеров и онлайн-запись."),
    robots: {
      index: !["admin", "profile", "booking", "setup"].includes(
        (await params).path?.[0] || "",
      ),
    },
  };
}
export default async function Page({ params }: Props) {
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
  const visits =
    u && (admin || profile)
      ? await run(
          s`select v.*,c.name,c.phone from visits v left join users c on v.uid=c.id where ${admin ? (full ? s`true` : s`v.mid=${u.mid}`) : s`v.uid=${u.id}`} order by start_at`,
        )
      : [];
  const alerts =
    admin && u
      ? await run(
          s`select a.*,seen.uid is null unread from alerts a left join seen on aid=a.id and seen.uid=${u.id} where ${!!full} or a.mid=${u.mid} order by a.created desc,a.id desc limit 100`,
        )
      : [];
  const clients = full
    ? await run(
        s`select id,name,phone,notes from users where exists(select from visits where uid=users.id) order by name`,
      )
    : [];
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
    s`select exists(select from admin_ids) present`,
  );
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
      windows,
      masters,
      offers,
      works,
      visits,
      alerts,
      clients,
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
  return admin && u ? <Desk data={data} /> : <Studio data={data} />;
}
