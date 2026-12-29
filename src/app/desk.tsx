"use client";
import { useState, FormEvent } from "react";
import { Theme, presetGpnDefault } from "@consta/uikit/Theme";
import { Badge } from "@consta/uikit/Badge";
import {
  Data,
  Visit,
  Booking,
  api,
  clock,
  stamp,
  price,
  dateOf,
  add,
  statuses,
} from "./shared";
const tabs = [
  "Расписание",
  "Записать",
  "График",
  "Уведомления",
  "Мастера",
  "Услуги",
  "Клиенты",
];
export default function Desk({ data: d }: { data: Data }) {
  const u = d.user!,
    team = d.masters.filter((m) => u.admin || m.id === u.mid);
  const [tab, T] = useState(0),
    [date, D] = useState(dateOf(new Date(), d.zone)),
    [span, S] = useState(1),
    [move, M] = useState<Visit>(),
    [msg, E] = useState(""),
    [busy, B] = useState(false);
  const count = d.alerts.filter((a) => a.unread).length;
  const days = Array.from({ length: span }, (_, i) => add(date, i));
  async function send(a: string, b?: unknown) {
    if (busy) return;
    B(true);
    E("");
    try {
      await api(a, b);
      if (a === "logout") location.reload();
      else location.reload();
    } catch (err) {
      E(String(err));
      B(false);
    }
  }
  function submit(a: string, extra: object = {}) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget),
        p = Object.fromEntries(fd);
      if (!p.tg) delete p.tg;
      send(
        a,
        a === "upload"
          ? fd
          : {
              ...p,
              ...extra,
              days: fd.getAll("days"),
              active: !fd.has("hidden"),
            },
      );
    };
  }
  const select = (
    <select aria-label="Мастер" name="mid" required>
      {team.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
  const save = (
    <button className="btn small" disabled={busy}>
      Сохранить
    </button>
  );
  return (
    <Theme preset={presetGpnDefault}>
      <main className="wrap desk">
        <div className="bar">
          <h3>Лазурь / {u.name}</h3>
          <button onClick={() => send("logout")}>Выйти</button>
        </div>
        <div className="row">
          {tabs.slice(0, u.admin ? 7 : 4).map((t, i) => (
            <button
              className={tab === i ? "btn small" : "btn small soft"}
              key={t}
              onClick={() => {
                T(i);
                M(undefined);
                E("");
              }}
            >
              {t}
              {i === 3 && count > 0 ? " · " + count : ""}
            </button>
          ))}
          <button onClick={() => location.reload()}>Обновить</button>
        </div>
        <h2>{move ? "Перенос записи" : tabs[tab]}</h2>
        <p role="alert">{msg}</p>
        {tab === 0 && (
          <>
            <div className="row">
              <input
                aria-label="Дата"
                type="date"
                value={date}
                onChange={(e) => D(e.target.value || date)}
              />
              {[1, 7, 30].map((n, i) => (
                <button
                  key={n}
                  className={span === n ? "btn small" : "btn small soft"}
                  onClick={() => S(n)}
                >
                  {["День", "Неделя", "30 дней"][i]}
                </button>
              ))}
              <button onClick={() => D(add(date, -span))}>Назад</button>
              <button onClick={() => D(add(date, span))}>Вперёд</button>
            </div>
            {days.map((day) => (
              <section key={day}>
                <b>
                  {new Date(day).toLocaleDateString("ru", {
                    timeZone: "UTC",
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </b>
                <div className="grid2">
                  {team.map((m) => (
                    <article key={m.id}>
                      <h3>{m.name}</h3>
                      <p>
                        {m.days.includes(new Date(day).getUTCDay() || 7)
                          ? clock(m.opens) + " – " + clock(m.closes)
                          : "Выходной"}
                      </p>
                      {d.visits
                        .filter(
                          (v) =>
                            v.mid === m.id &&
                            dateOf(new Date(v.start_at), d.zone) === day,
                        )
                        .map((v) => (
                          <div className="entry" key={v.id}>
                            <Badge
                              label={statuses[v.status]}
                              status={
                                v.status === "cancel"
                                  ? "error"
                                  : v.status === "done"
                                    ? "success"
                                    : "normal"
                              }
                            />
                            <b>
                              {stamp(v.start_at, d.zone)} · {v.title}
                            </b>
                            <span>
                              {v.name} {v.phone}
                            </span>
                            {!["cancel", "done"].includes(v.status) && (
                              <div className="row">
                                {v.status === "new" && (
                                  <button
                                    onClick={() =>
                                      send("status", {
                                        id: v.id,
                                        status: "confirmed",
                                      })
                                    }
                                  >
                                    Подтвердить
                                  </button>
                                )}
                                {v.oid && (
                                  <>
                                    <button
                                      onClick={() => {
                                        M(v);
                                        T(1);
                                      }}
                                    >
                                      Перенести
                                    </button>
                                    <button
                                      onClick={() =>
                                        send("status", {
                                          id: v.id,
                                          status: "done",
                                        })
                                      }
                                    >
                                      Завершить
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() =>
                                    confirm("Отменить?") &&
                                    send("status", {
                                      id: v.id,
                                      status: "cancel",
                                    })
                                  }
                                >
                                  Отменить
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
        {tab === 1 && (
          <article>
            <Booking
              d={{
                ...d,
                masters: team,
                offers: d.offers.filter((o) => u.admin || o.mid === u.mid),
              }}
              move={move}
            />
          </article>
        )}
        {tab === 2 &&
          team.map((m) => (
            <article key={m.id}>
              <h3>{m.name}</h3>
              <form className="row" onSubmit={submit("hours", { mid: m.id })}>
                {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day, i) => (
                  <label key={day}>
                    {day}
                    <input
                      type="checkbox"
                      name="days"
                      value={i + 1}
                      defaultChecked={m.days.includes(i + 1)}
                    />
                  </label>
                ))}
                {["opens", "closes"].map((k, i) => (
                  <label key={k}>
                    {i ? "До" : "С"}
                    <select name={k} defaultValue={i ? m.closes : m.opens}>
                      {Array.from({ length: i ? 97 : 96 }, (_, n) => (
                        <option value={n * 15} key={n}>
                          {clock(n * 15)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {save}
              </form>
              <form className="row" onSubmit={submit("block", { mid: m.id })}>
                <b>Перерыв</b>
                <input type="date" name="date" required defaultValue={date} />
                {["x", "to"].map((k, i) => (
                  <label key={k}>
                    {i ? "До" : "С"}
                    <select name={k} defaultValue={i ? 840 : 780}>
                      {Array.from({ length: i ? 97 : 96 }, (_, n) => (
                        <option value={n * 15} key={n}>
                          {clock(n * 15)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {save}
              </form>
            </article>
          ))}
        {tab === 3 && (
          <>
            <button onClick={() => send("read")}>Прочитать все</button>
            {d.alerts.map((a) => (
              <p key={a.id}>
                {a.unread ? "● " : ""}
                {a.body}
              </p>
            ))}
          </>
        )}
        {tab === 4 &&
          [...team, null].map((m) => (
            <article key={m?.id || 0}>
              <h3>{m?.name || "Добавить мастера"}</h3>
              <form className="row" onSubmit={submit("master", { id: m?.id })}>
                <input
                  name="name"
                  placeholder="Имя"
                  defaultValue={m?.name}
                  required
                />
                <textarea
                  name="bio"
                  placeholder="О мастере"
                  defaultValue={m?.bio}
                />
                {m && (
                  <>
                    <input name="tg" placeholder="Новый Telegram ID" />
                    <label>
                      Скрыть
                      <input
                        name="hidden"
                        type="checkbox"
                        defaultChecked={!m.active}
                      />
                    </label>
                  </>
                )}
                {save}
              </form>
              {m && (
                <>
                  <form onSubmit={submit("upload")} className="row">
                    <input type="hidden" name="mid" value={m.id} />
                    <select name="kind">
                      <option value="photo">Портрет</option>
                      <option value="work">Работа</option>
                    </select>
                    <input
                      name="file"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      required
                    />
                    {save}
                  </form>
                  <div className="row">
                    {d.works
                      .filter((w) => w.mid === m.id)
                      .map((w) => (
                        <button
                          key={w.id}
                          onClick={() =>
                            confirm("Убрать из портфолио?") &&
                            send("remove", w.id)
                          }
                        >
                          <img width={100} src={d.media + w.key} alt="Работа" />
                          Убрать
                        </button>
                      ))}
                  </div>
                </>
              )}
            </article>
          ))}
        {tab === 5 &&
          [...d.offers, null].map((o) => (
            <article key={o?.id || 0}>
              <h3>
                {o ? team.find((m) => m.id === o.mid)?.name : "Добавить услугу"}
              </h3>
              <form
                className="row"
                onSubmit={submit("offer", o ? { id: o.id, mid: o.mid } : {})}
              >
                {!o && select}
                <input
                  name="title"
                  placeholder="Услуга"
                  defaultValue={o?.title}
                  required
                />
                <label>
                  Цена ₽
                  <input
                    type="number"
                    name="price"
                    defaultValue={o?.price}
                    required
                  />
                </label>
                <label>
                  Минуты
                  <input
                    type="number"
                    name="minutes"
                    defaultValue={o?.minutes || 60}
                    required
                  />
                </label>
                <label>
                  Запас, мин
                  <input
                    type="number"
                    name="gap"
                    step="15"
                    defaultValue={o?.gap || 0}
                    required
                  />
                </label>
                <label>
                  Скрыть
                  <input
                    name="hidden"
                    type="checkbox"
                    defaultChecked={o ? !o.active : false}
                  />
                </label>
                {save}
              </form>
            </article>
          ))}
        {tab === 6 &&
          d.clients.map((c) => {
            const vs = d.visits.filter((v) => v.uid === c.id);
            return (
              <article key={c.id}>
                <h3>
                  {c.name} {c.phone}
                </h3>
                <p>
                  Отменено: {vs.filter((v) => v.status === "cancel").length} ·
                  Оплаченные услуги по статусу «Завершена»:{" "}
                  {price(
                    vs.reduce(
                      (n, v) => n + (v.status === "done" ? v.price : 0),
                      0,
                    ),
                  )}
                </p>
                {vs.map((v) => (
                  <p key={v.id}>
                    {stamp(v.start_at, d.zone)} · {v.title} ·{" "}
                    {statuses[v.status]}
                  </p>
                ))}
                <form onSubmit={submit("note", { id: c.id })}>
                  <textarea
                    name="notes"
                    placeholder="Комментарий"
                    defaultValue={c.notes}
                  />
                  {save}
                </form>
              </article>
            );
          })}
      </main>
    </Theme>
  );
}
