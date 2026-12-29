do $$
declare
  names text[]:=array['Елена Морозова','Ирина Соколова','Софья Иванова','Вера Петрова','Ольга Синицына','Алиса Белова','Марина Орлова','Полина Крылова'];
  i int; person int; t record;
begin
for i in 1..15 loop
  select id into person from users where name=names[(i-1)%8+1] and tg is null;
  if person is null then insert into users(name) values(names[(i-1)%8+1]) returning id into person; end if;
  select o.*,slot into t from offers o join masters m on o.mid=m.id
  cross join generate_series(1,45) n
  cross join lateral (select (now() at time zone 'Europe/Moscow')::date + (case when i<=5 then -n else n end) as day) d
  cross join lateral generate_series(m.opens,m.closes-o.minutes-o.gap,120) x
  cross join lateral (select (d.day+x*interval '1 minute') at time zone 'Europe/Moscow' as slot) s
  where m.active and o.active and extract(isodow from d.day)=any(m.days)
  and not exists(select from visits v where v.mid=m.id and status!='cancel' and v.start_at<slot+(o.minutes+o.gap)*interval '1 minute' and v.end_at>slot)
  order by n,(o.id+i)%4,x limit 1;
  if found then
    insert into visits(uid,mid,oid,title,price,minutes,start_at,end_at,status)
    values(person,t.mid,t.id,t.title,t.price,t.minutes,t.slot,t.slot+(t.minutes+t.gap)*interval '1 minute',case when i<=5 then 'done' when i%2=0 then 'new' else 'confirmed' end);
  end if;
end loop;
end $$;
