"use client";
import { PhoneInput } from "./inputs";
import { useSearchParams } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { CalendarDays, ArrowRight, Send } from "lucide-react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
export type Master = {
  pause_start: number | null;
  pause_end: number | null;
  id: number;
  name: string;
  bio: string;
  photo: string;
  opens: number;
  closes: number;
  days: number[];
  active: boolean;
  window_mode?: boolean;
};
export type Offer = {
  icon?: import("../icons").IconKey | null;
  id: number;
  mid: number | null;
  title: string;
  minutes: number;
  price: number;
  gap: number;
  active: boolean;
};
export type Visit = Offer & {
  master_name?: string | null;
  oid: number;
  uid: number;
  name: string;
  phone: string;
  start_at: string;
  end_at: string;
  status: string;
};
export type Data = {
  branding: {
    name: string;
    logo: string | null;
    hero_title: string;
    hero_accent: string;
    hero_text: string;
    hero_image: string | null;
  };
  telegram?: { name: string; admins: string[]; registeredAdmins: string[]; encryptionReady: boolean };
  configured?: boolean;
  page: string;
  now: number;
  masters: Master[];
  offers: Offer[];
  works: { id: number; mid: number | null; key: string }[];
  flexible?: string[];
  bookingContact?: string; bookingReady?: boolean;
  visits: Visit[];
  user?: { id: number; name: string; telegramId: string | null; role: string; admin: boolean; mid: number };
  history:number; canceledPage:number; notifications:number; day:string|null; client:number; clientVisits: Visit[];
  clients: { total:string; canceled:string; id: number; name: string; phone: string; notes: string }[];
  shifts: {
    mid: number;
    day: string;
    opens: number;
    closes: number;
    offday: boolean;
  }[];
  windows?: { mid: number; day: string; times: number[] }[];
  policy: { horizon: number; start: string | null; finish: string | null };
  alerts: { total_unread:string;
    mid: number;
    created: string;
    id: number;
    body: string;
    unread: boolean;
    visit_id?: number | null;
  }[];
  zone: string;
  media: string;
  address: string;
  email?: string;
  map_url?: string;
  map_widget?: string;
  social_links?: string[];
  hours?: string;
  phone: string;
};
export const mediaUrl = (base: string, key: string) =>
  key.startsWith("/") ? key : base + key;
export const statuses: Record<string, string> = {
  new: "Новая",
  confirmed: "Подтверждена",
  done: "Завершена",
  cancel: "Отменена",
  block: "Перерыв",
};
export const price = (n: number) => n.toLocaleString("ru") + " ₽";
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const dateOf = (d: Date, z: string) =>
  d.toLocaleDateString("sv-SE", { timeZone: z });
export const stamp = (t: string, z: string) =>
  new Date(t).toLocaleString("ru", {
    timeZone: z,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
  });
