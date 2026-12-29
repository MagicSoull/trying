"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { BookingCalendar, clock, dateOf, type Data } from "./shared";

export function Inquiry({ d }: { d: Data }) {
  const params = useSearchParams();
  const [oid, setOffer] = useState(Number(params.get("o")) || d.offers[0]?.id);
  const [now, setNow] = useState(d.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 30000);
    return () => clearInterval(timer);
  }, []);
  const today = dateOf(new Date(now), d.zone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: d.zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(now))
    .split(":")
    .map(Number);
  const minutes = parts[0] * 60 + parts[1];
  const open = (d.windows || [])
    .map((w) => ({
      ...w,
      times: w.times.filter(
        (x) => w.day > today || (w.day === today && x > minutes),
      ),
    }))
    .filter((w) => w.times.length);
  const days = [
    ...open.map((w) => w.day),
    ...(d.flexible || []).filter((day) => day >= today),
  ].sort();
  const [choice, choose] = useState("");
  const [month, show] = useState("");
  const [time, select] = useState<number | null>(null);
  const shown = month || days[0]?.slice(0, 7) + "-01";
  const day =
    choice || days.find((day) => day.startsWith(shown.slice(0, 7))) || "";
  const flexible = d.flexible?.includes(day);
  const times = open.find((w) => w.day === day)?.times || [];
  const label = day.split("-").reverse().join(".");
  const service = d.offers.find((o) => o.id === oid) || d.offers[0];
  const selected =
    days.includes(day) && (flexible || times.includes(time ?? -1));
  const text =
    "Здравствуйте! Хочу записаться на услугу «" +
    service?.title +
    "» " +
    label +
    (flexible
      ? ". Подскажите, какое время можно выбрать?"
      : " в " + clock(time ?? 0) + ". Это окно ещё свободно?");
  return (
    <div className="stack">
      <label>
        Услуга
        <select
          value={service?.id}
          onChange={(e) => setOffer(Number(e.target.value))}
        >
          {d.offers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
      </label>
      {days.length > 0 ? (
        <>
          <BookingCalendar
            month={shown}
            min={days[0]}
            max={days[days.length - 1]}
            selected={day}
            days={days}
            onMonth={(m) => {
              show(m);
              choose("");
              select(null);
            }}
            onSelect={(v) => {
              choose(v);
              select(null);
            }}
          />
          {days.includes(day) && (
            <>
              <b>{label} · местное время мастера</b>
              {flexible ? (
                <p>Любое время по согласованию с мастером.</p>
              ) : (
                <div className="row">
                  {times.map((x) => (
                    <button
                      type="button"
                      aria-pressed={x === time}
                      className={x === time ? "btn" : "btn soft"}
                      key={x}
                      onClick={() => select(x)}
                    >
                      {clock(x)}
                    </button>
                  ))}
                </div>
              )}
              {d.bookingContact?.endsWith("/swoolyyy") &&
                day.startsWith("2026-12") && (
                  <p>Праздничное окно VIP · уточните доплату у Алисы.</p>
                )}
            </>
          )}
          <p>
            Окна из Telegram-канала. Мастер подтвердит время и стоимость в
            переписке.
          </p>
          {selected && (
            <>
              <b>
                {service?.title} · {label}
                {!flexible && time !== null ? " · " + clock(time) : ""}
              </b>
              <a
                className="btn"
                href={d.bookingContact + "?text=" + encodeURIComponent(text)}
              >
                {flexible ? "Согласовать время" : "Запросить запись"} в Telegram
              </a>
            </>
          )}
        </>
      ) : (
        <>
          <p>Уточните ближайшие даты у мастера.</p>
          <a className="btn" href={d.bookingContact}>
            Написать в Telegram
          </a>
        </>
      )}
    </div>
  );
}
