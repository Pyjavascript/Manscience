-- Email verification without signing in. The roadmap's one-time code is no
-- longer a Supabase Auth login: the send-email-otp edge function creates a
-- code, keeps only its hash here and emails it through Resend, and
-- verify-email-otp checks it and marks the roadmap session's email as
-- verified. No auth user is created.
--
-- A completed roadmap stays a guest record (keyed by its verified email)
-- until someone signs in with a confirmed account on that same email; then
-- link_my_roadmap_sessions attaches it to their account. Safe to run more
-- than once. Runs after 20261127000000_roadmap_sessions.sql.

-- ---------- One-time codes ----------
-- Only the edge functions (service role) read or write this table.

create table if not exists public.email_verification_codes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  email text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_verification_codes_email_idx
  on public.email_verification_codes (email, created_at desc);
create index if not exists email_verification_codes_session_idx
  on public.email_verification_codes (session_id, created_at desc);

alter table public.email_verification_codes enable row level security;
revoke all on table public.email_verification_codes from anon, authenticated;

-- ---------- Roadmap sessions ----------

-- Set once a linked session's roadmap has been sent to the roadmap backend
-- and copied into the account, so a failed copy is retried on next sign-in
alter table public.roadmap_sessions
  add column if not exists account_synced_at timestamptz;

create index if not exists roadmap_sessions_unlinked_email_idx
  on public.roadmap_sessions (lower(email))
  where user_id is null;

-- Verifying no longer signs the user in, so the auth-based claim and
-- complete functions are replaced by the ones below
drop function if exists public.claim_roadmap_session(uuid);
drop function if exists public.complete_roadmap_session(uuid, jsonb, jsonb, text, jsonb);

-- Stores the final answers and marks the session completed. Works without
-- signing in, like save_roadmap_progress (the unguessable session id is the
-- key), but only once verify-email-otp has verified the session's email.
-- Calling it again after it succeeded does nothing, so a retry is safe.
create or replace function public.complete_guest_roadmap_session(
  p_session_id uuid,
  p_screening jsonb,
  p_domain jsonb,
  p_classification text,
  p_demographics jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_verified_at timestamptz;
begin
  perform public.roadmap_session_check_payload(p_screening, p_domain, p_demographics);

  select status, email_verified_at
    into v_status, v_verified_at
  from public.roadmap_sessions
  where id = p_session_id
  for update;

  if not found or v_verified_at is null then
    raise exception 'Roadmap session not verified' using errcode = '28000';
  end if;

  if v_status = 'completed' then
    return;
  end if;

  update public.roadmap_sessions set
    screening_answers = coalesce(p_screening, '[]'::jsonb),
    domain_answers = coalesce(p_domain, '{}'::jsonb),
    classification = p_classification,
    demographics = coalesce(p_demographics, '{}'::jsonb),
    status = 'completed',
    completed_at = now(),
    updated_at = now()
  where id = p_session_id;
end;
$$;

-- Attaches the signed-in user's completed guest roadmaps (same verified
-- email as their confirmed account email) to their account, then returns
-- every roadmap of theirs not yet copied into the account, oldest first.
-- Needs a confirmed email, so keep "Confirm email" on in Supabase Auth.
create or replace function public.link_my_roadmap_sessions()
returns table (
  id uuid,
  screening_answers jsonb,
  domain_answers jsonb,
  classification text,
  demographics jsonb
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  select u.email, u.email_confirmed_at
    into v_email, v_confirmed_at
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_confirmed_at is null then
    return;
  end if;

  update public.roadmap_sessions s set
    user_id = v_uid,
    updated_at = now()
  where s.user_id is null
    and s.status = 'completed'
    and s.email_verified_at is not null
    and lower(s.email) = lower(v_email);

  return query
    select s.id, s.screening_answers, s.domain_answers, s.classification, s.demographics
    from public.roadmap_sessions s
    where s.user_id = v_uid
      and s.status = 'completed'
      and s.account_synced_at is null
    order by s.completed_at asc;
end;
$$;

-- Marks one of the user's roadmaps as copied into their account
create or replace function public.mark_roadmap_session_synced(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.roadmap_sessions set
    account_synced_at = coalesce(account_synced_at, now()),
    updated_at = now()
  where id = p_session_id
    and user_id = auth.uid();
end;
$$;

revoke all on function public.complete_guest_roadmap_session(uuid, jsonb, jsonb, text, jsonb) from public, anon, authenticated;
revoke all on function public.link_my_roadmap_sessions() from public, anon, authenticated;
revoke all on function public.mark_roadmap_session_synced(uuid) from public, anon, authenticated;

grant execute on function public.complete_guest_roadmap_session(uuid, jsonb, jsonb, text, jsonb) to anon, authenticated;
grant execute on function public.link_my_roadmap_sessions() to authenticated;
grant execute on function public.mark_roadmap_session_synced(uuid) to authenticated;