export const add = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export async function api(action: string, data?: unknown) {
  const upload = data instanceof FormData;
  const r = await fetch("/api", {
    method: "POST",
    headers: {
      "x-lazur": "1",
      ...(!upload ? { "Content-Type": "application/json" } : {}),
    },
    body: upload ? data : JSON.stringify({ action, data }),
  });
  const body = await r.json();
  if (!r.ok) throw Error(body.error || "Ошибка соединения");
  return body;
}
const button = cva("btn", { variants: { secondary: { true: "soft" } } });
export function Book({
  href = "/booking",
  secondary = false,
  label = "Записаться",
}: {
  href?: string;
  secondary?: boolean;
  label?: string;
}) {
  return (
    <Slot className={button({ secondary })}>
      <a href={href}>
        {label}
        <ArrowRight size={19} />
      </a>
    </Slot>
  );
}
export function Login() {
  const [url, set] = useState(""),
    [msg, say] = useState("");
  useEffect(() => {
    if (!url) return;
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const r = await api("finish");
        if (!active) return;
        if (r.ok) location.reload();
        else timer = setTimeout(poll, 2600);
      } catch (e) {
        if (active) {
          set("");
          say(String(e));
        }
      }
    }
    timer = setTimeout(poll, 2500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url]);
  return (
    <div className="stack">
      {url ? (
        <>
          <a className="btn" target="_blank" rel="noreferrer" href={url}>
            Открыть Telegram <Send size={18} />
          </a>
          <p>Нажмите «Начать», подтвердите вход и вернитесь на эту страницу.</p>
        </>
      ) : (
        <button
          className="btn"
          onClick={async () => {
            try {
              set((await api("start")).url);
              say("");
            } catch (e) {
              say(String(e));
            }
          }}
        >
          <Send size={18} />
          Войти через Telegram
        </button>
      )}
      <p role="status">{msg}</p>
    </div>
  );
}
export function Booking({ d, move }: { d: Data; move?: Visit }) {
  const admin = d.page === "admin";
  const today = dateOf(new Date(d.now), d.zone);
  const minDay =
    d.policy?.start && d.policy.start > today ? d.policy.start : today;
  const horizon = add(today, d.policy?.horizon ?? 90);
  const maxDay =
    d.policy?.finish && d.policy.finish < horizon ? d.policy.finish : horizon;
  const params = useSearchParams(),
    o = d.offers.find((v) => v.id === Number(params.get("o"))),
    day = params.get("date");
  const [mid, M] = useState(move?.mid || o?.mid || Number(params.get("m"))),
    [oid, O] = useState(move?.oid || o?.id || 0),
    [date, D] = useState(
      day && day.length === 10 && Number.isFinite(Date.parse(day)) && day >= minDay && day <= maxDay
        ? day
        : minDay,
    ),
    [month, F] = useState((day && day >= minDay && day <= maxDay ? day : minDay).slice(0, 7) + "-01"),
    [dayList, L] = useState<{ key: string; days: string[] } | null>(null),
    [x, X] = useState(Number(params.get("x") ?? -1)),
    [slots, S] = useState<number[] | null>(null),
    [msg, E] = useState(""),
    [busy, B] = useState(false),
    [ok, K] = useState(false),
    [rev, R] = useState(0);
  const request = useRef("");
  const offer = d.offers.find((o) => o.id === oid),
    master = d.masters.find((m) => m.id === mid);
  const dayKey = oid + ":" + month + ":" + (move?.id || 0) + ":" + rev;
  const availableDays = dayList?.key === dayKey ? dayList.days : null;
  useEffect(() => {
    if (!oid) return;
    let active = true;
    api("days", { oid, month, move: move?.id })
      .then((days) => { if (active) L({ key: dayKey, days }); })
      .catch((e) => { if (active) E(String(e)); });
    return () => { active = false; };
  }, [oid, month, move?.id, rev, dayKey]);
  useEffect(() => {
    if (!oid || !date || dayList?.key !== dayKey || !dayList.days.includes(date)) return;
    let active = true;
    api("slots", { oid, date, move: move?.id })
      .then((v) => {
        if (active) S(v);
      })
      .catch((e) => {
        if (active) E(String(e));
      });
    return () => {
      active = false;
    };
  }, [oid, date, rev, move?.id, dayList, dayKey]);
  function change(m: number, o: number, day = date, time = -1) {
    M(m);
    O(o);
    D(day);
    X(time);
    E("");
    request.current = "";
    if (time < 0) S(null);
    if (!admin && !move)
      history.replaceState(null, "", `?m=${m}&o=${o}&date=${day}&x=${time}`);
  }
  if (minDay > maxDay) return <p>Онлайн-запись временно закрыта</p>;
  if (move && !offer)
    return <p>Услуга недоступна для переноса. Свяжитесь со студией.</p>;
  if (ok)
    return (
      <article>
        <h2>Вы записаны</h2>
        <p>
          {offer?.title} · {master?.name} · {date} в {clock(x)}
        </p>
        <Book href="/profile/appointments" label="Мои записи" />
      </article>
    );
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!d.user || busy) return;
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        B(true);
        request.current ||= crypto.randomUUID();
        try {
          await api(move ? "move" : "book", {
            ...fields,
            id: move?.id,
            oid,
            date,
            x,
            request: request.current,
          });
          if (admin || move) location.reload();
          else K(true);
        } catch (err) {
          E(String(err));
          S(null);
          X(-1);
          R((v) => v + 1);
        } finally {
          B(false);
        }
      }}
    >
      <div className="grid2">
        <label>
          Мастер
          <select
            disabled={!!move}
            value={mid}
            onChange={(e) => change(+e.target.value, 0)}
          >
            <option value={0}>Все мастера</option>
            {d.masters
              .filter((m) => m.active)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Услуга
          <select
            disabled={!!move}
            value={oid}
            onChange={(e) => {
              const o = d.offers.find((v) => v.id === +e.target.value);
              change(o?.mid || mid, o?.id || 0);
            }}
          >
            <option value={0}>Выберите услугу</option>
            {d.offers
              .filter(
                (o) => o.active && o.price != null && o.minutes > 0 && o.mid !== null && (!mid || o.mid === mid),
              )
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title} · {price(o.price)}{" "}
                  {!mid && d.masters.find((m) => m.id === o.mid)?.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      {offer && (
        <>
          <BookingCalendar month={month} min={minDay} max={maxDay} selected={date}
            days={availableDays} onMonth={(next) => {
              F(next); D(""); X(-1); S(null);
            }} onSelect={(next) => change(mid, oid, next)} />
          {availableDays?.includes(date) && <>
          <b>Свободное время · {d.zone}</b>
          <div className="row">
            {slots === null
              ? "Выберите дату"
              : slots.length
                ? slots.map((t) => (
                    <button
                      type="button"
                      className={x === t ? "btn" : "btn soft"}
                      key={t}
                      onClick={() => change(mid, oid, date, t)}
                    >
                      {clock(t)}
                    </button>
                  ))
                : "Свободных окон нет, выберите другую дату"}
          </div>
          {slots?.includes(x) && (
            <>
              <div className="row">
                <CalendarDays />
                {master?.name} · {clock(x)} · {offer.minutes} мин{" "}
                <b>{price(move?.price ?? offer.price)}</b>
              </div>
              {admin && !move && (
                <>
                  <input
                    aria-label="Имя клиента"
                    name="guest"
                    placeholder="Имя клиента"
                    required
                  />
                  <PhoneInput name="phone" aria-label="Телефон" required />
                </>
              )}
              {d.user ? (
                <button disabled={busy} className="btn">
                  {move ? "Перенести запись" : "Подтвердить запись"}
                </button>
              ) : (
                <Login />
              )}
            </>
          )}
          </>}
        </>
      )}
      <p role="alert">{msg}</p>
    </form>
  );
}

