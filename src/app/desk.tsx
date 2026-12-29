"use client";
import { PhoneInput, IntegerInput, DigitsInput } from "./inputs";
import { TelegramSetup } from "./telegram-settings";
import { WindowEditor } from "./window-editor";
import { IconPicker, Portfolio, Rubles } from "./catalog";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Bell, CalendarClock, Plus, X } from "lucide-react";
import { useState, useEffect, FormEvent } from "react";
import { Theme, presetGpnDefault } from "@consta/uikit/Theme";
import { Badge } from "@consta/uikit/Badge";
import {
  Data,
  mediaUrl,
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
  "Контакты",
  "Оформление",
  "Портфолио",
  "Telegram",
  "Окна",
];
export default function Desk({ data: d }: { data: Data }) {
  const u = d.user!,
    team = d.masters.filter((m) => u.admin || m.id === u.mid);
  const router = useRouter();
  const params = useSearchParams();
  const initialVisit = d.visits.find((v) => v.id === Number(params.get("visit")));
  const [filter, pick] = useState(team[0]?.id),
    [success, flash] = useState("");
  function hours(m: Data["masters"][number], day: string) {
    if (m.window_mode) {
      const times = d.windows?.find((w) => w.mid === m.id && w.day === day)?.times || [];
      return times.length ? "Окна: " + times.map(clock).join(", ") : "Окон нет";
    }
    const h = d.shifts.find((s) => s.mid === m.id && s.day === day);
    return (h ? h.offday : !m.days.includes(new Date(day).getUTCDay() || 7))
      ? "Выходной"
      : clock(h?.opens ?? m.opens) + " – " + clock(h?.closes ?? m.closes);
  }
  const [tab, T] = useState(d.client ? 6 : d.notifications ? 3 : 0),
    [socialLinks, setSocialLinks] = useState<string[]>(d.social_links || []),
    [date, setDate] = useState(initialVisit ? dateOf(new Date(initialVisit.start_at), d.zone) : d.day || dateOf(new Date(), d.zone)),
    [selectedVisit, V] = useState(initialVisit?.id || 0),
    [allActive, A] = useState(false),
    [span, S] = useState(1),
    [move, M] = useState<Visit>(),
    [msg, E] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    if (!selectedVisit || tab !== 0 || allActive) return;
    const entry = document.getElementById("visit-" + selectedVisit);
    entry?.scrollIntoView({ behavior: "smooth", block: "center" });
    entry?.focus({ preventScroll: true });
  }, [selectedVisit, tab, date, allActive]);
  function D(value:string){
    setDate(value);
    router.replace("/admin?day="+value,{scroll:false});
  }
  function openVisit(id: number) {
    const visit = d.visits.find((v) => v.id === id);
    if (!visit) { router.push("/admin?visit="+id); return; }
    const target = dateOf(new Date(visit.start_at), d.zone);
    setDate(target);
    S(1); V(id); A(false); T(0); M(undefined);
    router.replace("/admin?visit=" + id + "&day=" + target, { scroll: false });
  }
  const activeVisits = d.visits.filter((v) =>
    ["new", "confirmed"].includes(v.status) && Date.parse(v.end_at) > d.now
  );
  function pause(m: Data["masters"][number], day: string) {
    const h = d.shifts.find((s) => s.mid === m.id && s.day === day);
    if (
      m.pause_start == null ||
      m.pause_end == null ||
      hours(m, day) === "Выходной"
    )
      return "";
    const a = Math.max(m.pause_start, h?.opens ?? m.opens),
      b = Math.min(m.pause_end, h?.closes ?? m.closes);
    return a < b ? clock(a) + " – " + clock(b) : "";
  }
  const count = Number(d.alerts[0]?.total_unread || 0);
  const days = Array.from({ length: span }, (_, i) => add(date, i));
  async function send(a: string, b?: unknown) {
    if (busy) return;
    flash("");
    B(true);
    E("");
    try {
      await api(a, b);
      if (a === "logout") {
        router.replace("/");
        router.refresh();
      }
      else {
        router.refresh();
        B(false);
        flash(a === "block" ? "Перерыв добавлен на " + date : "Сохранено");
      }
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
  const save = (
    <button className="btn small" disabled={busy}>
      Сохранить
    </button>
  );
  return (
    <Theme preset={presetGpnDefault}>
      <main className="wrap desk">
        <div className="bar">
          <h3>
            <Link href="/" className="blue">{d.branding.name} / {u.name}</Link>
          </h3>
          <div className="row">
            <Link href="/" className="btn small soft">На сайт</Link>
            <button onClick={() => send("logout")}>Выйти из аккаунта</button>
          </div>
        </div>
        <div className="row">
          {tabs.slice(0, u.admin ? tabs.length : 4).map((t, i) => (
            <button
              className={tab === i ? "btn small" : "btn small soft"}
              key={t}
              onClick={() => {
                T(i);
                flash("");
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
        {msg && <p role="alert">{msg}</p>}
        {success && (
          <div role="status" className="notice">
            {success}
          </div>
        )}
        {tab === 0 && (
          <>
            <div className="row">
              <button className="btn small soft" onClick={() => A(!allActive)}>
                {allActive ? "К расписанию" : "Все активные записи"} · {activeVisits.length}
              </button>
            </div>
            {allActive ? (
              <div className="stack">
                {!activeVisits.length && <p>Активных записей нет.</p>}
                {activeVisits.map((v) => (
                  <article key={v.id} className="bar">
                    <div><b>{v.title}</b><p>{stamp(v.start_at, d.zone)} · {v.name} · {team.find((m) => m.id === v.mid)?.name || v.master_name}</p></div>
                    <button className="btn small" onClick={() => openVisit(v.id)}>Открыть</button>
                  </article>
                ))}
              </div>
            ) : <>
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
                      <p>{hours(m, day)}</p>
                      {pause(m, day) && (
                        <div className="pill">
                          Ежедневный перерыв · {pause(m, day)}
                        </div>
                      )}
                      {d.visits
                        .filter(
                          (v) =>
                            v.mid === m.id &&
                            (v.oid || v.status === "block") &&
                            dateOf(new Date(v.start_at), d.zone) === day,
                        )
                        .map((v) => (
                          <div className={"entry" + (selectedVisit === v.id ? " selectedEntry" : "")}
                            id={"visit-" + v.id} tabIndex={-1} key={v.id}>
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
                              {stamp(v.start_at, d.zone)} —{" "}
                              {new Date(v.end_at).toLocaleTimeString("ru", {
                                timeZone: d.zone,
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              · {v.title}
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
                                    <button disabled={Date.parse(v.start_at) > d.now} title="Доступно с начала визита"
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
            </>}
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
        {tab === 2 && (
          <>
            <article className="stack">
              <h3>Период онлайн-записи</h3>
              <p>
                Доступны даты в пределах указанного числа дней от сегодня.
                Начало и конец можно дополнительно ограничить.
              </p>
              {u.admin && (
                <form className="row" onSubmit={submit("policy")}>
                  <label>
                    Дней вперёд
                    <IntegerInput
                      min={0}
                      max={365}
                      name="horizon"
                      defaultValue={d.policy.horizon}
                      required
                    />
                  </label>
                  <label>
                    С даты
                    <input
                      type="date"
                      name="from"
                      defaultValue={d.policy.start || ""}
                    />
                  </label>
                  <label>
                    По дату
                    <input
                      type="date"
                      name="to"
                      defaultValue={d.policy.finish || ""}
                    />
                  </label>
                  {save}
                </form>
              )}
              <label>
                Дата смены и перерывов
                <input
                  type="date"
                  value={date}
                  onChange={(e) => D(e.target.value || date)}
                />
              </label>
            </article>
          </>
        )}
        {tab === 2 &&
          team.map((m) => {
            const h = d.shifts.find((s) => s.mid === m.id && s.day === date);
            const breaks = d.visits.filter(
              (v) =>
                v.mid === m.id &&
                v.status === "block" &&
                dateOf(new Date(v.start_at), d.zone) === date,
            );
            return (
              <article key={m.id + date + JSON.stringify(h)}>
                <h3>
                  {m.name} · {hours(m, date)}
                </h3>
                <p>
                  {h ? "Индивидуальная смена" : "По недельному графику"} ·{" "}
                  {date}
                </p>
                <form
                  className="row"
                  onSubmit={submit("shift", { mid: m.id, date })}
                >
                  {["opens", "closes"].map((k, i) => (
                    <label key={k}>
                      {i ? "До" : "С"}
                      <select
                        name={k}
                        defaultValue={
                          i ? (h?.closes ?? m.closes) : (h?.opens ?? m.opens)
                        }
                      >
                        {Array.from({ length: i ? 97 : 96 }, (_, n) => (
                          <option value={n * 15} key={n}>
                            {clock(n * 15)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label>
                    Выходной
                    <input
                      type="checkbox"
                      name="offday"
                      defaultChecked={h?.offday}
                    />
                  </label>
                  <button className="btn small">Сохранить смену</button>
                  {h && (
                    <button
                      type="button"
                      onClick={() => send("reset", { mid: m.id, date })}
                    >
                      Вернуть недельный график
                    </button>
                  )}
                </form>
                <details>
                  <summary>Недельный график</summary>
                  <form
                    className="row"
                    onSubmit={submit("hours", { mid: m.id })}
                  >
                    {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map(
                      (day, i) => (
                        <label key={day}>
                          {day}
                          <input
                            type="checkbox"
                            name="days"
                            value={i + 1}
                            defaultChecked={m.days.includes(i + 1)}
                          />
                        </label>
                      ),
                    )}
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
                </details>
                <form
                  className="row recurring"
                  onSubmit={submit("pause", { mid: m.id })}
                >
                  <div>
                    <b>Каждый рабочий день</b>
                    <p>
                      {m.pause_start == null
                        ? "Не настроен"
                        : clock(m.pause_start) + " – " + clock(m.pause_end!)}
                    </p>
                  </div>
                  {["x", "to"].map((k, i) => (
                    <label key={k}>
                      {i ? "До" : "С"}
                      <select
                        name={k}
                        defaultValue={
                          i ? (m.pause_end ?? 840) : (m.pause_start ?? 780)
                        }
                      >
                        {Array.from({ length: i ? 97 : 96 }, (_, n) => (
                          <option value={n * 15} key={n}>
                            {clock(n * 15)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <button className="btn small" disabled={busy}>
                    Сохранить перерыв
                  </button>
                  {m.pause_start != null && (
                    <button
                      type="button"
                      onClick={() => send("unpause", { mid: m.id })}
                    >
                      Отключить
                    </button>
                  )}
                </form>
                <form
                  className="row"
                  onSubmit={submit("block", { mid: m.id, date })}
                >
                  <b>Разовый перерыв</b>
                  <span>{date}</span>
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
                  <button className="btn small">Добавить перерыв</button>
                </form>
                {breaks.length ? (
                  breaks.map((v) => (
                    <div key={v.id} className="bar notice">
                      <b>
                        Перерыв · {stamp(v.start_at, d.zone)} —{" "}
                        {new Date(v.end_at).toLocaleTimeString("ru", {
                          timeZone: d.zone,
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </b>
                      <button
                        onClick={() =>
                          send("status", { id: v.id, status: "cancel" })
                        }
                      >
                        Убрать
                      </button>
                    </div>
                  ))
                ) : (
                  <p>Разовых перерывов нет</p>
                )}
              </article>
            );
          })}
        {tab === 3 && (
          <>
            <div className="bar">
              <b>Непрочитанных: {count}</b>
              <button onClick={() => send("read")}>Прочитать все</button>
            </div>
            {!d.alerts.length && <p>Пока нет уведомлений</p>}
            {d.alerts.slice(0,50).map((a) => (
              <article key={a.id} className={a.unread ? "notice row" : "row"}>
                {a.unread ? <Bell /> : <CalendarClock />}
                <div>
                  <b>{a.body}</b>
                  <p>
                    {team.find((m) => m.id === a.mid)?.name} ·{" "}
                    {stamp(a.created, d.zone)}
                  </p>
                  {a.visit_id && (
                    <button className="btn small soft" onClick={() => openVisit(a.visit_id!)}>
                      Перейти к записи
                    </button>
                  )}
                </div>
              </article>
            ))}
            <div className="row">
              {d.notifications>0 && <Link href={"/admin?notifications="+(d.notifications-1)}>Новее</Link>}
              {d.alerts.length>50 && <Link href={"/admin?notifications="+(d.notifications+1)}>Старее</Link>}
            </div>
          </>
        )}
        {tab === 4 &&
          [...team, null].map((m) => (
            <article className="masterPanel" key={m?.id || 0}>
              <div className="row">
                {m?.photo && (
                  <img
                    className="portrait"
                    src={mediaUrl(d.media, m.photo)}
                    alt=""
                  />
                )}
                <div>
                  <h3>{m?.name || "Добавить мастера"}</h3>
                  {m && (
                    <p>
                      {m.bio} · {m.active ? "В каталоге" : "Скрыт"}
                    </p>
                  )}
                </div>
              </div>
              <details open={!m}>
                <summary>
                  {m ? "Изменить профиль и работы" : "Новый профиль"}
                </summary>
                <form
                  className="row"
                  onSubmit={submit("master", { id: m?.id, active: true })}
                >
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
                      <DigitsInput name="tg" placeholder="Новый Telegram ID" />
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
                    <Portfolio
                      media={d.media}
                      works={d.works.filter((w) => w.mid === m.id)}
                      remove={(id) => {
                        if (confirm("Убрать работу из портфолио?"))
                          send("remove", id);
                      }}
                    />
                  </>
                )}
                {m && (
                  <div className="stack">
                    <button
                      className="danger"
                      disabled={busy || d.offers.some((o) => o.mid === m.id)}
                      onClick={() => {
                        if (
                          confirm(
                            "Удалить мастера, его профиль и портфолио? Будущие записи будут отменены, клиентам придёт уведомление.",
                          )
                        )
                          send("deleteMaster", m.id);
                      }}
                    >
                      Удалить мастера
                    </button>
                    {d.offers.some((o) => o.mid === m.id) && (
                      <p>Сначала отвяжите все услуги в разделе «Услуги».</p>
                    )}
                  </div>
                )}
              </details>
            </article>
          ))}
        {tab === 5 && (
          <div className="row">
            <button
              className={filter === 0 ? "btn" : "btn soft"}
              onClick={() => pick(0)}
            >
              Без мастера
            </button>
            {team.map((m) => (
              <button
                key={m.id}
                className={filter === m.id ? "btn" : "btn soft"}
                onClick={() => pick(m.id)}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}
        {tab === 5 &&
          !!filter &&
          [...d.offers.filter((o) => o.mid === filter), null].map((o) => (
            <article key={o?.id || -filter}>
              <h3>{o ? o.title : "Добавить услугу"}</h3>
              {o && (
                <button
                  className="danger"
                  onClick={() => {
                    if (confirm("Отвязать услугу от мастера?"))
                      send("detachOffer", { id: o.id });
                  }}
                >
                  Отвязать от мастера
                </button>
              )}
              <form
                className="editCard"
                onSubmit={submit("offer", o ? { id: o.id, mid: o.mid } : {})}
              >
                <IconPicker value={o?.icon} />
                <input type="hidden" name="mid" value={filter} />
                <input
                  name="title"
                  placeholder="Услуга"
                  defaultValue={o?.title}
                  required
                />
                <Rubles value={o?.price} />
                <label>
                  Минуты
                  <IntegerInput
                    min={1}
                    max={720}
                    name="minutes"
                    defaultValue={o?.minutes || 60}
                    required
                  />
                </label>
                <label>
                  Запас, мин
                  <IntegerInput
                    min={0}
                    max={1425}
                    name="gap"
                    step={15}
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
        {tab === 10 && u.admin && (
          <article className="stack">
            <h3>Telegram и администраторы</h3>
            <TelegramSetup settings={d.telegram} />
          </article>
        )}
        {tab === 11 && u.admin && (
          <WindowEditor data={d} team={team} busy={busy} save={(p) => send("windows", p)} />
        )}
        {tab === 8 && u.admin && (
          <div className="grid2">
            <article>
              <form className="stack" onSubmit={submit("branding")}>
                <h3>Название и главный экран</h3>
                <label>
                  Название салона
                  <input
                    name="name"
                    required
                    maxLength={70}
                    defaultValue={d.branding.name}
                  />
                </label>
                <label>
                  Заголовок Hero
                  <input
                    name="hero_title"
                    required
                    maxLength={80}
                    defaultValue={d.branding.hero_title}
                  />
                </label>
                <label>
                  Выделенная строка
                  <input
                    name="hero_accent"
                    maxLength={80}
                    defaultValue={d.branding.hero_accent}
                  />
                </label>
                <label>
                  Описание
                  <textarea
                    rows={5}
                    name="hero_text"
                    required
                    maxLength={400}
                    defaultValue={d.branding.hero_text}
                  />
                </label>
                {save}
              </form>
            </article>
            <article className="stack">
              <h3>Логотип</h3>
              <img
                className="brandPreview"
                src={
                  d.branding.logo
                    ? mediaUrl(d.media, d.branding.logo)
                    : "/brand.svg"
                }
                alt="Логотип"
              />
              <form className="stack" onSubmit={submit("upload")}>
                <input type="hidden" name="kind" value="logo" />
                <input
                  name="file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                />
                {save}
              </form>
              {d.branding.logo && (
                <button onClick={() => send("resetLogo")}>
                  Вернуть стандартный логотип
                </button>
              )}
            </article>
            <article className="stack">
              <h3>Изображение главного экрана</h3>
              <img
                className="heroPreview"
                src={
                  d.branding.hero_image
                    ? mediaUrl(d.media, d.branding.hero_image)
                    : "/hero.png"
                }
                alt="Предпросмотр Hero"
              />
              <form className="stack" onSubmit={submit("upload")}>
                <input type="hidden" name="kind" value="hero" />
                <input
                  name="file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                />
                {save}
              </form>
              {d.branding.hero_image && (
                <button onClick={() => send("resetHero")}>
                  Вернуть стандартное изображение
                </button>
              )}
            </article>
          </div>
        )}
        {tab === 9 && u.admin && (
          <article className="stack">
            <h3>Общие работы салона</h3>
            <p>Фотографии без привязки к мастеру.</p>
            <form className="row" onSubmit={submit("upload")}>
              <input type="hidden" name="kind" value="general" />
              <input
                name="file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                required
              />
              {save}
            </form>
            <Portfolio
              media={d.media}
              works={d.works.filter((w) => w.mid === null)}
              remove={(id) => {
                if (confirm("Убрать работу из портфолио?")) send("remove", id);
              }}
            />
          </article>
        )}
        {tab === 5 &&
          filter === 0 &&
          d.offers
            .filter((o) => o.mid === null)
            .map((o) => (
              <article key={o.id} className="stack">
                <h3>{o.title}</h3>
                <form
                  className="row"
                  onSubmit={submit("assignOffer", { id: o.id })}
                >
                  <select name="mid" required defaultValue="">
                    <option value="" disabled>
                      Выберите мастера
                    </option>
                    {team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  {save}
                </form>
                <button
                  className="danger"
                  onClick={() => {
                    if (confirm("Удалить услугу?"))
                      send("deleteOffer", { id: o.id });
                  }}
                >
                  Удалить услугу
                </button>
              </article>
            ))}
        {tab === 7 && u.admin && (
          <div className="grid2">
            <article>
              <form className="stack" onSubmit={submit("contacts", {
                social_links: socialLinks.map((link) => link.trim()).filter(Boolean),
              })}>
                <h3>Контакты студии</h3>
                <label>
                  Адрес
                  <input
                    name="address"
                    maxLength={250}
                    defaultValue={d.address}
                  />
                </label>
                <label>
                  Телефон
                  <PhoneInput name="phone" defaultValue={d.phone} />
                </label>
                <label>
                  Ссылка на Яндекс Карты
                  <input
                    name="map_url"
                    type="url"
                    maxLength={1500}
                    defaultValue={d.map_url}
                    placeholder="https://yandex.ru/maps/..."
                  />
                </label>
                <label>
                  Электронная почта
                  <input
                    type="email"
                    name="email"
                    maxLength={254}
                    defaultValue={d.email}
                  />
                </label>
                <fieldset className="socialFields">
                  <legend>Социальные сети</legend>
                  {socialLinks.map((link, index) => (
                    <div className="socialField" key={index}>
                      <input
                        aria-label={"Ссылка на соцсеть " + (index + 1)}
                        type="url"
                        pattern="https://.+"
                        maxLength={1500}
                        placeholder="https://t.me/..."
                        value={link}
                        onChange={(e) => setSocialLinks((items) =>
                          items.map((item, i) => i === index ? e.target.value : item))}
                      />
                      <button
                        type="button"
                        aria-label={"Удалить ссылку " + (index + 1)}
                        onClick={() => setSocialLinks((items) => items.filter((_, i) => i !== index))}
                      ><X size={18} /></button>
                    </div>
                  ))}
                  <button
                    className="btn soft"
                    type="button"
                    disabled={socialLinks.length >= 12}
                    onClick={() => setSocialLinks((items) => [...items, ""])}
                  ><Plus size={18} /> Добавить ссылку</button>
                </fieldset>
                {save}
              </form>
            </article>
            <article>
              <h3>Время работы</h3>
              <p className="whitespace-pre-line">{d.hours}</p>
              <p>
                Рассчитывается по графикам активных мастеров с учётом отдельных
                смен.
              </p>
              <button className="btn soft" onClick={() => T(2)}>
                Изменить график
              </button>
            </article>
          </div>
        )}
        {tab === 6 &&
          d.clients.map((c) => {
            const vs = d.client === c.id ? d.clientVisits.slice(0,50) : [];
            return (
              <article key={c.id}>
                <h3>
                  {c.name} {c.phone}
                </h3>
                <p>
                  Отменено: {c.canceled} · Сумма завершённых услуг: {price(Number(c.total))}
                </p>
                <div className="row">
                  <Link scroll={false} href={d.client===c.id?"/admin":"/admin?client="+c.id}>{d.client===c.id?"Скрыть историю":"История записей"}</Link>
                  {d.client===c.id && d.history>0 && <Link scroll={false} href={"/admin?client="+c.id+"&history="+(d.history-1)}>Новее</Link>}
                  {d.client===c.id && d.clientVisits.length>50 && <Link scroll={false} href={"/admin?client="+c.id+"&history="+(d.history+1)}>Старее</Link>}
                </div>
                {vs.map((v) => (
                  <p key={v.id}>
                    {stamp(v.start_at, d.zone)} · {v.title} ·{" "}
                    {statuses[v.status]}
                  </p>
                ))}
                <form
                  className="editClient"
                  onSubmit={submit("note", { id: c.id })}
                >
                  <label>
                    Имя и фамилия
                    <input
                      name="name"
                      required
                      maxLength={70}
                      defaultValue={c.name}
                    />
                  </label>
                  <label>
                    Комментарий
                    <textarea
                      name="notes"
                      placeholder="Комментарий"
                      defaultValue={c.notes}
                    />
                  </label>
                  {save}
                </form>
              </article>
            );
          })}
      </main>
    </Theme>
  );
}
