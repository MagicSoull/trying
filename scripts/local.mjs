import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync } from "node:fs";
const db = await PGlite.create({ extensions: { btree_gist } });
for (const path of ["scripts/001.sql", "tests/seed.sql"])
  await db.exec(readFileSync(path, "utf8"));
await new PGLiteSocketServer({ db, port: 55491, host: "127.0.0.1" }).start();
console.log("postgres://postgres@127.0.0.1:55491/postgres");
