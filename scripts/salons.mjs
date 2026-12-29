import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
const root = ".env.salons/";
const sites = JSON.parse(readFileSync(root + "sites.json", "utf8"));
const children = [];
process.on("exit", () => children.forEach((child) => child.kill()));
for (const [i, site] of sites.entries()) {
  const port = 3211 + i,
    sqlPort = 15421 + i;
  const db = await PGlite.create(root + site.handle + "/db", {
    extensions: { btree_gist },
  });
  for (const file of readdirSync("scripts")
    .filter((f) => /^\d+\.sql$/.test(f))
    .sort())
    await db.exec(readFileSync("scripts/" + file, "utf8"));
  if (!(await db.query("select id from masters")).rows.length)
    await db.transaction(async (tx) => {
      const {
        handle,
        channel,
        name,
        title,
        accent,
        text,
        bio,
        address,
        services,
        photos,
        prices,
      } = site;
      const {
        rows: [{ id }],
      } = await tx.query(
        "insert into masters(name,bio,days,window_mode) values($1,$2,'{}',true) returning id",
        [name, bio],
      );
      await tx.query(
        "insert into contacts(address,phone,email,social_links) values($1,'','',$2::jsonb)",
        [
          address,
          JSON.stringify([handle, channel].map((h) => "https://t.me/" + h)),
        ],
      );
      for (const [j, label] of services.entries())
        await tx.query(
          "insert into offers(mid,title,price,minutes,gap,icon) values($1,$2,$3,null,0,$4)",
          [
            id,
            label,
            prices?.[j] ?? null,
            /ресниц|бровей/.test(label)
              ? "eye"
              : ["brush", "gem", "palette", "flower", "stars", "sun"][j],
          ],
        );
      for (const pic of [...photos].reverse()) {
        const body = await sharp(root + handle + "/" + pic + ".jpg")
          .rotate()
          .webp({ quality: 92 })
          .toBuffer();
        const save = async () => {
          const key = randomBytes(32).toString("hex") + ".webp";
          await tx.query("insert into media_objects(key,body) values($1,$2)", [
            key,
            body,
          ]);
          return key;
        };
        await tx.query("insert into works(mid,key) values($1,$2)", [
          id,
          await save(),
        ]);
        if (pic === photos[0])
          await tx.query(
            "update branding set name=$1,hero_title=$2,hero_accent=$3,hero_text=$4,hero_image=$5",
            [handle, title, accent, text, await save()],
          );
      }
    });
  await new PGLiteSocketServer({
    db,
    port: sqlPort,
    host: "127.0.0.1",
    maxConnections: 4,
  }).start();
  const url = "http://127.0.0.1:" + port;
  children.push(
    spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL:
            "postgres://postgres@127.0.0.1:" + sqlPort + "/postgres",
          APP_URL: url,
          BOOKING_HANDLE: site.handle,
          SALON_TZ: site.zone,
          DB_MEDIA: "true",
          PG_MAX: "1",
          SETUP_KEY: "",
          BOT_TOKEN: "",
          BOT_NAME: "",
          WEBHOOK_SECRET: "",
          PUBLIC_SITE_URL: "",
        },
      },
    ),
  );
  console.log(site.handle, url);
}
