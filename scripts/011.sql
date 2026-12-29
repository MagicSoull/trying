alter table contacts add column if not exists social_links jsonb not null default '[]'::jsonb
  check (jsonb_typeof(social_links) = 'array');
