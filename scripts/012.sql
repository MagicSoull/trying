alter table masters add column if not exists window_mode boolean not null default false;
create table if not exists booking_windows (
  mid int not null references masters(id) on delete cascade,
  day date not null,
  minute int not null check (minute >= 0 and minute < 1440 and minute % 15 = 0),
  primary key (mid,day,minute)
);
