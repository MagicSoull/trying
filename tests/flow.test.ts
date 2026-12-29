import { salonHours } from "../src/hours";
import { mapSettings } from "../src/maps";
import { normalizePhone, formatPhone } from "../src/phone";
import { socialUrl } from "../src/social";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { chromium } from "@playwright/test";
import { hash, token, id } from "../src/db";
test("Ссылки на соцсети", () => {
  assert.equal(socialUrl(" https://t.me/cosmanailart "), "https://t.me/cosmanailart");
  for (const url of ["javascript:alert(1)", "http://example.org", "https://user:pass@example.org", "not a url"])
    assert.equal(socialUrl(url), null);
});
test("Телефоны и целые числа", () => {
  assert.equal(normalizePhone("8 (495) 123-45-67"), "+74951234567");
  assert.equal(normalizePhone("+7 999 123 45 67"), "+79991234567");
  assert.equal(formatPhone("74951234567"), "+7 (495) 123-45-67");
  for (const n of ["123", "+1 999 123 45 67", "abc", "+7 000 123 45 67"])
    assert.equal(normalizePhone(n), null);
  for (const n of ["", "1e2", "1.5", "-1"])
    assert.equal(id.safeParse(n).success, false);
});
test("Ссылки на Яндекс Карты", async () => {
  const map = await mapSettings("https://yandex.ru/maps/?ll=37.62%2C55.75");
  assert.match(map.widget, /map-widget\/v1/);
  assert.match(
    (await mapSettings("https://yandex.ru/maps/org/salon/123456789/")).widget,
    /oid=123456789/,
  );
  await assert.rejects(
    mapSettings("https://yandex.ru.evil.example/maps/?ll=1,2"),
  );
  await assert.rejects(mapSettings("https://127.0.0.1/maps/?ll=1,2"));
});
test("Часы студии", () => {
  const m = {
    id: 1,
    active: true,
    opens: 600,
    closes: 1080,
    days: [1, 2, 3, 4, 5],
  };
  assert.equal(salonHours([m], []), "Пн–Пт, 10:00–18:00");
  assert.equal(
    salonHours(
      [m, { ...m, id: 2, days: [1, 2, 3, 4, 5, 6], closes: 1200 }],
      [],
    ),
    "Пн–Сб, 10:00–20:00",
  );
  assert.match(
    salonHours(
      [m],
      [{ mid: 1, day: "2027-01-03", opens: 540, closes: 780, offday: false }],
    ),
    /09:00–13:00/,
  );
});
test("Вход, расписание, права и запись", async (t) => {
  const db = await PGlite.create({ extensions: { btree_gist } });
  for (const f of [
    "scripts/001.sql",
    "scripts/002.sql",
    "scripts/003.sql",
    "scripts/004.sql",
    "scripts/005.sql",
    "scripts/006.sql",
    "scripts/007.sql",
    "scripts/008.sql",
    "scripts/009.sql",
    "scripts/010.sql",
    "scripts/011.sql",
    "scripts/012.sql",
    "scripts/013.sql",
    "scripts/014.sql",
    "tests/seed.sql",
  ])
    await db.exec(readFileSync(f, "utf8"));
  const sid = token(),
    admin = token(),
    other = token(),
    master = token();
  await db.exec(
    "insert into users(name,role) values ('Антон','client'),('Администратор','admin'),('Ирина','client'),('Алла','master');update masters set uid=4 where id=2",
  );
  for (const [i, v] of [sid, admin, other, master].entries())
    await db.query(
      "insert into sessions values($1,$2,now()+interval '1 hour')",
      [hash(v), i + 1],
    );
  const server = new PGLiteSocketServer({ db, port: 55492, host: "127.0.0.1" });
  await server.start();
  const origin = "http://127.0.0.1:3198";
  await db.exec("update users set tg=id::text");
  await db.exec("insert into admin_ids(tg) values('2')");
  writeFileSync(".next/telegram-test.jsonl", "");
  const child = spawn(
    process.execPath,
    [
      "--require",
      "./tests/telegram.cjs",
      "node_modules/next/dist/bin/next",
      "start",
      "-p",
      "3198",
      "-H",
      "127.0.0.1",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        DATABASE_URL: "postgres://postgres@127.0.0.1:55492/postgres",
        APP_URL: origin,
        WEBHOOK_SECRET: "mocksecret",
        BOT_TOKEN: "test",
        BOT_NAME: "test_lazur_bot",
        SALON_TZ: "Europe/Moscow",
        PG_MAX: "1",
        CONFIG_ENCRYPTION_KEY: "a".repeat(64),
        SETUP_KEY: "b".repeat(64),
        LOCAL_MEDIA_DIR: process.cwd() + "/.next/test-media",
      },
    },
  );
  t.after(async () => {
    child.kill();
    await server.stop();
    await db.close();
  });
  await new Promise((r) => setTimeout(r, 2400));
  const post = async (
    action: string,
    data: unknown,
    cookie = sid,
    source = origin,
  ) => {
    const r = await fetch(origin + "/api", {
      method: "POST",
      headers: { origin: source, "x-lazur": "1", cookie: "sid=" + cookie },
      body: JSON.stringify({ action, data }),
    });
    const body = await r.json();
    if (r.status === 500) console.log(action, body);
    return { status: r.status, body };
  };
  const date = new Date(
    Date.now() + ((8 - new Date().getUTCDay()) % 7 || 7) * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  const p = { oid: 1, date, x: 600, request: crypto.randomUUID() };
  await db.exec("update users set role='client' where id=2;update users set role='admin' where id=3");
  assert.equal((await post("read", {}, admin)).status, 200);
  assert.equal((await post("offer", p, other)).status, 403);
  await db.exec("update users set role='admin' where id=2;update users set role='client' where id=3");
  assert.equal((await post("book", p, "")).status, 401);
  assert.equal(
    (await post("book", p, sid, "https://invalid.example")).status,
    403,
  );
  assert.equal((await post("offer", p)).status, 403);
  const contacts = {
    address: "Уфа",
    phone: "",
    email: "",
    map_url: "",
    social_links: ["https://t.me/cosmanailart", "https://vk.com/club59567878"],
  };
  assert.equal((await post("contacts", contacts)).status, 403);
  assert.equal((await post("contacts", { ...contacts, social_links: ["javascript:alert(1)"] }, admin)).status, 400);
  assert.equal((await post("contacts", contacts, admin)).status, 200);
  assert.deepEqual((await db.query("select social_links from contacts")).rows, [
    { social_links: contacts.social_links },
  ]);
  assert.equal((await post("slots", { oid: "1 OR true", date })).status, 400);
  assert.equal(
    (await fetch(origin + "/api?telegram", { method: "POST" })).status,
    403,
  );
  const hook=async (data:object)=>fetch(origin+"/api?telegram",{method:"POST",headers:{"x-telegram-bot-api-secret-token":"mocksecret"},body:JSON.stringify(data)});
  const key2=(await post("start",{})).body.url.split("=")[1];
  const chat={id:9999,type:"private"};
  assert.equal((await hook({message:{chat,text:"/start "+key2}})).status,200);
  assert.equal((await hook({callback_query:{id:"test",from:{id:9999,first_name:"Test"},message:{chat},data:key2}})).status,200);
  assert.equal((await db.query("select tg from tickets where tg='9999'")).rows.length,1);
  assert.equal((await hook({message:{chat,text:"/start "+key2}})).status,200);
  const pause = { mid: 1, x: 645, to: 705 };
  assert.equal((await post("pause", pause, master)).status, 403);
  assert.equal((await post("pause", pause, admin)).status, 200);
  assert.equal((await post("slots", p)).body[0], 705);
  const later = new Date(Date.parse(date) + 86400000)
    .toISOString()
    .slice(0, 10);
  assert.equal((await post("slots", { ...p, date: later })).body[0], 705);
  assert.equal(
    (
      await post(
        "shift",
        { mid: 1, date: later, opens: 600, closes: 1200, offday: "on" },
        admin,
      )
    ).status,
    200,
  );
  assert.deepEqual((await post("slots", { ...p, date: later })).body, []);
  assert.equal((await post("unpause", pause, admin)).status, 200);
  const slots = await post("slots", p);
  assert.equal(slots.body[0], 600);
  assert.equal((await post("book", p)).status, 200);
  const linkedAlert = (await db.query<{ visit_id: number; id: number }>(
    "select a.visit_id,v.id from alerts a join visits v on v.id=a.visit_id where a.body like 'Новая запись%' order by a.id desc limit 1",
  )).rows[0];
  assert.ok(linkedAlert);
  assert.equal(linkedAlert.visit_id, linkedAlert.id);
  assert.equal((await post("book", p)).status, 200);
  assert.equal(
    (await post("book", { ...p, x: 615, request: crypto.randomUUID() }, other))
      .status,
    409,
  );
  assert.equal(
    (await post("status", { id: 1, status: "cancel" }, master)).status,
    403,
  );
  assert.equal(
    (await post("move", { ...p, id: 1, x: 720 }, admin)).status,
    200,
  );
  assert.equal(
    (await post("status", { id: 1, status: "cancel" }, admin)).status,
    200,
  );
  await new Promise((r) => setTimeout(r, 1800));
  const messages = () =>
    readFileSync(".next/telegram-test.jsonl", "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((s) => JSON.parse(s));
  assert.ok(
    messages().some((m) => m.chat_id === "1" && m.text.includes("перенесена")),
  );
  assert.ok(
    messages().some((m) => m.chat_id === "1" && m.text.includes("отменила")),
  );
  assert.ok(messages().some(m=>m.chat_id===9999 && m.text?.includes("истекла")));
  assert.equal(messages().filter(m=>m.chat_id==="1" && m.text.includes("Заявка")).length,1);
  assert.equal(messages().filter(m=>m.chat_id==="2" && m.text.includes("Новая запись")).length,1);
  assert.equal((await db.query("select id from telegram_queue")).rows.length,0);
  const book = async (x: number) =>
    post("book", { ...p, x, request: crypto.randomUUID() });
  for (const x of [600, 720, 840, 960])
    assert.equal((await book(x)).status, 200);
  assert.equal((await book(1080)).status, 409);
  assert.equal(
    (await post("move", { ...p, id: 2, x: 1080 }, other)).status,
    409,
  );
  assert.equal(
    (await post("status", { id: 2, status: "cancel" }, other)).status,
    403,
  );
  assert.equal((await post("move", { ...p, id: 2, x: 1080 })).status, 200);
  assert.equal((await db.query<{status:string}>("select status from visits where id=2")).rows[0].status,"new");
  assert.equal((await post("status",{id:2,status:"confirmed"},admin)).status,200);
  assert.equal((await post("status",{id:3,status:"done"},admin)).status,409);
  for (const id of [2, 3, 4, 5])
    assert.equal((await post("status", { id, status: "cancel" })).status, 200);
  assert.equal(
    (await post("shift", { mid: 1, date, opens: 720, closes: 1020 }, admin))
      .status,
    200,
  );
  assert.equal((await post("slots", p)).body[0], 720);
  assert.equal(
    (await post("block", { mid: 1, date, x: 765, to: 780 }, admin)).status,
    200,
  );
  assert.equal((await post("slots", p)).body[0], 780);
  assert.equal(
    (await post("status", { id: 6, status: "cancel" }, admin)).status,
    200,
  );
  assert.equal((await post("reset", { mid: 1, date }, admin)).status, 200);
  assert.equal(
    (await post("policy", { horizon: 0, from: "", to: "" }, admin)).status,
    200,
  );
  assert.deepEqual((await post("slots", p)).body, []);
  assert.equal(
    (await post("policy", { horizon: 90, from: "", to: "" }, admin)).status,
    200,
  );
  await new Promise((r) => setTimeout(r, 350));
  assert.ok(
    messages().some((m) => m.chat_id === "2" && m.text.includes("Отмена")),
  );
  await new Promise(r=>setTimeout(r,500));
  assert.ok(messages().some(m=>m.chat_id==="1" && m.text.includes("запись подтверждена")));
  assert.ok(messages().some(m=>m.chat_id==="2" && m.text.includes("Отмена")));
  assert.ok(messages().some(m=>m.chat_id==="2" && m.text.includes("Перенос")));
  assert.ok(!messages().some(m=>m.chat_id==="3" || m.chat_id==="4"));
  const pair = await Promise.all(
    [sid, other].map((c) =>
      post("book", { ...p, request: crypto.randomUUID() }, c),
    ),
  );
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
  const get = async (path: string, c: string) =>
    (await fetch(origin + path, { headers: { cookie: "sid=" + c } })).text();
  assert.match(await get("/admin", admin), /Расписание/);
  assert.doesNotMatch(await get("/admin", sid), /Администратор/);
  assert.doesNotMatch(await get("/profile", other), /Антон/);
  assert.equal(
    (
      await post("branding", {
        name: "Салон",
        hero_title: "Привет",
        hero_accent: "мир",
        hero_text: "Описание",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await post(
        "branding",
        {
          name: "Салон",
          hero_title: "Привет",
          hero_accent: "мир",
          hero_text: "Описание",
        },
        admin,
      )
    ).status,
    200,
  );
  assert.match(await get("/", admin), /Салон/);
  const image = await (
    await import("sharp")
  )
    .default({
      create: { width: 20, height: 20, channels: 3, background: "blue" },
    })
    .png()
    .toBuffer();
  for (const kind of ["logo", "general", "hero"]) {
    const form = new FormData();
    form.set("kind", kind);
    form.set(
      "file",
      new Blob([new Uint8Array(image)], { type: "image/png" }),
      "image.png",
    );
    const upload = (cookie: string) =>
      fetch(origin + "/api", {
        method: "POST",
        headers: { origin, "x-lazur": "1", cookie: "sid=" + cookie },
        body: form,
      });
    assert.equal((await upload(sid)).status, 403);
    assert.equal((await upload(admin)).status, 200);
  }
  const logo = (await db.query<{ logo: string }>("select logo from branding"))
    .rows[0].logo;
  assert.equal((await fetch(origin + "/api/media/" + logo)).status, 200);
  assert.equal(
    (await db.query("select * from works where mid is null")).rows.length,
    1,
  );
  assert.ok(
    (await db.query<{ hero_image: string }>("select hero_image from branding"))
      .rows[0].hero_image,
  );
  await post("resetHero", null, admin);
  await post("resetLogo", null, admin);
  const general = (
    await db.query<{ id: number }>("select id from works where mid is null")
  ).rows[0];
  await post("remove", general.id, admin);
  const key = token();
  await db.query(
    "insert into tickets values('ticket',$1,'999','Елена',now()+interval '1 min')",
    [hash(key)],
  );
  const finish = async () =>
    await (
      await fetch(origin + "/api", {
        method: "POST",
        headers: { origin, "x-lazur": "1", cookie: "browser=" + key },
        body: JSON.stringify({ action: "finish" }),
      })
    ).json();
  assert.equal((await finish()).ok, true);
  assert.equal((await finish()).ok, false);
  await db.query(
    "insert into tickets values('expired',$1,'999','Елена',now()-interval '1 min')",
    [hash(key)],
  );
  assert.equal((await finish()).ok, false);
  assert.equal((await post("deleteMaster", 1)).status, 403);
  assert.equal((await post("deleteMaster", 1, admin)).status, 409);
  await post(
    "master",
    { name: "Удаляемый мастер", bio: "", active: true },
    admin,
  );
  const mid = (
    await db.query<{ id: number }>(
      "select id from masters where name='Удаляемый мастер'",
    )
  ).rows[0].id;
  await post(
    "offer",
    { mid, title: "Услуга мастера", price: 100, minutes: 60, gap: 0 },
    admin,
  );
  const oid = (
    await db.query<{ id: number }>("select id from offers where mid=$1", [mid])
  ).rows[0].id;
  const windows = {mid, date, enabled: true, times: [615, 765]};
  assert.equal((await post("windows", windows)).status, 403);
  assert.equal((await post("windows", windows, admin)).status, 200);
  assert.deepEqual((await post("slots", {oid, date})).body, [615, 765]);
  assert.deepEqual((await post("slots", {oid, date: later})).body, []);
  const availableDays = await post("days", {oid, month: date.slice(0, 7) + "-01"});
  assert.equal(availableDays.status, 200);
  assert.ok(availableDays.body.includes(date));
  await db.query("insert into works(mid,key) values($1,'/studio0.webp')", [
    mid,
  ]);
  await db.query(
    "insert into visits(mid,master_name,uid,oid,title,price,minutes,start_at,end_at) values($1,'Удаляемый мастер',1,$2,'Услуга мастера',100,60,now()+interval '2 days',now()+interval '2 days 1 hour')",
    [mid, oid],
  );
  assert.equal((await post("deleteMaster", mid, admin)).status, 409);
  assert.equal((await post("detachOffer", { id: oid }, admin)).status, 200);
  assert.equal(
    (await post("assignOffer", { id: oid, mid }, admin)).status,
    200,
  );
  await post("detachOffer", { id: oid }, admin);
  assert.equal((await post("deleteMaster", mid, admin)).status, 200);
  assert.equal(
    (await db.query("select * from masters where id=$1", [mid])).rows.length,
    0,
  );
  assert.equal(
    (await db.query("select * from works where mid=$1", [mid])).rows.length,
    0,
  );
  const archived = (
    await db.query<{ mid: number | null; status: string; master_name: string }>(
      "select mid,status,master_name from visits where oid=$1",
      [oid],
    )
  ).rows[0];
  assert.deepEqual(archived, {
    mid: null,
    status: "cancel",
    master_name: "Удаляемый мастер",
  });
  assert.equal((await post("deleteOffer", { id: oid }, admin)).status, 200);
  if (process.env.UI_CHECK) {
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of [
          "services",
          "masters",
          "masters/1",
          "portfolio",
          "contacts",
          "booking",
          "profile",
          "profile/appointments",
          "admin",
        ]) {
          await page.goto(origin + "/" + route);
          await page.locator("footer").waitFor({ timeout: 3000 });
          assert.ok(
            await page.evaluate(
              () =>
                Math.abs(
                  document.querySelector("footer")!.getBoundingClientRect()
                    .bottom - document.documentElement.scrollHeight,
                ) < 2,
            ),
            route + " footer " + width,
          );
        }
        await page.goto(origin);
        await page.waitForLoadState("networkidle");
        await page.screenshot({ path: ".next/home" + width + ".png" });
        assert.ok(
          await page.evaluate(
            () =>
              document.querySelector(".gallery")!.getBoundingClientRect().top >
              document.querySelector(".team")!.getBoundingClientRect().top,
          ),
        );
        assert.ok(
          await page.evaluate(() =>
            Array.from(document.images).every((i) => i.naturalWidth > 0),
          ),
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await page.locator(".service").first().click();
        await page.locator(".calendarGrid").waitFor();
        if (await page.locator(".calendarGrid button").first().getAttribute("aria-label") !== date.slice(0,8)+"01")
          await page.getByLabel("Следующий месяц").click();
        await page.getByLabel(date,{exact:true}).click({timeout:5000});
        await page.getByText("12:00", { exact: true }).click({ timeout: 5000 });
        await page.getByText("Войти через Telegram").waitFor({ timeout: 4000 });
      }
      await page
        .context()
        .addCookies([{ url: origin, name: "sid", value: admin }]);
      await page.goto(origin + "/");
      await page.getByRole("link", { name: "Админ", exact: true }).waitFor();
      await page.goto(origin + "/admin");
      await page
        .getByRole("button", { name: "График", exact: true })
        .click({ timeout: 5000 });
      await page.getByText("Период онлайн-записи").waitFor({ timeout: 4000 });
      await page.getByRole("button", { name: "Услуги", exact: true }).click();
      await page.getByRole("button", { name: "Мария", exact: true }).click();
      await page
        .getByText("Стрижка и укладка", { exact: true })
        .first()
        .waitFor({ timeout: 4000 });
      const form = page.locator(".editCard").last();
      await form.locator("[name=title]").fill("Пробная услуга");
      await form.getByLabel("Цена в рублях").fill("3500");
      assert.match(
        await form.getByLabel("Цена в рублях").inputValue(),
        /3\s500/,
      );
      await form.getByRole("radio", { name: "Сердце" }).check();
      await form.getByRole("button", { name: "Сохранить" }).click();
      await page
        .getByRole("heading", { name: "Пробная услуга" })
        .waitFor({ timeout: 4000 });
      await page.getByRole("button", { name: "Контакты", exact: true }).click();
      await page.getByLabel("Адрес").fill("Пример адреса");
      await page
        .getByLabel("Ссылка на Яндекс Карты")
        .fill("https://yandex.ru/maps/?ll=37.62%2C55.75&z=16");
      await page.getByRole("button", { name: "Сохранить" }).click();
      await page
        .getByText("Сохранено", { exact: true })
        .waitFor({ timeout: 4000 });
      await page.goto(origin + "/contacts");
      assert.match(await page.locator("main").innerText(), /Пример адреса/);
      assert.match(
        (await page
          .locator('iframe[title="Расположение на Яндекс Картах"]')
          .getAttribute("src")) || "",
        /map-widget\/v1/,
      );
      await page.goto(origin + "/services");
      await page
        .locator(".service")
        .filter({ hasText: "Пробная услуга" })
        .locator(".lucide-heart")
        .waitFor({ timeout: 4000 });
      await page.goto(origin + "/portfolio");
      await page.getByRole("button", { name: "Следующая работа" }).click();
      assert.equal(
        await page.locator(".slideControls span").first().textContent(),
        "2 / 2",
      );
      await page.locator(".thumb").first().click();
      await page.locator("dialog").waitFor({ timeout: 4000 });
      await page.keyboard.press("Escape");
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
  await db.exec("insert into alerts(mid,body) select 1,'older-'||i from generate_series(1,110) i");
  assert.match(await get("/admin?notifications=2",admin),/older-1</);
  assert.doesNotMatch(await get("/admin?notifications=2",master),/older-1</);
  const credentials = {
    token: "12345:abcdefghijklmnopqrstuvwxyz",
    admins: ["2"],
  };
  assert.equal((await post("configureBot", credentials)).status, 403);
  assert.equal(
    (await post("setupBot", { ...credentials, setupKey: "wrong" })).status,
    403,
  );
  assert.equal(
    (await post("configureBot", { ...credentials, admins: [] }, admin)).status,
    200,
  );
  assert.equal(
    (await post("configureBot", { ...credentials, admins: ["bad"] }, admin))
      .status,
    400,
  );
  assert.equal((await post("configureBot", credentials, admin)).status, 200);
  assert.equal((await post("configureBot", { token: "", admins: ["3"] }, admin)).status, 200);
  assert.deepEqual((await db.query("select tg from admin_ids order by tg")).rows, [{tg:"2"},{tg:"3"}]);
  assert.equal((await post("removeAdmin", "2", admin)).status, 400);
  assert.equal((await post("removeAdmin", "3", sid)).status, 403);
  assert.equal((await post("removeAdmin", "3", admin)).status, 200);
  const stored = (
    await db.query<{ credentials: string }>(
      "select credentials from telegram_settings",
    )
  ).rows[0].credentials;
  assert.ok(!stored.includes(credentials.token));
  assert.match((await post("start", {})).body.url, /test_lazur_bot/);
  await db.exec(
    "update users set role='client' where role='admin';delete from admin_ids",
  );
  assert.deepEqual((await post("slots", p)).body, []);
  assert.equal(
    (await post("setupBot", { ...credentials, setupKey: "b".repeat(64) }))
      .status,
    200,
  );
  assert.equal((await db.query("select * from admin_ids")).rows.length, 1);
});
