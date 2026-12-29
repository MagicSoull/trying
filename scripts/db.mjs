import pg from "pg";
import { readFileSync } from "node:fs";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("begin");
  await db.query(readFileSync("scripts/001.sql", "utf8"));
  await db.query(readFileSync("scripts/002.sql", "utf8"));
  await db.query(readFileSync("scripts/003.sql", "utf8"));
  await db.query(readFileSync("scripts/004.sql", "utf8"));
  await db.query(readFileSync("scripts/005.sql", "utf8"));
  await db.query(readFileSync("scripts/006.sql", "utf8"));
  await db.query(readFileSync("scripts/007.sql", "utf8"));
  await db.query(readFileSync("scripts/008.sql", "utf8"));
  await db.query(readFileSync("scripts/009.sql", "utf8"));
  await db.query(readFileSync("scripts/010.sql", "utf8"));
  await db.query(readFileSync("scripts/011.sql", "utf8"));
  await db.query(readFileSync("scripts/012.sql", "utf8"));
  await db.query(readFileSync("scripts/013.sql", "utf8"));
  await db.query(readFileSync("scripts/014.sql", "utf8"));
  const [action, id] = process.argv.slice(2);
  if (action === "admin") {
    if (
      !/^\d+$/.test(id) ||
      !(
        await db.query(
          "update users set role='admin' where tg=$1 and role='client'",
          [id],
        )
      ).rowCount
    )
      throw Error("Сначала войдите через Telegram и проверьте ID");
  }
  if (action === "admin")
    await db.query(
      "insert into admin_ids(tg) values($1) on conflict do nothing",
      [id],
    );
  if (action === "seed" && process.env.ALLOW_FIXTURES === "yes")
    await db.query(readFileSync("tests/seed.sql", "utf8"));
  await db.query("commit");
} finally {
  await db.end();
}
