alter table alerts add column if not exists visit_id int references visits(id) on delete set null;