function monthOffset(month: string, offset: number) {
  const date = new Date(month + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}
export function BookingCalendar({ month, min, max, selected, days, onMonth, onSelect }: {
  month: string; min: string; max: string; selected: string;
  days: string[] | null; onMonth: (month: string) => void; onSelect: (date: string) => void;
}) {
  const start = new Date(month + "T00:00:00Z");
  const offset = (start.getUTCDay() + 6) % 7;
  const next = monthOffset(month, 1);
  const previous = monthOffset(month, -1);
  const count = Math.round((Date.parse(next) - Date.parse(month)) / 86400000);
  const label = new Intl.DateTimeFormat("ru", {month: "long", year: "numeric", timeZone: "UTC"}).format(start);
  return (
    <div className="bookingCalendar">
      <div className="bar">
        <button type="button" aria-label="Предыдущий месяц" disabled={previous.slice(0, 7) < min.slice(0, 7)}
          onClick={() => onMonth(previous)}>‹</button>
        <b>{label}</b>
        <button type="button" aria-label="Следующий месяц" disabled={next.slice(0, 7) > max.slice(0, 7)}
          onClick={() => onMonth(next)}>›</button>
      </div>
      <div className="calendarGrid">
        {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => <span key={day}>{day}</span>)}
        {Array.from({length: offset}, (_, i) => <span key={"blank" + i} />)}
        {Array.from({length: count}, (_, i) => {
          const date = month.slice(0, 8) + String(i + 1).padStart(2, "0");
          const active = !!days?.includes(date) && date >= min && date <= max;
          return <button type="button" key={date} disabled={!active} aria-label={date}
            aria-pressed={selected === date && active} onClick={() => onSelect(date)}>{i + 1}</button>;
        })}
      </div>
      <p>{days === null ? "Проверяем доступные даты…" : days.length ? "Выберите подсвеченную дату" : "В этом месяце свободных окон нет"}</p>
    </div>
  );
}
