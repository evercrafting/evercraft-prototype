create table public.analysis_contribution_totals (
  day date not null default current_date,
  event text not null check (event in ('deck-analysis', 'card-scan')),
  plan text not null check (plan in ('tokens', 'aristocrats', 'combat', 'spells', 'lands', 'enchantments', 'artifacts', 'graveyard', 'other', 'unclear', 'none')),
  outcome text not null check (outcome in ('complete', 'incomplete', 'matched', 'reviewed', 'needs-search')),
  score_band smallint not null check (score_band between -1 and 10),
  total integer not null default 1 check (total between 1 and 1000000),
  primary key (day, event, plan, outcome, score_band),
  check (
    (event='deck-analysis' and plan<>'none' and outcome in ('complete','incomplete') and score_band>=0)
    or
    (event='card-scan' and plan='none' and outcome in ('matched','reviewed','needs-search') and score_band=-1)
  )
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
