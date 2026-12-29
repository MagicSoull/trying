alter table visits add column if not exists master_name text;
update visits v set master_name=m.name from masters m where v.mid=m.id and v.master_name is null;
alter table visits alter column mid drop not null;
alter table visits drop constraint if exists visits_mid_fkey;
alter table visits add constraint visits_mid_fkey foreign key(mid) references masters(id) on delete set null;
alter table visits drop constraint if exists visits_oid_fkey;
alter table visits add constraint visits_oid_fkey foreign key(oid) references offers(id) on delete set null;
alter table alerts drop constraint if exists alerts_mid_fkey;
alter table alerts add constraint alerts_mid_fkey foreign key(mid) references masters(id) on delete set null;
