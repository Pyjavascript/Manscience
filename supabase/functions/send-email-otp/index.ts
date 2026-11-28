// Emails a one-time code that proves the user owns an address. This is not
// a login: no auth user is created. Body: { email, sessionId }.
// Needs the secrets RESEND_API_KEY, OTP_FROM_EMAIL and OTP_PEPPER.
import {
  admin,
  corsHeaders,
  generateCode,
  hashCode,
  isUuid,
  isWarmup,
  json,
  normalizeEmail,
  runAfterResponse,
  warmedUp,
  MAX_CODES_PER_EMAIL_PER_HOUR,
  MAX_CODES_PER_SESSION_PER_HOUR,
  OTP_TTL_MINUTES,
  RESEND_WAIT_SECONDS,
} from "../_shared/otp.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
// e.g. "ManaScience <no-reply@yourdomain.com>", on your Resend-verified domain
const FROM = Deno.env.get("OTP_FROM_EMAIL");
const TABLE = "email_verification_codes";

const rateLimited = (retryAfter: number) =>
  json(429, {
    code: "rate_limited",
    message: `Please wait ${retryAfter} seconds before requesting another code.`,
    retry_after: Math.max(1, Math.ceil(retryAfter)),
  });

const emailHtml = (code: string) => `
<div style="background:#FAF4E8;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:24px;padding:32px;text-align:center;color:#68270B;">
    <p style="margin:0 0 8px;font-size:14px;color:#B77145;">Verify your email</p>
    <h1 style="margin:0 0 16px;font-size:22px;font-weight:600;">Your verification code</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.5;">Enter this code to save your Manasi roadmap.</p>
    <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:8px;">${code}</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#B77145;">
      This code expires in ${OTP_TTL_MINUTES} minutes. If you didn't ask for it, you can ignore this email.
    </p>
  </div>
</div>`;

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

  if (!RESEND_API_KEY || !FROM || !Deno.env.get("OTP_PEPPER")) {
    console.error("send-email-otp: RESEND_API_KEY, OTP_FROM_EMAIL or OTP_PEPPER is not set");
    return json(500, { code: "not_configured", message: "Email verification is not set up" });
  }

  const email = normalizeEmail(body.email);
  const sessionId = body.sessionId;
  if (!email) return json(400, { code: "email_address_invalid", message: "Invalid email address" });
  if (!isUuid(sessionId)) return json(400, { code: "invalid_session", message: "Invalid session" });

  try {
    const now = Date.now();
    const hourAgo = new Date(now - 60 * 60 * 1000).toISOString();

    // ---- Rate limits: per address, then per roadmap session ----
    // Both looked up at once to save a round trip
    const [
      { data: recentForEmail, error: emailErr },
      { count: sessionCount, error: sessionErr },
    ] = await Promise.all([
      admin
        .from(TABLE)
        .select("created_at")
        .eq("email", email)
        .gte("created_at", hourAgo)
        .order("created_at", { ascending: false }),
      admin
        .from(TABLE)
        .select("id", { count: "exact", head: true })
        .eq("session_id", sessionId)
        .gte("created_at", hourAgo),
    ]);
    if (emailErr) throw emailErr;
    if (sessionErr) throw sessionErr;

    if (recentForEmail.length) {
      const sinceLast = (now - Date.parse(recentForEmail[0].created_at)) / 1000;
      if (sinceLast < RESEND_WAIT_SECONDS) return rateLimited(RESEND_WAIT_SECONDS - sinceLast);
    }
    if (recentForEmail.length >= MAX_CODES_PER_EMAIL_PER_HOUR) {
      const oldest = Date.parse(recentForEmail[recentForEmail.length - 1].created_at);
      return rateLimited((oldest + 60 * 60 * 1000 - now) / 1000);
    }
    if ((sessionCount ?? 0) >= MAX_CODES_PER_SESSION_PER_HOUR) {
      return json(429, {
        code: "rate_limited",
        message: "Too many codes requested. Please try again later.",
      });
    }

    // ---- Create and store the code (hash only) ----
    const code = generateCode();
    const { data: inserted, error: insertErr } = await admin
      .from(TABLE)
      .insert({
        session_id: sessionId,
        email,
        code_hash: await hashCode(email, sessionId, code),
        expires_at: new Date(now + OTP_TTL_MINUTES * 60 * 1000).toISOString(),
      })
      .select("id")
      .single();
    if (insertErr) throw insertErr;

    // ---- Send it through Resend ----
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        subject: `${code} is your ManaScience verification code`,
        html: emailHtml(code),
        text: `Your ManaScience verification code is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
      }),
    });

    if (!res.ok) {
      console.error("send-email-otp: Resend rejected the email", res.status, await res.text());
      // Don't count a code that never went out against the rate limits
      await admin.from(TABLE).delete().eq("id", inserted.id);
      return json(502, { code: "email_send_failed", message: "Couldn't send the email" });
    }

    // Cleanup runs after the reply, so the user isn't kept waiting.
    // verify-email-otp only ever checks the newest code, so retiring the
    // older ones a moment later changes nothing.
    runAfterResponse("send-email-otp cleanup", async () => {
      // Only the newest code works from now on
      const { error: retireErr } = await admin
        .from(TABLE)
        .update({ consumed_at: new Date().toISOString() })
        .eq("email", email)
        .eq("session_id", sessionId)
        .is("consumed_at", null)
        .neq("id", inserted.id);
      if (retireErr) throw retireErr;

      // Housekeeping: codes are useless after a day
      const { error: purgeErr } = await admin
        .from(TABLE)
        .delete()
        .lt("created_at", new Date(now - 24 * 60 * 60 * 1000).toISOString());
      if (purgeErr) throw purgeErr;
    });

    return json(200, { sent: true });
  } catch (err) {
    console.error("send-email-otp failed:", err);
    return json(500, { code: "server_error", message: "Something went wrong" });
  }
});
