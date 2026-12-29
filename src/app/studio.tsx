"use client";
import Link from "next/link";
import {
  Flower2,
  ArrowUpRight,
  Scissors,
  UserRound,
  Sparkles,
  Menu,
  X,
  CalendarDays,
  Phone,
  Mail,
  MapPin,
  Clock3,
} from "lucide-react";
import { useState } from "react";
import {
  Data,
  Booking,
  Book,
  Login,
  api,
  price,
  stamp,
  statuses,
} from "./shared";
const nav = [
  ["services", "Услуги"],
  ["masters", "Мастера"],
  ["portfolio", "Работы"],
  ["contacts", "Контакты"],
];
function Logo() {
  return (
    <Link className="logo" href="/">
      <svg
        width="42"
        height="42"
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        {Array.from({ length: 8 }, (_, i) => (
          <ellipse
            key={i}
            cx="24"
            cy="13.8"
            rx="6"
            ry="11"
            transform={`rotate(${i * 45} 24 24)`}
          />
        ))}
      </svg>
      Лазурь
    </Link>
  );
}
function Contacts({ d }: { d: Data }) {
  return (
    <article className="contacts">
      {d.address && (
        <div>
          <MapPin />
          <div>
            <b>Адрес студии</b>
            <p>{d.address}</p>
          </div>
        </div>
      )}
      {d.phone && (
        <div>
          <Phone />
          <div>
            <b>Телефон</b>
            <a href={"tel:" + d.phone.replace(/[^+0-9]/g, "")}>{d.phone}</a>
          </div>
        </div>
      )}
      {d.email && (
        <div>
          <Mail />
          <div>
            <b>Электронная почта</b>
            <a href={"mailto:" + d.email}>{d.email}</a>
          </div>
        </div>
      )}
      <div>
        <Clock3 />
        <div>
          <b>Время работы</b>
          <p>{d.hours || "По предварительной записи"}</p>
        </div>
      </div>
    </article>
  );
}
export default function Studio({ data: d }: { data: Data }) {
  const [selected, selectVisit] = useState(0),
    [changing, setChanging] = useState(false),
    [error, setError] = useState(""),
    [slide, show] = useState(-1);
  const [open, set] = useState(false);
  const { page: p, user: u } = d,
    id = Number(p.split("/")[1]),
    one = p.startsWith("masters/"),
    home = !p,
    profile = p.startsWith("profile");
  const works = d.works.filter((w) => !one || w.mid === id);
  const masters = d.masters.filter((m) => !one || m.id === id);
  const list = d.offers.filter((o) => !one || o.mid === id);
  const links = nav.map(([url, label]) => (
    <Link key={url} className={url === p ? "blue" : ""} href={"/" + url}>
      {label}
    </Link>
  ));
  const [tab, setTab] = useState(0);
  const groups = ["Предстоящие", "Прошедшие", "Отменённые"].map((title, i) => ({
    title,
    items: d.visits.filter(
      (v) =>
        (v.status === "cancel"
          ? 2
          : v.status === "done" || Date.parse(v.end_at) <= d.now
            ? 1
            : 0) === i,
    ),
  }));
  const visits = groups[tab].items.sort((a, b) =>
    tab
      ? b.start_at.localeCompare(a.start_at)
      : Number(b.status === "confirmed") - Number(a.status === "confirmed") ||
        a.start_at.localeCompare(b.start_at),
  );
  return (
    <>
      <header>
        <div className="wrap bar">
          <Logo />
          <nav className={open ? "show" : ""}>{links}</nav>
          <div className="row">
            <Link
              className="account"
              aria-label="Личный кабинет"
              href="/profile"
            >
              <UserRound size={20} />
              <span>{u ? "Мои записи" : "Войти"}</span>
            </Link>
            <Link href="/booking" className="btn small">
              Записаться
            </Link>
            <button
              aria-label="Меню"
              className="mobile"
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {home && (
          <section className="hero">
            <div className="eyebrow">
              <i />
              Студия красоты
            </div>
            <h1>
              Время
              <br />
              <em>для себя</em>
            </h1>
            <p>
              Маникюр, стрижки и укладки в уютной студии. Выбирайте мастера и
              удобное время онлайн.
            </p>
            <div className="row">
              <Link className="btn" href="/booking">
                <CalendarDays size={20} />
                Записаться онлайн
              </Link>
              <Link className="textlink" href="/masters">
                Наши мастера <ArrowUpRight size={19} />
              </Link>
            </div>
          </section>
        )}
        {(home || p === "masters" || one) && (!home || masters.length > 0) && (
          <section className={home ? "team" : ""}>
            {!one && <h2>Наши мастера</h2>}
            <div className={one ? "" : "grid2"}>
              {masters.map((m) => (
                <article key={m.id} className="person professional">
                  {m.photo ? (
                    <img alt={m.name} src={d.media + m.photo} />
                  ) : (
                    <span className="initial">{m.name[0]}</span>
                  )}
                  <div>
                    <h3>{m.name}</h3>
                    <p>{m.bio}</p>
                    <div className="specialties">
                      {list
                        .filter((o) => o.mid === m.id)
                        .slice(0, 2)
                        .map((o) => (
                          <span key={o.id}>{o.title}</span>
                        ))}
                    </div>
                    {one ? (
                      <Book href={"/booking?m=" + m.id} />
                    ) : (
                      <Link className="textlink blue" href={"/masters/" + m.id}>
                        О мастере <ArrowUpRight size={18} />
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {!masters.length && (
              <p>Расписание мастеров скоро появится здесь.</p>
            )}
          </section>
        )}
        {(home || p === "services" || one) && (
          <section>
            <div className="bar">
              <h2>{home ? "Наши услуги" : "Услуги и цены"}</h2>
              {home && (
                <Link href="/services" className="textlink blue">
                  Все услуги <ArrowUpRight size={20} />
                </Link>
              )}
            </div>
            <div className="cards">
              {list.slice(0, home ? 3 : undefined).map((o) => {
                const Icon = /маникюр/i.test(o.title)
                  ? Flower2
                  : /стриж/i.test(o.title)
                    ? Scissors
                    : Sparkles;
                return (
                  <Link
                    className="service"
                    key={o.id}
                    href={"/booking?o=" + o.id}
                  >
                    <div className="bar">
                      <Icon size={28} />
                      <ArrowUpRight size={22} />
                    </div>
                    <h3>{o.title}</h3>
                    <p>
                      {masters.find((m) => m.id === o.mid)?.name} · {o.minutes}{" "}
                      мин
                    </p>
                    <b>{price(o.price)}</b>
                  </Link>
                );
              })}
            </div>
            {!list.length && (
              <p>Онлайн-запись откроется после публикации расписания.</p>
            )}
          </section>
        )}
        {(p === "portfolio" || ((home || one) && !!works.length)) && (
          <section className="gallery">
            <div className="bar">
              <h2>Портфолио</h2>
              {home && (
                <Link className="textlink blue" href="/portfolio">
                  Смотреть портфолио <ArrowUpRight size={20} />
                </Link>
              )}
            </div>
            <div className={works.length === 2 ? "grid2" : "cards"}>
              {works.slice(0, home ? 6 : undefined).map((w) => (
                <button
                  className="thumb"
                  key={w.id}
                  onClick={() => show(works.indexOf(w))}
                >
                  <img
                    className="work"
                    src={d.media + w.key}
                    alt="Посмотреть работу"
                  />
                </button>
              ))}
            </div>
            {slide >= 0 && (
              <dialog
                className="viewer"
                ref={(el) => {
                  if (el && !el.matches(":modal")) {
                    el.showModal();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") show((slide + 1) % works.length);
                  if (e.key === "ArrowLeft")
                    show((slide + works.length - 1) % works.length);
                }}
                onCancel={() => show(-1)}
              >
                <img alt="Работа мастера" src={d.media + works[slide].key} />
                <div className="bar">
                  <button
                    onClick={() =>
                      show((slide + works.length - 1) % works.length)
                    }
                  >
                    ← Назад
                  </button>
                  <button onClick={() => show(-1)}>Закрыть</button>
                  <button onClick={() => show((slide + 1) % works.length)}>
                    Далее →
                  </button>
                </div>
              </dialog>
            )}
            {!works.length && <p>Здесь появятся фотографии работ.</p>}
          </section>
        )}
        {p === "booking" && (
          <section className="narrow">
            <h2>Онлайн-запись</h2>
            <article>
              <Booking d={d} />
            </article>
            <h3 className="subhead">Контакты студии</h3>
            <Contacts d={d} />
          </section>
        )}
        {(profile || p === "admin") && (
          <section className="narrow">
            <h2>{u ? u.name : "Вход"}</h2>
            {!u ? (
              <article>
                <Login />
              </article>
            ) : (
              <div className="stack">
                <div className="bar">
                  <h3>Мои записи</h3>
                  <span className="pill">
                    Активные · {groups[0].items.length} из 4
                  </span>
                </div>
                <div className="visitTabs">
                  {groups.map((g, i) => (
                    <button
                      key={i}
                      aria-pressed={i === tab}
                      onClick={() => {
                        setTab(i);
                        selectVisit(0);
                        setChanging(false);
                      }}
                    >
                      {g.title} <small>{g.items.length}</small>
                    </button>
                  ))}
                </div>
                {visits.map((v) => (
                  <article key={v.id}>
                    <button
                      className="bar visitTitle"
                      aria-expanded={selected === v.id}
                      onClick={() => {
                        selectVisit(selected === v.id ? 0 : v.id);
                        setChanging(false);
                        setError("");
                      }}
                    >
                      <b>
                        {stamp(v.start_at, d.zone)} · {statuses[v.status]}
                      </b>
                      {selected === v.id ? "Свернуть" : "Подробнее"}
                    </button>
                    <h3>{v.title}</h3>
                    <p>
                      {d.masters.find((m) => m.id === v.mid)?.name} ·{" "}
                      {v.minutes} мин · {price(v.price)}
                    </p>
                    {selected === v.id && (
                      <div className="stack">
                        <p>
                          {d.address} {d.phone}
                        </p>
                        {["new", "confirmed"].includes(v.status) &&
                          Date.parse(v.start_at) > d.now && (
                            <>
                              <div className="row">
                                <button
                                  className="btn small"
                                  onClick={() => setChanging(!changing)}
                                >
                                  {changing ? "Скрыть календарь" : "Перенести"}
                                </button>
                                <button
                                  className="danger"
                                  onClick={async () => {
                                    if (!confirm("Отменить визит?")) return;
                                    try {
                                      await api("status", {
                                        id: v.id,
                                        status: "cancel",
                                      });
                                      location.reload();
                                    } catch (e) {
                                      setError(String(e));
                                    }
                                  }}
                                >
                                  Отменить запись
                                </button>
                              </div>
                              {changing && <Booking d={d} move={v} />}
                              <p role="alert">{error}</p>
                            </>
                          )}
                      </div>
                    )}
                  </article>
                ))}
                {!visits.length && (
                  <p>
                    {
                      [
                        "У вас нет предстоящих визитов",
                        "Здесь появится история визитов",
                        "Отменённых записей нет",
                      ][tab]
                    }
                  </p>
                )}
                <Book />
                <button
                  onClick={async () => {
                    await api("logout");
                    location.reload();
                  }}
                >
                  Выйти
                </button>
              </div>
            )}
          </section>
        )}
        {p === "contacts" && (
          <section>
            <h2>Контакты</h2>
            <div className="grid2">
              <Contacts d={d} />
              <article className="invitation">
                <h3>Запланируйте визит</h3>
                <p>
                  Выберите услугу, мастера и свободное время. Для подтверждения
                  записи понадобится Telegram.
                </p>
                <Book label="Выбрать время" />
              </article>
            </div>
          </section>
        )}
      </main>
      <footer>
        <div className="wrap bar">
          <Logo />
          <p>
            {d.address} {d.phone}
          </p>
          <Link href="/contacts">Контакты</Link>
        </div>
      </footer>
    </>
  );
}
