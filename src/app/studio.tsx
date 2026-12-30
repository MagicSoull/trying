"use client";
import { Inquiry } from "./inquiry";
import { serviceIcon, Portfolio } from "./catalog";
import Link from "next/link";
import {
  ArrowUpRight,
  UserRound,
  Menu,
  X,
  CalendarDays,
  Phone,
  Mail,
  MapPin,
  Clock3,
  Link2,
  Send,
} from "lucide-react";
import { useState } from "react";
import {
  Data,
  mediaUrl,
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
function Logo({ d }: { d: Data }) {
  return (
    <Link className="logo" href="/">
      {d.branding.logo ? (
        <img
          className="brandLogo"
          src={mediaUrl(d.media, d.branding.logo)}
          alt=""
        />
      ) : (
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
      )}
      <span>{d.branding.name}</span>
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
      {!!d.social_links?.length && (
        <div>
          <Link2 />
          <div className="socialLinks">
            <b>Социальные сети</b>
            {d.social_links.map((url) => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}</a>
            ))}
          </div>
        </div>
      )}
      <div>
        <Clock3 />
        <div>
          <b>Время работы</b>
          <p className="whitespace-pre-line">
            {d.bookingContact && !d.bookingReady ? "По предварительной записи" : d.hours || "По предварительной записи"}
          </p>
        </div>
      </div>
    </article>
  );
}
function HeroVisual({ src }: { src: string }) {
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  return (
    <div className="heroVisual" data-orientation={orientation}>
      <img
        src={src}
        alt=""
        fetchPriority="high"
        onLoad={(e) => {
          const image = e.currentTarget;
          setOrientation(image.naturalHeight > image.naturalWidth ? "portrait" : "landscape");
        }}
      />
    </div>
  );
}
export default function Studio({ data: d }: { data: Data }) {
  const [selected, selectVisit] = useState(0),
    [changing, setChanging] = useState(false),
    [error, setError] = useState("");
  const [open, set] = useState(false);
  const { page: p, user: u } = d,
    id = Number(p.split("/")[1]),
    one = p.startsWith("masters/"),
    home = !p,
    profile = p.startsWith("profile");
  const direct = d.bookingReady ? undefined : d.bookingContact;
  const works = d.works.filter((w) => !one || w.mid === id);
  const masters = d.masters.filter((m) => !one || m.id === id);
  const list = d.offers.filter((o) => !one || o.mid === id);
  const activeMasters = d.masters.filter((m) => m.active);
  const singleMaster = activeMasters.length === 1 ? activeMasters[0] : null;
  const links = nav.map(([url, label]) => (
    <Link key={url} className={url === p || (url === "masters" && one) ? "blue" : ""}
      href={url === "masters" && singleMaster ? "/masters/" + singleMaster.id : "/" + url}>
      {singleMaster && url === "masters" ? "Обо мне" : singleMaster && url === "services" ? "Мои услуги" : label}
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
  const historyPage = tab===2 ? d.canceledPage : d.history;
  const historyLink = tab===2 ? "?canceled=" : "?history=";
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
          <Logo d={d} />
          <nav className={open ? "show" : ""}>{links}</nav>
          <div className="row">
            {u?.admin && (
              <Link href="/admin" className="btn small soft">
                Админ
              </Link>
            )}
            {(!direct || d.configured) && <Link
              className="account"
              aria-label="Личный кабинет"
              href="/profile"
            >
              <UserRound size={20} />
              <span>{u ? "Мои записи" : "Войти"}</span>
            </Link>}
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
            <div className="heroCopy">
            <h1>
              {d.branding.hero_title}
              {d.branding.hero_accent && (
                <>
                  <br />
                  <em>{d.branding.hero_accent}</em>
                </>
              )}
            </h1>
            <p>{d.branding.hero_text}</p>
            <div className="row">
              <Link className="btn" href="/booking">
                <CalendarDays size={20} />
                {direct ? "Выбрать дату и время" : "Записаться онлайн"}
              </Link>
              <Link className="textlink" href={singleMaster ? "/masters/" + singleMaster.id : "/masters"}>
                {singleMaster ? "Узнать обо мне" : "Наши мастера"} <ArrowUpRight size={19} />
              </Link>
            </div>
            </div>
            <HeroVisual
              key={d.branding.hero_image || "default"}
              src={d.branding.hero_image ? mediaUrl(d.media, d.branding.hero_image) : "/hero.png"}
            />
          </section>
        )}
        {(home || p === "masters" || one) && (!home || masters.length > 0) && (
          <section className={home ? "team" : ""}>
            <h2>{singleMaster ? "Обо мне" : one ? "О мастере" : "Наши мастера"}</h2>
            <div className={one ? "" : "grid2"}>
              {masters.map((m) => (
                <article key={m.id} className="person professional">
                  {m.photo ? (
                    <img alt={m.name} src={mediaUrl(d.media, m.photo)} />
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
                    <div className="row masterActions">
                      {one ? (
                        <Book href={"/booking?m=" + m.id} />
                      ) : (
                        <Link className="textlink blue" href={"/masters/" + m.id}>
                          {singleMaster ? "Узнать обо мне" : "О мастере"} <ArrowUpRight size={18} />
                        </Link>
                      )}
                      {singleMaster?.id === m.id && d.bookingContact && (
                        <a className="btn soft" href={d.bookingContact} target="_blank" rel="noopener noreferrer">
                          <Send size={18} aria-hidden="true" /> Написать в Telegram
                        </a>
                      )}
                    </div>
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
              <h2>{home ? singleMaster ? "Мои услуги" : "Наши услуги" : singleMaster && !one ? "Мои услуги и цены" : "Услуги и цены"}</h2>
              {home && (
                <Link href="/services" className="textlink blue">
                  Все услуги <ArrowUpRight size={20} />
                </Link>
              )}
            </div>
            <div className="cards">
              {list.slice(0, home ? 3 : undefined).map((o) => {
                const Icon = serviceIcon(o);
                return (
                  <Link
                    className="service"
                    key={o.id}
                    href={!direct && d.bookingContact && (!o.minutes || o.price == null) ? d.bookingContact + "?text=" + encodeURIComponent("Здравствуйте! Хочу записаться на услугу «" + o.title + "». Какие есть свободные окна?") : "/booking?o=" + o.id}
                  >
                    <div className="bar">
                      <Icon size={28} />
                      <ArrowUpRight size={22} />
                    </div>
                    <h3>{o.title}</h3>
                    <p>
                      {masters.find((m) => m.id === o.mid)?.name}{o.minutes ? " · " + o.minutes + " мин" : ""}
                    </p>
                    <b>{o.price == null ? "Уточнить в Telegram" : price(o.price)}</b>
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
            <Portfolio works={works} media={d.media} />
            {!works.length && <p>Здесь появятся фотографии работ.</p>}
          </section>
        )}
        {p === "booking" && (
          <section className="narrow">
            <h2>Онлайн-запись</h2>
            <article>
              {direct ? <Inquiry d={d} /> : d.configured ? (
                <Booking d={d} />
              ) : (
                <p>Онлайн-запись пока недоступна.</p>
              )}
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
                {direct && !d.configured ? <Book href={direct} label="Записаться через Telegram" /> : <Login />}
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
                      {g.title} <small>{g.items.length>50?"50+":g.items.length}</small>
                    </button>
                  ))}
                </div>
                {visits.slice(0,50).map((v) => (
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
                      {d.masters.find((m) => m.id === v.mid)?.name ||
                        v.master_name ||
                        "Мастер"}{" "}
                      · {v.minutes} мин · {price(v.price)}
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
                {tab>0 && <div className="row">
                  {historyPage>0 && <Link href={historyLink+(historyPage-1)}>Новее</Link>}
                  {visits.length>50 && <Link href={historyLink+(historyPage+1)}>Старее</Link>}
                </div>}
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
                <p>{direct ? "Напишите мастеру, чтобы согласовать услугу и время." : singleMaster ? "Выберите услугу и свободное время." : "Выберите услугу, мастера и свободное время."}</p>
                <Book label="Выбрать время" />
              </article>
            </div>
            {d.map_widget && (
              <div className="mapPanel">
                <iframe
                  title="Расположение на Яндекс Картах"
                  src={d.map_widget}
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {d.map_url && (
                  <a
                    className="textlink blue"
                    href={d.map_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Открыть в Яндекс Картах <ArrowUpRight size={18} />
                  </a>
                )}
              </div>
            )}
          </section>
        )}
      </main>
      <footer className="siteFooter">
        <div className="wrap footerGrid">
          <div><Logo d={d} /></div>
          <nav className="footerNav" aria-label="Разделы в подвале">
            <h2>Разделы</h2>
            {links.filter((_, i) => p !== "contacts" || nav[i][0] !== "contacts")}
          </nav>
          {p !== "contacts" && (
            <section className="footerContacts" aria-label="Контакты студии">
              <h2>Контакты</h2>
              {direct && <div><span>Telegram</span><a href={direct}>@{direct.split("/").pop()}</a></div>}
              {d.address && <div><span>Адрес</span><Link href="/contacts">{d.address}</Link></div>}
              {d.phone && <div><span>Телефон</span><a href={'tel:' + d.phone.replace(/[^+0-9]/g, '')}>{d.phone}</a></div>}
            </section>
          )}
        </div>
      </footer>
    </>
  );
}
