-- Synthetic QA project only, not production.
create table public.score_role_stage_totals (
  week_start date not null,
  card uuid not null,
  model text not null check (model='plan-3.0.0'),
  plan text not null check (plan in ('tokens','aristocrats','combat','spells','lands','enchantments','artifacts','graveyard','other','unclear')),
  role text not null check (role in ('ramp','draw','tutor','removal','wipe','wipe1','counter','protection','recursion','token','doubler','anthem','finisher','drain','stax','lifegain','payoff','rebuild','altwin','extra','mld')),
  total integer not null default 1 check (total between 1 and 300),
  primary key (week_start,card,model,plan,role)
);
alter table public.score_role_stage_totals enable row level security;
revoke all on public.score_role_stage_totals from public, anon, authenticated;
grant select, insert, update on public.score_role_stage_totals to service_role;
create function public.record_score_role_stage(p_card uuid,p_model text,p_plan text,p_role text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare monday date := pg_catalog.date_trunc('week', pg_catalog.now() at time zone 'UTC')::date;
wrote integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(604272,monday-date '2026-01-01');
  if (select coalesce(sum(total),0) from public.score_role_stage_totals where week_start=monday)>=2500 then
    return false;
  end if;
  insert into public.score_role_stage_totals(week_start,card,model,plan,role)
  values(monday,p_card,p_model,p_plan,p_role)
  on conflict(week_start,card,model,plan,role)
  do update set total=score_role_stage_totals.total+1 where score_role_stage_totals.total<300;
  get diagnostics wrote=row_count;
  return wrote=1;
end;
$$;
revoke all on function public.record_score_role_stage(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.record_score_role_stage(uuid,text,text,text) to service_role;
