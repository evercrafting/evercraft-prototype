-- An opt-in calibration signal. No identities, deck contents, raw events or notes.
create table public.score_pilot_totals (
  day date not null,
  plan text not null check (plan in ('tokens','aristocrats','combat','spells','lands','enchantments','artifacts','graveyard','other','unclear')),
  outcome text not null check (outcome in ('complete','incomplete')),
  score_band smallint not null check (score_band between 0 and 10),
  total integer not null default 1 check (total between 1 and 1000),
  primary key (day, plan, outcome, score_band)
);
alter table public.score_pilot_totals enable row level security;
revoke all on public.score_pilot_totals from public, anon, authenticated;
grant select, insert, update on public.score_pilot_totals to service_role;

create function public.record_score_pilot_contribution(p_plan text, p_outcome text, p_score_band smallint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  today date := (pg_catalog.now() at time zone 'utc')::date;
  changed integer;
begin
  if p_plan is null or p_plan not in ('tokens','aristocrats','combat','spells','lands','enchantments','artifacts','graveyard','other','unclear')
    or p_outcome is null or p_outcome not in ('complete','incomplete')
    or p_score_band is null or p_score_band not between 0 and 10 then
    return false;
  end if;
  -- Serialize the daily quota check without recording any identity or IP address.
  perform pg_catalog.pg_advisory_xact_lock(604271, today - date '2026-01-01');
  if (select coalesce(sum(total), 0) from public.score_pilot_totals where day = today) >= 5000 then
    return false;
  end if;
  insert into public.score_pilot_totals (day,plan,outcome,score_band)
  values (today,p_plan,p_outcome,p_score_band)
  on conflict (day,plan,outcome,score_band)
  do update set total = score_pilot_totals.total+1
    where score_pilot_totals.total < 1000;
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function public.record_score_pilot_contribution(text,text,smallint) from public, anon, authenticated;
grant execute on function public.record_score_pilot_contribution(text,text,smallint) to service_role;
