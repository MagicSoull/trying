const fs = require("node:fs");
const real = global.fetch;
global.fetch = async (input, init) => {
  if (String(input).startsWith("https://api.telegram.org/")) {
    if (String(input) !== "https://api.telegram.org/bottest/sendMessage")
      throw Error("Unexpected bot endpoint");
    fs.appendFileSync(".next/telegram-test.jsonl", init.body + "\n");
    return Response.json({ ok: true });
  }
  return real(input, init);
};
