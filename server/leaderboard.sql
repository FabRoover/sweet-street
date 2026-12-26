-- For a new installation, set the SHA-256 digest of STREET_KEY in the
-- single settings row after setup. Do not put the key in the client.
create schema street_private;
revoke all on schema street_private from public,anon,authenticated;
create table street_private.settings(singleton boolean primary key default true check(singleton),key_hash bytea not null);
create table street_private.runs(
 id text primary key check(length(id) between 32 and 64),
 name text not null check(char_length(name) between 1 and 14),
 points integer not null check(points between 0 and 12000),
 mode integer not null check(mode between 1 and 4),
 created_at timestamptz not null default now()
);
alter table street_private.runs enable row level security;
alter table street_private.settings enable row level security;
revoke all on street_private.runs,street_private.settings from public,anon,authenticated;
create index street_by_score on street_private.runs(mode,points desc,created_at,id);
create function street_private.record(passcode text,category integer,run_id text,nickname text,centis integer)
returns table(name text, points integer, mode integer)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from street_private.settings where key_hash=pg_catalog.sha256(pg_catalog.convert_to(passcode,'UTF8'))) then
    raise insufficient_privilege using message='Game server only';
  end if;
  if run_id is not null then
    insert into street_private.runs(id,name,points,mode)
    values(run_id,nickname,centis,category) on conflict(id) do nothing;
    delete from street_private.runs where id in
      (select r.id from street_private.runs r where r.mode=category order by r.points desc,r.created_at,r.id offset 500 limit 50);
  end if;
  return query select r.name,r.points,r.mode from street_private.runs r where r.mode=category order by r.points desc,r.created_at,r.id limit 25;
end;
$$;
create function public.street_ranks(passcode text,category integer,run_id text,nickname text,centis integer)
returns table(name text,points integer,mode integer)
language sql security invoker set search_path='' as $$
  select * from street_private.record(passcode,category,run_id,nickname,centis);
$$;
revoke all on function street_private.record(text,integer,text,text,integer) from public,authenticated,anon;
revoke all on function public.street_ranks(text,integer,text,text,integer) from public,authenticated,anon;
grant usage on schema street_private to anon;
grant execute on function street_private.record(text,integer,text,text,integer) to anon;
grant execute on function public.street_ranks(text,integer,text,text,integer) to anon;

-- Independent boards for Chaos and Sweet Apocalypse. Keep the original
-- Classic table and RPC intact for existing scores and older clients.
create table street_private.party_runs(
  id text primary key check(length(id) between 32 and 64),
  game text not null check(game in ('chaos','apocalypse')),
  mode integer not null check(mode between 1 and 4),
  names text[] not null,
  points integer not null,
  -- Chaos has 120s of play, one 15s double zone and a 2s landmark.
  constraint party_runs_points_check check(points between 0 and case when game='chaos' then 13700 else 12000 end),
  created_at timestamptz not null default now(),
  check(array_ndims(names)=1 and array_lower(names,1)=1 and array_position(names,null) is null),
  check(cardinality(names)=case when game='chaos' then 1 else greatest(2,mode) end),
  check('' <> all(names) and char_length(array_to_string(names,'')) <= cardinality(names)*14)
);
alter table street_private.party_runs enable row level security;
revoke all on street_private.party_runs from public,authenticated,anon;
create index party_by_score on street_private.party_runs(game,mode,points desc,created_at,id);

create function street_private.party_record(passcode text,game_kind text,category integer,run_id text,roster text[],amount integer)
returns table(name text,names text[],points integer,mode integer)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from street_private.settings where key_hash=pg_catalog.sha256(pg_catalog.convert_to(passcode,'UTF8'))) then
    raise insufficient_privilege using message='Game server only';
  end if;
  if run_id is not null then
    insert into street_private.party_runs(id,game,mode,names,points)
      values(run_id,game_kind,category,roster,amount) on conflict(id) do nothing;
    delete from street_private.party_runs where id in
      (select r.id from street_private.party_runs r where r.game=game_kind and r.mode=category
       order by r.points desc,r.created_at,r.id offset 500 limit 50);
  end if;
  return query select pg_catalog.array_to_string(r.names,' & '),r.names,r.points,r.mode
    from street_private.party_runs r where r.game=game_kind and r.mode=category
    order by r.points desc,r.created_at,r.id limit 25;
end;
$$;
create function public.street_party_ranks(passcode text,game_kind text,category integer,run_id text,roster text[],amount integer)
returns table(name text,names text[],points integer,mode integer)
language sql security invoker set search_path='' as $$
  select * from street_private.party_record(passcode,game_kind,category,run_id,roster,amount);
$$;
revoke all on function street_private.party_record(text,text,integer,text,text[],integer) from public,authenticated,anon;
revoke all on function public.street_party_ranks(text,text,integer,text,text[],integer) from public,authenticated,anon;
grant execute on function street_private.party_record(text,text,integer,text,text[],integer) to anon;
grant execute on function public.street_party_ranks(text,text,integer,text,text[],integer) to anon;

