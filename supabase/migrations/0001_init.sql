-- EvalLens schema: apps, test sets, runs, per-test results. Owner-only RLS on every table.
-- Shared links are served by the backend with the service-role key (read-only), never by opening RLS.

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.ai_apps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  app_type text not null check (app_type in ('chatbot', 'rag')),
  url text not null,
  method text not null default 'POST',
  headers jsonb not null default '{}',      -- v1 never stores header values (they may be secrets)
  body_template text not null,
  response_path text not null,
  description jsonb not null default '{}',  -- purpose, users, never_do
  created_at timestamptz not null default now(),
  unique (user_id, url)
);

create table public.test_sets (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.ai_apps on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  tests jsonb not null,                     -- [{id, question, expected_answer, category, source_excerpt}]
  created_at timestamptz not null default now()
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.ai_apps on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  test_set_id uuid references public.test_sets on delete set null,
  label text,
  status text not null default 'done',
  overall_score numeric,
  metrics jsonb not null,
  share_token text unique,                  -- null = private
  created_at timestamptz not null default now()
);

create table public.results (
  id bigserial primary key,
  run_id uuid not null references public.runs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  test_id text,
  question text,
  expected_answer text,
  category text,
  actual_answer text,
  passed boolean,
  score numeric,
  reason text,
  graded_by text check (graded_by in ('cheap', 'ai')),
  latency_ms int,
  error text,
  details jsonb not null default '{}'       -- hallucination, relevance, completeness, groundedness, repeats
);

create index runs_app_created_idx on public.runs (app_id, created_at desc);
create index runs_user_created_idx on public.runs (user_id, created_at desc);
create index results_run_idx on public.results (run_id);

-- RLS: owner-only on every table
alter table public.profiles  enable row level security;
alter table public.ai_apps   enable row level security;
alter table public.test_sets enable row level security;
alter table public.runs      enable row level security;
alter table public.results   enable row level security;

create policy own_profiles on public.profiles  for all using ((select auth.uid()) = id)      with check ((select auth.uid()) = id);
create policy own_apps     on public.ai_apps   for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_sets     on public.test_sets for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_runs     on public.runs      for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_results  on public.results   for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Create a profile row on signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
