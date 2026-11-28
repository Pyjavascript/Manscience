-- Guest roadmap sessions. The roadmap can now be taken before signing in:
-- the browser creates a random session id when the roadmap starts, saves
-- progress against it, and the session is linked to the user once they
-- verify their email with a one-time code at the demographics step.
--
-- Guests never touch the table directly. They write through
-- save_roadmap_progress, where the unguessable session id acts as the key.
-- Linking and completing need a signed-in user whose email was just
-- verified. Signed-in users can read their own sessions (the subscription
-- page uses this). Safe to run more than once.

create table if not exists public.roadmap_sessions (
  id uuid primary key,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'verified', 'completed')),
  screening_answers jsonb not null default '[]'::jsonb,
  domain_answers jsonb not null default '{}'::jsonb,
  classification text check (classification is null or classification in ('ND', 'NT')),
  demographics jsonb not null default '{}'::jsonb,
  email text,
  email_verified_at timestamptz,
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists roadmap_sessions_user_id_idx
  on public.roadmap_sessions (user_id);

alter table public.roadmap_sessions enable row level security;

drop policy if exists "Users can read their own roadmap sessions" on public.roadmap_sessions;
create policy "Users can read their own roadmap sessions"
  on public.roadmap_sessions
  for select
  to authenticated
  using (user_id = auth.uid());

-- Rejects answers that aren't the expected shape or are far larger than a
-- real roadmap, so the open progress endpoint can't be used to store junk
create or replace function public.roadmap_session_check_payload(
  p_screening jsonb,
  p_domain jsonb,
  p_demographics jsonb
) returns void
language plpgsql
immutable
set search_path = public
as $$
begin
  if jsonb_typeof(coalesce(p_screening, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_domain, '{}'::jsonb)) <> 'object'
     or jsonb_typeof(coalesce(p_demographics, '{}'::jsonb)) <> 'object' then
    raise exception 'Invalid roadmap payload' using errcode = '22023';
  end if;

  if pg_column_size(coalesce(p_screening, '[]'::jsonb))
     + pg_column_size(coalesce(p_domain, '{}'::jsonb))
     + pg_column_size(coalesce(p_demographics, '{}'::jsonb)) > 32768 then
    raise exception 'Roadmap payload too large' using errcode = '22023';
  end if;
end;
$$;

-- Saves progress as the user moves through the questions. Creates the row
-- on the first call and updates it afterwards. Stops working once the
-- session is completed, or once a different user has claimed it.
create or replace function public.save_roadmap_progress(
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
begin
  perform public.roadmap_session_check_payload(p_screening, p_domain, p_demographics);

  insert into public.roadmap_sessions as s
    (id, screening_answers, domain_answers, classification, demographics)
  values (
    p_session_id,
    coalesce(p_screening, '[]'::jsonb),
    coalesce(p_domain, '{}'::jsonb),
    p_classification,
    coalesce(p_demographics, '{}'::jsonb)
  )
  on conflict (id) do update set
    screening_answers = excluded.screening_answers,
    domain_answers = excluded.domain_answers,
    classification = excluded.classification,
    demographics = excluded.demographics,
    updated_at = now()
  where s.status <> 'completed'
    and (s.user_id is null or s.user_id = auth.uid());
end;
$$;

-- Links the session to the signed-in user right after they verify the
-- one-time code. Needs a confirmed email and a sign-in within the last
-- hour, so an old login can't be used to skip the verification step.
create or replace function public.claim_roadmap_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed_at timestamptz;
  v_last_sign_in timestamptz;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  select email, email_confirmed_at, last_sign_in_at
    into v_email, v_confirmed_at, v_last_sign_in
  from auth.users
  where id = v_uid;

  if v_confirmed_at is null
     or v_last_sign_in is null
     or v_last_sign_in < now() - interval '1 hour' then
    raise exception 'Email not verified' using errcode = '28000';
  end if;

  select user_id into v_owner from public.roadmap_sessions where id = p_session_id;
  if v_owner is not null and v_owner <> v_uid then
    raise exception 'Roadmap session belongs to another user' using errcode = '42501';
  end if;

  insert into public.roadmap_sessions as s
    (id, user_id, email, email_verified_at, status)
  values (p_session_id, v_uid, v_email, now(), 'verified')
  on conflict (id) do update set
    user_id = v_uid,
    email = v_email,
    email_verified_at = now(),
    status = case when s.status = 'completed' then s.status else 'verified' end,
    updated_at = now();
end;
$$;

-- Stores the final answers and marks the session completed. Only the user
-- who claimed the session (with a verified email) can complete it.
create or replace function public.complete_roadmap_session(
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
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  perform public.roadmap_session_check_payload(p_screening, p_domain, p_demographics);

  update public.roadmap_sessions set
    screening_answers = coalesce(p_screening, '[]'::jsonb),
    domain_answers = coalesce(p_domain, '{}'::jsonb),
    classification = p_classification,
    demographics = coalesce(p_demographics, '{}'::jsonb),
    status = 'completed',
    completed_at = coalesce(completed_at, now()),
    updated_at = now()
  where id = p_session_id
    and user_id = v_uid
    and email_verified_at is not null;

  if not found then
    raise exception 'Roadmap session not verified' using errcode = '28000';
  end if;
end;
$$;

-- Supabase grants new tables and functions to anon and authenticated by
-- default, so take those away by name and grant back only what's needed.
-- Reads still go through the row-level security policy above.
revoke all on table public.roadmap_sessions from anon, authenticated;
grant select on table public.roadmap_sessions to authenticated;

revoke all on function public.roadmap_session_check_payload(jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.save_roadmap_progress(uuid, jsonb, jsonb, text, jsonb) from public, anon, authenticated;
revoke all on function public.claim_roadmap_session(uuid) from public, anon, authenticated;
revoke all on function public.complete_roadmap_session(uuid, jsonb, jsonb, text, jsonb) from public, anon, authenticated;

grant execute on function public.save_roadmap_progress(uuid, jsonb, jsonb, text, jsonb) to anon, authenticated;
grant execute on function public.claim_roadmap_session(uuid) to authenticated;
grant execute on function public.complete_roadmap_session(uuid, jsonb, jsonb, text, jsonb) to authenticated;
