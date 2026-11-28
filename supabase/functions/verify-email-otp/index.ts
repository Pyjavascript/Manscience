// Checks a code from send-email-otp. On success, marks the roadmap
// session's email as verified and, when the finished answers are sent
// along, saves them and marks the roadmap completed in the same write. Not
// a login: no auth user is created or signed in.
// Body: { email, sessionId, code, roadmap?: { screeningAnswers,
// domainAnswers, classification, demographics } }.
// Replies { verified: true, saved } where saved says the roadmap is stored.
import {
  admin,
  corsHeaders,
  hashCode,
  isUuid,
  isWarmup,
  json,
  warmedUp,
  normalizeEmail,
  timingSafeEqual,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
} from "../_shared/otp.ts";

const TABLE = "email_verification_codes";
const CODE_RE = new RegExp(`^\\d{${OTP_LENGTH}}$`);

const expired = () =>
  json(400, { code: "otp_expired", message: "Code expired or not found" });

// Same limit as roadmap_session_check_payload in the database
const MAX_ROADMAP_BYTES = 32768;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

type Roadmap = {
  screening_answers: unknown[];
  domain_answers: Record<string, unknown>;
  classification: string | null;
  demographics: Record<string, unknown>;
};

// The finished roadmap sent along with the code, checked the same way the
// database checks progress saves. undefined when none was sent (then the
// email is only verified), null when it was sent but isn't valid.
const parseRoadmap = (value: unknown): Roadmap | null | undefined => {
  if (value === undefined || value === null) return undefined;
  if (!isObject(value)) return null;
  const { screeningAnswers, domainAnswers, classification, demographics } = value;
  if (!Array.isArray(screeningAnswers) || !isObject(domainAnswers) || !isObject(demographics)) {
    return null;
  }
  if (classification != null && classification !== "ND" && classification !== "NT") return null;
  if (JSON.stringify(value).length > MAX_ROADMAP_BYTES) return null;

  // The verified email has its own column
  const profile = { ...demographics };
  delete profile.email;
  return {
    screening_answers: screeningAnswers,
    domain_answers: domainAnswers,
    classification: (classification as string | null | undefined) ?? null,
    demographics: profile,
  };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { code: "method_not_allowed", message: "Use POST" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { code: "bad_request", message: "Invalid JSON body" });
  }
  if (isWarmup(body)) return warmedUp();

  const email = normalizeEmail(body.email);
  const sessionId = body.sessionId;
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!email) return json(400, { code: "email_address_invalid", message: "Invalid email address" });
  if (!isUuid(sessionId)) return json(400, { code: "invalid_session", message: "Invalid session" });
  if (!CODE_RE.test(code)) return json(400, { code: "otp_invalid", message: "Incorrect code" });
  // Checked before the code, so a bad payload doesn't use the code up
  const roadmap = parseRoadmap(body.roadmap);
  if (roadmap === null) {
    return json(400, { code: "invalid_roadmap", message: "Invalid roadmap answers" });
  }

  try {
    // The newest code and the roadmap session, looked up at once to save a
    // round trip
    const [
      { data: row, error },
      { data: session, error: sessionErr },
    ] = await Promise.all([
      admin
        .from(TABLE)
        .select("id, code_hash, attempts, expires_at")
        .eq("email", email)
        .eq("session_id", sessionId)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("roadmap_sessions")
        .select("status, email")
        .eq("id", sessionId)
        .maybeSingle(),
    ]);
    if (error) throw error;
    if (sessionErr) throw sessionErr;

    // Already saved. With the same email this is a repeat (e.g. the reply to
    // the first try was lost), so report success without changing anything.
    if (session?.status === "completed") {
      if (session.email === email) return json(200, { verified: true, saved: true });
      return json(409, { code: "session_completed", message: "This roadmap is already saved" });
    }

    if (!row || Date.parse(row.expires_at) <= Date.now()) return expired();
    if (row.attempts >= OTP_MAX_ATTEMPTS) {
      return json(429, {
        code: "too_many_attempts",
        message: "Too many incorrect attempts. Please send a new code.",
      });
    }

    const matches = timingSafeEqual(await hashCode(email, sessionId, code), row.code_hash);
    if (!matches) {
      await admin.from(TABLE).update({ attempts: row.attempts + 1 }).eq("id", row.id);
      return json(400, {
        code: "otp_invalid",
        message: "Incorrect code",
        attempts_left: Math.max(0, OTP_MAX_ATTEMPTS - row.attempts - 1),
      });
    }

    // Use the code up; the consumed_at check stops two requests both using it
    const nowIso = new Date().toISOString();
    const { data: consumed, error: consumeErr } = await admin
      .from(TABLE)
      .update({ consumed_at: nowIso })
      .eq("id", row.id)
      .is("consumed_at", null)
      .select("id");
    if (consumeErr) throw consumeErr;
    if (!consumed?.length) return expired();

    // ---- Mark the email verified and, if the answers came along, save the
    // finished roadmap in the same write. Creates the row if progress
    // saving hadn't yet. ----
    const { error: upsertErr } = await admin.from("roadmap_sessions").upsert(
      {
        id: sessionId,
        email,
        email_verified_at: nowIso,
        updated_at: nowIso,
        ...(roadmap
          ? { ...roadmap, status: "completed", completed_at: nowIso }
          : { status: "verified" }),
      },
      { onConflict: "id" },
    );
    if (upsertErr) throw upsertErr;

    return json(200, { verified: true, saved: !!roadmap });
  } catch (err) {
    console.error("verify-email-otp failed:", err);
    return json(500, { code: "server_error", message: "Something went wrong" });
  }
});
