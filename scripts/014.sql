create table if not exists telegram_queue (
 id bigserial primary key, tg text not null, admin_only boolean not null,
 body text not null, attempts int not null default 0,
 due timestamptz not null default now(), created timestamptz not null default now()
);
create index if not exists telegram_due on telegram_queue(due);
create index if not exists visits_start on visits(start_at);
create index if not exists alerts_recent on alerts(created desc,id desc);
