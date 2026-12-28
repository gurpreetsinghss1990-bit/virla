-- Store each user's latest AI Wellness plan so the backend/admin can see
-- who has taken a plan and the plan survives reinstall or device change.
create table if not exists public.ai_wellness_plans (
  user_id text primary key references public.users(id) on delete cascade,
  age text not null default '',
  gender text not null default '',
  height text not null default '',
  weight text not null default '',
  fitness_goal text not null default '',
  activity_level text not null default '',
  workout_frequency text not null default '',
  preferred_duration text not null default '',
  wakeup_time text not null default '',
  sleep_time text not null default '',
  lifestyle jsonb not null default '[]'::jsonb,
  food_preference text not null default '',
  diet_restrictions jsonb not null default '[]'::jsonb,
  medical_conditions jsonb not null default '[]'::jsonb,
  water_intake text not null default '',
  supplements jsonb not null default '[]'::jsonb,
  daily_calories integer not null default 0,
  protein_target integer not null default 0,
  carb_target integer not null default 0,
  fat_target integer not null default 0,
  hydration_goal text not null default '',
  meal_timing text not null default '',
  breakfast_suggestions jsonb not null default '[]'::jsonb,
  lunch_suggestions jsonb not null default '[]'::jsonb,
  dinner_suggestions jsonb not null default '[]'::jsonb,
  snack_suggestions jsonb not null default '[]'::jsonb,
  workout_recommendation text not null default '',
  daily_step_goal integer not null default 0,
  sleep_recommendation text not null default '',
  recovery_advice text not null default '',
  weekly_progress_goals jsonb not null default '[]'::jsonb,
  generated_at bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_wellness_plans_generated_at_idx
  on public.ai_wellness_plans (generated_at desc);

alter table public.ai_wellness_plans enable row level security;

drop policy if exists "Keep own AI wellness plan readable, insertable, updatable or deletable" on public.ai_wellness_plans;
create policy "Keep own AI wellness plan readable, insertable, updatable or deletable"
  on public.ai_wellness_plans
  for all
  to anon, authenticated
  using (user_id = current_user_id() or is_admin(current_user_id()))
  with check (user_id = current_user_id());

-- Admins can read every user's saved plan from the admin panel/SQL.
drop policy if exists "Admins can read all AI wellness plans" on public.ai_wellness_plans;
create policy "Admins can read all AI wellness plans"
  on public.ai_wellness_plans
  for select
  to anon, authenticated
  using (is_admin(current_user_id()));

grant select, insert, update, delete on public.ai_wellness_plans to anon, authenticated;
