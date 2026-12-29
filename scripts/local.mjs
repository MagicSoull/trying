import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync } from "node:fs";
const port = process.env.LOCAL_PREVIEW ? 55493 : 55491;
const db = await PGlite.create({ extensions: { btree_gist } });
for (const path of ["scripts/001.sql", "tests/seed.sql"])
  await db.exec(readFileSync(path, "utf8"));
if (
  process.env.LOCAL_PREVIEW &&
  /^\d{1,20}$/.test(process.env.ADMIN_TG || "")
) {
  await db.query(
    "insert into users(tg,name,role) values($1,'Администратор','admin')",
    [process.env.ADMIN_TG],
  );
}
await new PGLiteSocketServer({ db, port, host: "127.0.0.1" }).start();
console.log("postgres://postgres@127.0.0.1:" + port + "/postgres");
