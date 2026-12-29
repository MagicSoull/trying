import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync } from "node:fs";
const port = process.env.LOCAL_PREVIEW ? 55493 : 55491;
const db = await PGlite.create({ extensions: { btree_gist } });
for (const path of [
  "scripts/001.sql",
  "scripts/002.sql",
  "scripts/003.sql",
  "scripts/004.sql",
  "scripts/005.sql",
  "scripts/006.sql",
  "scripts/007.sql",
  "scripts/008.sql",
  "scripts/009.sql",
  "tests/seed.sql",
])
  await db.exec(readFileSync(path, "utf8"));
for (const tg of new Set(
  (process.env.ADMIN_TG || "").split(",").map((id) => id.trim()),
)) {
  if (!process.env.LOCAL_PREVIEW || !/^\d{1,20}$/.test(tg)) continue;
  await db.query(
    "insert into users(tg,name,role) values($1,'Администратор','admin')",
    [tg],
  );
}
await db.exec(
  "insert into admin_ids(tg) select tg from users where role='admin' and tg is not null on conflict do nothing",
);
if (process.env.LOCAL_PREVIEW)
  await db.exec(readFileSync("tests/visits.sql", "utf8"));
await new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 8 }).start();
console.log("postgres://postgres@127.0.0.1:" + port + "/postgres");
