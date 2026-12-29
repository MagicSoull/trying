alter table offers add column if not exists icon text;
create table if not exists contacts(singleton boolean primary key default true check(singleton),address text not null,phone text not null,email text not null);
