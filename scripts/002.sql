alter table users add column if not exists renamed boolean not null default false;
create table if not exists shifts(mid int references masters,day date,opens int not null,closes int not null,offday boolean not null,primary key(mid,day));
create table if not exists policy(singleton boolean primary key default true check(singleton),horizon int not null default 90 check(horizon between 0 and 365),from_day date,to_day date);
insert into policy(singleton) values(true) on conflict do nothing;
