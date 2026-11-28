// Checks a code from send-email-otp. On success, marks the roadmap
// session's email as verified so it can be completed. Not a login: no auth
// user is created or signed in. Body: { email, sessionId, code }.
import {
  admin,
  corsHeaders,
  hashCode,
  isUuid,
  json,
  normalizeEmail,
  timingSafeEqual,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
} from "../_shared/otp.ts";

const TABLE = "email_verification_codes";
const CODE_RE = new RegExp(`^\\d{${OTP_LENGTH}}$`);

const expired = () =>
  json(400, { code: "otp_expired", message: "Code expired or not found" });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { code: "method_not_allowed", message: "Use POST" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { code: "bad_request", message: "Invalid JSON body" });
  }

  const email = normalizeEmail(body.email);
  const sessionId = body.sessionId;
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!email) return json(400, { code: "email_address_invalid", message: "Invalid email address" });
  if (!isUuid(sessionId)) return json(400, { code: "invalid_session", message: "Invalid session" });
  if (!CODE_RE.test(code)) return json(400, { code: "otp_invalid", message: "Incorrect code" });

  try {
    const { data: row, error } = await admin
      .from(TABLE)
      .select("id, code_hash, attempts, expires_at")
      .eq("email", email)
      .eq("session_id", sessionId)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;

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

    // ---- Mark the roadmap session's email as verified ----
    const { data: session, error: sessionErr } = await admin
      .from("roadmap_sessions")
      .select("status")
      .eq("id", sessionId)
      .maybeSingle();
    if (sessionErr) throw sessionErr;
    if (session?.status === "completed") {
      return json(409, { code: "session_completed", message: "This roadmap is already saved" });
    }

    // Creates the row if progress saving hadn't yet
    const { error: upsertErr } = await admin.from("roadmap_sessions").upsert(
      {
        id: sessionId,
        email,
        email_verified_at: nowIso,
        status: "verified",
        updated_at: nowIso,
      },
      { onConflict: "id" },
    );
    if (upsertErr) throw upsertErr;

    return json(200, { verified: true });
  } catch (err) {
    console.error("verify-email-otp failed:", err);
    return json(500, { code: "server_error", message: "Something went wrong" });
  }
});