-- Endless survival. Apply just this block on an existing installation.
-- The original four-wave scores and both previous RPCs remain untouched.
create table street_private.survival_runs(
  id text primary key check(length(id) between 32 and 64),
  mode integer not null check(mode between 1 and 4),
  names text[] not null,
  millis bigint not null check(millis > 0),
  wave integer not null check(wave > 0),
  points integer not null check(points >= 0),
  created_at timestamptz not null default now(),
  check(array_ndims(names)=1 and array_lower(names,1)=1 and array_position(names,null) is null),
  check(cardinality(names)=greatest(2,mode)),
  check('' <> all(names) and char_length(array_to_string(names,'')) <= cardinality(names)*14)
);
alter table street_private.survival_runs enable row level security;
revoke all on street_private.survival_runs from public,authenticated,anon;
create index survival_by_time on street_private.survival_runs(mode,millis desc,points desc,created_at,id);

create function street_private.survival_record(passcode text,category integer,run_id text,roster text[],elapsed_ms bigint,wave_no integer,smashes integer)
returns table(name text,names text[],points integer,mode integer,millis bigint,wave integer)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from street_private.settings where key_hash=pg_catalog.sha256(pg_catalog.convert_to(passcode,'UTF8'))) then
    raise insufficient_privilege using message='Game server only';
  end if;
  if run_id is not null then
    insert into street_private.survival_runs(id,mode,names,millis,wave,points)
      values(run_id,category,roster,elapsed_ms,wave_no,smashes) on conflict(id) do nothing;
    delete from street_private.survival_runs where id in
      (select r.id from street_private.survival_runs r where r.mode=category
       order by r.millis desc,r.points desc,r.created_at,r.id offset 500 limit 50);
  end if;
  return query select pg_catalog.array_to_string(r.names,' & '),r.names,r.points,r.mode,r.millis,r.wave
    from street_private.survival_runs r where r.mode=category
    order by r.millis desc,r.points desc,r.created_at,r.id limit 25;
end;
$$;
create function public.street_survival_ranks(passcode text,category integer,run_id text,roster text[],elapsed_ms bigint,wave_no integer,smashes integer)
returns table(name text,names text[],points integer,mode integer,millis bigint,wave integer)
language sql security invoker set search_path='' as $$
  select * from street_private.survival_record(passcode,category,run_id,roster,elapsed_ms,wave_no,smashes);
$$;
revoke all on function street_private.survival_record(text,integer,text,text[],bigint,integer,integer) from public,authenticated,anon;
revoke all on function public.street_survival_ranks(text,integer,text,text[],bigint,integer,integer) from public,authenticated,anon;
grant execute on function street_private.survival_record(text,integer,text,text[],bigint,integer,integer) to anon;
grant execute on function public.street_survival_ranks(text,integer,text,text[],bigint,integer,integer) to anon;

-- Duck Duck Dash. Apply just this block to an existing game.
-- Whole duck points use their own table, never the Classic centisecond records.
create table street_private.duck_runs(
 id text primary key check(length(id) between 32 and 64),
 name text not null check(char_length(name) between 1 and 14),
 points integer not null check(points between 0 and 12000),
 mode integer not null check(mode between 1 and 4),
 created_at timestamptz not null default now()
);
alter table street_private.duck_runs enable row level security;
revoke all on street_private.duck_runs from public,anon,authenticated;
create index duck_by_score on street_private.duck_runs(mode,points desc,created_at,id);
create function street_private.duck_record(passcode text,category integer,run_id text,nickname text,amount integer)
returns table(name text, points integer, mode integer)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from street_private.settings where key_hash=pg_catalog.sha256(pg_catalog.convert_to(passcode,'UTF8'))) then
    raise insufficient_privilege using message='Game server only';
  end if;
  if run_id is not null then
    insert into street_private.duck_runs(id,name,points,mode)
    values(run_id,nickname,amount,category) on conflict(id) do nothing;
    delete from street_private.duck_runs where id in
      (select r.id from street_private.duck_runs r where r.mode=category order by r.points desc,r.created_at,r.id offset 500 limit 50);
  end if;
  return query select r.name,r.points,r.mode from street_private.duck_runs r where r.mode=category order by r.points desc,r.created_at,r.id limit 25;
end;
$$;
create function public.street_duck_ranks(passcode text,category integer,run_id text,nickname text,amount integer)
returns table(name text,points integer,mode integer)
language sql security invoker set search_path='' as $$
  select * from street_private.duck_record(passcode,category,run_id,nickname,amount);
$$;
revoke all on function street_private.duck_record(text,integer,text,text,integer) from public,authenticated,anon;
revoke all on function public.street_duck_ranks(text,integer,text,text,integer) from public,authenticated,anon;
grant execute on function street_private.duck_record(text,integer,text,text,integer) to anon;
grant execute on function public.street_duck_ranks(text,integer,text,text,integer) to anon;
