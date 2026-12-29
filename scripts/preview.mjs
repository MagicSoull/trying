import { spawn } from "node:child_process";
process.env.LOCAL_PREVIEW = "1";
await import("./local.mjs");
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3180"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: "postgres://postgres@127.0.0.1:55493/postgres",
      APP_URL: "http://127.0.0.1:3180",
      PG_MAX: "1",
      BOT_TOKEN: "",
      WEBHOOK_SECRET: "",
      S3_BUCKET: "",
    },
  },
);
child.on("exit", (code) => process.exit(code ?? 0));
process.on("exit", () => child.kill());
