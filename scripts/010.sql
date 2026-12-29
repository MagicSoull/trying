create table if not exists media_objects (
  key text primary key check (key ~ '^[a-f0-9]{64}\.webp$'),
  body bytea not null check (octet_length(body) <= 4000000),
  created_at timestamptz not null default now()
);
