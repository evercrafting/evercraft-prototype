create table public.analysis_contribution_totals (
  day date not null default current_date,
  event text not null check (event = 'deck-analysis'),
  plan text not null check (plan in ('tokens', 'aristocrats', 'combat', 'spells', 'lands', 'enchantments', 'artifacts', 'graveyard', 'other', 'unclear')),
  outcome text not null check (outcome in ('complete', 'incomplete')),
  score_band smallint not null check (score_band between 0 and 10),
  total integer not null default 1 check (total between 1 and 1000000),
  primary key (day, event, plan, outcome, score_band)
);

alter table public.analysis_contribution_totals enable row level security;
revoke all on public.analysis_contribution_totals from public, anon, authenticated;
grant select, insert, update on public.analysis_contribution_totals to service_role;

create function public.record_analysis_contribution(p_event text, p_plan text, p_outcome text, p_score_band smallint)
returns void language sql security invoker set search_path = '' as $$
  insert into public.analysis_contribution_totals (day, event, plan, outcome, score_band)
  values ((now() at time zone 'utc')::date, p_event, p_plan, p_outcome, p_score_band)
  on conflict (day, event, plan, outcome, score_band)
  do update set total = analysis_contribution_totals.total + 1
    where analysis_contribution_totals.total < 1000000;
$$;

revoke all on function public.record_analysis_contribution(text,text,text,smallint) from public, anon, authenticated;
grant execute on function public.record_analysis_contribution(text,text,text,smallint) to service_role;
