import { sql as s } from "drizzle-orm";
import { run, type Run } from "./db";
import { botConfig } from "./telegram";

type Notice = {
  notice: unknown;
  client: number;
  toAdmins: boolean;
  toClient: boolean;
  action: string;
  masterName?: string;
};
export async function enqueue(q: Run, items: Notice[]) {
  for (const item of items) {
    await q(s`insert into telegram_queue(tg,admin_only,body)
      select u.tg,u.id<> ${item.client},
      concat(coalesce(b.name,'Студия'),' · ',coalesce(m.name,${item.masterName || ""}),chr(10),
        case when u.id=${item.client} then concat(${item.action}::text,chr(10),substr(a.body,strpos(a.body,' · ')+3)) else a.body end)
      from alerts a left join masters m on m.id=a.mid left join branding b on true
      cross join users u where a.id=${item.notice} and u.tg is not null and
      ((${item.toAdmins} and exists(select from admin_ids ai where ai.tg=u.tg)) or
       (${item.toClient} and u.id=${item.client}))`);
  }
}

// Reserve one message per chat. Concurrent workers cannot claim a live lease.
export async function deliver() {
  const bot = await botConfig(run);
  if (!bot) return;
  await run(s`delete from telegram_queue where created < now()-interval '48 hours'
    or (admin_only and not exists(select from admin_ids where admin_ids.tg=telegram_queue.tg))`);
  const deadline = Date.now() + 18000;
  for (let i = 0; i < 10 && Date.now() < deadline; i++) {
    const rows =
      await run(s`update telegram_queue set due=now()+interval '60 seconds',attempts=attempts+1
      where id in (select q.id from telegram_queue q where q.due<=now()
        and not exists(select from telegram_queue prev where prev.tg=q.tg and prev.id<q.id)
        order by q.id limit 8 for update skip locked) returning *`);
    if (!rows.length) break;
    let quick = false;
    await Promise.all(
      rows.map(async (row) => {
        let retry = 0;
        try {
          const response = await fetch(
            "https://api.telegram.org/bot" + bot.token + "/sendMessage",
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ chat_id: row.tg, text: row.body }),
              signal: AbortSignal.timeout(6000),
            },
          );
          const data = await response.json();
          if (!(response.ok && data.ok)) {
            retry = Number(data.parameters?.retry_after) || 0;
            throw Error();
          }
        } catch {
          const n = Number(row.attempts);
          const delay = Math.max(
            retry,
            n === 1 ? 1 : Math.min(3600, 15 * 2 ** Math.min(n, 8)),
          );
          console.warn("Telegram retry", row.id, n, delay);
          await run(
            s`update telegram_queue set due=now()+${delay}::int*interval '1 second' where id=${row.id}`,
          );
          if (delay === 1) quick = true;
          return;
        }
        await run(s`delete from telegram_queue where id=${row.id}`);
      }),
    );
    if (quick) await new Promise((resolve) => setTimeout(resolve, 1100));
  }
}
