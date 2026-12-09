-- Signed-in users finish the roadmap without the emailed code: their
-- account email is already confirmed by Supabase Auth, so asking them to
-- verify it again is pointless. complete_my_roadmap_session saves the
-- finished roadmap straight to the signed-in user's account, under their
-- account email. It is then copied into the account (roadmap backend,
-- profile, chat history) by linkGuestRoadmaps on the client, like a linked
-- guest roadmap. Guests keep the code flow (send-email-otp /
-- verify-email-otp). Safe to run more than once. Runs after
-- 20261128000000_guest_email_verification.sql.

create or replace function public.complete_my_roadmap_session(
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
  v_email text;
  v_confirmed_at timestamptz;
  v_owner uuid;
  v_status text;
  v_row_email text;
  v_verified_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  perform public.roadmap_session_check_payload(p_screening, p_domain, p_demographics);

  select lower(u.email), u.email_confirmed_at
    into v_email, v_confirmed_at
  from auth.users u
  where u.id = v_uid;

  -- Unconfirmed accounts verify with the emailed code, like guests
  if v_email is null or v_confirmed_at is null then
    raise exception 'Account email not confirmed' using errcode = '28000';
  end if;

  select s.user_id, s.status, s.email, s.email_verified_at
    into v_owner, v_status, v_row_email, v_verified_at
  from public.roadmap_sessions s
  where s.id = p_session_id
  for update;

  if found then
    if v_owner is not null and v_owner <> v_uid then
      raise exception 'Roadmap session belongs to another user' using errcode = '42501';
    end if;

    if v_status = 'completed' then
      -- Already saved for this user (e.g. the reply to the first try was
      -- lost): nothing to do, so a retry is safe
      if v_owner = v_uid
         or (v_verified_at is not null and lower(v_row_email) = v_email) then
        return;
      end if;
      raise exception 'Roadmap session already saved' using errcode = '42501';
    end if;
  end if;

  insert into public.roadmap_sessions as s (
    id, user_id, email, email_verified_at,
    screening_answers, domain_answers, classification, demographics,
    status, completed_at
  ) values (
    p_session_id, v_uid, v_email, now(),
    coalesce(p_screening, '[]'::jsonb),
    coalesce(p_domain, '{}'::jsonb),
    p_classification,
    coalesce(p_demographics, '{}'::jsonb),
    'completed', now()
  )
  on conflict (id) do update set
    user_id = v_uid,
    email = v_email,
    email_verified_at = now(),
    screening_answers = excluded.screening_answers,
    domain_answers = excluded.domain_answers,
    classification = excluded.classification,
    demographics = excluded.demographics,
    status = 'completed',
    completed_at = now(),
    updated_at = now()
  where s.status <> 'completed'
    and (s.user_id is null or s.user_id = v_uid);
end;
$$;

revoke all on function public.complete_my_roadmap_session(uuid, jsonb, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.complete_my_roadmap_session(uuid, jsonb, jsonb, text, jsonb) to authenticated;
