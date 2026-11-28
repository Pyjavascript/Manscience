// Shared by send-email-otp and verify-email-otp
import { createClient } from "jsr:@supabase/supabase-js@2";

export const OTP_LENGTH = 6; // must match OTP_LENGTH in src/components/ManasiAi/constants.js
export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5; // wrong guesses allowed per code
export const RESEND_WAIT_SECONDS = 60; // between two codes to the same address
export const MAX_CODES_PER_EMAIL_PER_HOUR = 5;
export const MAX_CODES_PER_SESSION_PER_HOUR = 10;

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// The browser pings a function with { warmup: true } just before it's
// needed, so the real request doesn't wait for a cold start
export const isWarmup = (body: Record<string, unknown>) => body?.warmup === true;
export const warmedUp = () => json(200, { warm: true });

// Lets work finish after the response has gone out (Supabase Edge Runtime),
// so the user isn't kept waiting for it. Failures are only logged.
export const runAfterResponse = (label: string, task: () => Promise<unknown>) => {
  const work = task().catch((err) => console.error(`${label} failed:`, err));
  const runtime = (globalThis as {
    EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void };
  }).EdgeRuntime;
  if (runtime) runtime.waitUntil(work);
  return work;
};

// Service-role client: bypasses row-level security, server side only
export const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lower-cased address, or null if it isn't a plausible email
export const normalizeEmail = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
};

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_RE.test(value);

// Uniform random 6-digit code (rejection sampling avoids modulo bias)
export const generateCode = (): string => {
  const range = 10 ** OTP_LENGTH;
  const limit = 2 ** 32 - (2 ** 32 % range);
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return String(buf[0] % range).padStart(OTP_LENGTH, "0");
};

// HMAC of the code, tied to the address and session, keyed with the
// OTP_PEPPER secret so stored hashes can't be brute-forced from the table
export const hashCode = async (
  email: string,
  sessionId: string,
  code: string,
): Promise<string> => {
  const pepper = Deno.env.get("OTP_PEPPER");
  if (!pepper) throw new Error("OTP_PEPPER secret is not set");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${email}:${sessionId}:${code}`),
  );
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
};

export const timingSafeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
