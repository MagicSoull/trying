"use client";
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
  telegram?: { name: string; admins: string[]; encryptionReady: boolean };
  configured?: boolean;
  page: string;
  now: number;
  masters: Master[];
  offers: Offer[];
  works: { id: number; mid: number | null; key: string }[];
  visits: Visit[];
  user?: { id: number; name: string; admin: boolean; mid: number };
  clients: { id: number; name: string; phone: string; notes: string }[];
  shifts: {
    mid: number;
    day: string;
    opens: number;
    closes: number;
    offday: boolean;
  }[];
  policy: { horizon: number; start: string | null; finish: string | null };
  alerts: {
    mid: number;
    created: string;
    id: number;
    body: string;
    unread: boolean;
  }[];
  zone: string;
  media: string;
  address: string;
  email?: string;
  map_url?: string;
  map_widget?: string;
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
      day && day.length === 10 && Number.isFinite(Date.parse(day))
        ? day
        : minDay,
    ),
    [x, X] = useState(Number(params.get("x") ?? -1)),
    [slots, S] = useState<number[] | null>(null),
    [msg, E] = useState(""),
    [busy, B] = useState(false),
    [ok, K] = useState(false),
    [rev, R] = useState(0);
  const request = useRef("");
  const offer = d.offers.find((o) => o.id === oid),
    master = d.masters.find((m) => m.id === mid);
  useEffect(() => {
    if (!oid || !date) return;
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
  }, [oid, date, rev, move?.id]);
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
                (o) => o.active && o.mid !== null && (!mid || o.mid === mid),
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
          <label>
            Дата визита
            <input
              type="date"
              min={minDay}
              max={maxDay}
              value={date}
              onChange={(e) => change(mid, oid, e.target.value)}
            />
          </label>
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
                  <input
                    name="phone"
                    aria-label="Телефон"
                    placeholder="Телефон"
                    required
                  />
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
        </>
      )}
      <p role="alert">{msg}</p>
    </form>
  );
}
