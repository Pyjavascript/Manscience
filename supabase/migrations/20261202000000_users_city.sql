-- Roadmap details now ask for the city alongside the state. Roadmap sessions
-- keep it inside their demographics jsonb, so only the profile needs a
-- column. Safe to run more than once.
alter table public.users
  add column if not exists city text;
