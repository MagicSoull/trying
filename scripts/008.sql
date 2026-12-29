create table if not exists telegram_settings(singleton boolean primary key default true check(singleton),bot_name text not null,credentials text not null);
create table if not exists admin_ids(tg text primary key check(tg ~ '^[0-9]{1,20}$'));
insert into admin_ids(tg) select tg from users where role='admin' and tg is not null on conflict do nothing;
