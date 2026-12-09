import { supabase } from "../../supabase.js";
import {
  CHAT_ENDPOINT,
  SAVE_TURN_ENDPOINT,
  historyEndpoint,
  ROADMAP_SUBMIT_ENDPOINT,
  MAPPED_THERAPIES_ENDPOINT,
  FEEDBACK_ENDPOINT,
  DEFAULT_COUNTRY,
} from "./constants.js";
import { ROADMAP_RESULTS_TABLE } from "./helpers.js";

export const postChatMessage = async ({ message, sessionId, userId }) => {
  const response = await fetch(CHAT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, session_id: sessionId, user_id: userId }),
  });
  return response.json();
};

export const saveChatTurn = ({ sessionId, userId, question, answer }) =>
  fetch(SAVE_TURN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
      user_id: userId,
      question,
      answer,
    }),
  });

// Sends a thumbs up/down for one answer. Resolves to "saved" (200),
// "duplicate" (409, already recorded) or "failed". A thumbs-down always
// sends reason "other", since the backend requires a reason.
export const postFeedback = async ({
  sessionId,
  responseId,
  rating,
  suggestion,
}) => {
  const body = { session_id: sessionId, response_id: responseId, rating };
  if (rating === "dislike") {
    body.reason = "other";
    if (suggestion) body.suggestion = suggestion;
  }

  try {
    const response = await fetch(FEEDBACK_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return "saved";
    if (response.status === 409) return "duplicate";
    return "failed";
  } catch (e) {
    console.error("Feedback submission failure:", e);
    return "failed";
  }
};

// Returns the user's history records, or null if the lookup failed
export const fetchChatHistory = async (uid) => {
  try {
    const response = await fetch(historyEndpoint(uid));
    if (!response.ok) return null;
    const data = await response.json();
    return data.history_records || [];
  } catch (e) {
    console.error("Sidebar update lookup failure:", e);
    return null;
  }
};

// Name, email and avatar for the sidebar. Falls back to the auth details
// if the users row can't be read.
export const fetchUserProfile = async (authUser) => {
  let row = null;
  try {
    const { data, error } = await supabase
      .from("users")
      .select("name, avatar_url")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    row = data;
  } catch (e) {
    console.error("User profile lookup failure:", e);
  }

  const meta = authUser.user_metadata || {};
  return {
    name:
      row?.name ||
      meta.name ||
      meta.full_name ||
      authUser.email?.split("@")[0] ||
      "Member",
    email: authUser.email || null,
    avatarUrl: row?.avatar_url || null,
  };
};

// Details saved from an earlier roadmap, used to prefill the details form.
// Falls back to the auth name; returns null if nothing is known.
export const fetchProfileDetails = async (authUser) => {
  let row = null;
  try {
    const { data, error } = await supabase
      .from("users")
      .select("name, gender, age, country, state, city, phone")
      .eq("id", authUser.id)
      .maybeSingle();
    if (error) throw error;
    row = data;
  } catch (e) {
    console.error("Profile details lookup failure:", e);
  }

  const meta = authUser.user_metadata || {};
  const name = row?.name || meta.name || meta.full_name || "";
  if (!name && !row?.gender && !row?.age && !row?.state && !row?.phone)
    return null;

  return {
    name,
    gender: row?.gender || "",
    age: row?.age != null ? String(row.age) : "",
    country: row?.country || DEFAULT_COUNTRY,
    state: row?.state || "",
    city: row?.city || "",
    phone: row?.phone || "",
  };
};

// Saves the roadmap details form to the user's profile
export const saveProfileDetails = async (
  userId,
  { name, gender, age, country, state, city, phone },
) => {
  const { error } = await supabase
    .from("users")
    .update({
      name,
      gender,
      age: Number(age),
      country,
      state,
      // Roadmaps saved before the city was asked have none
      city: city || null,
      phone,
    })
    .eq("id", userId);
  if (error) throw error;

  // Keep the auth name in sync, as the profile page reads it from there
  await supabase.auth.updateUser({ data: { name, full_name: name } });
};

// Therapies mapped to a roadmap payload (see buildRoadmapPayload), without
// storing anything. Used by the admin panel for guest roadmaps.
export const fetchMappedTherapies = async (payload) => {
  const res = await fetch(MAPPED_THERAPIES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Therapy API rejected request with status: ${res.status}`);
  }
  return res.json();
};

// Submits the roadmap, fetches mapped therapies and stores them in Supabase.
// Throws if any step fails.
export const submitRoadmap = async (payload, userId) => {
  const submitRes = await fetch(ROADMAP_SUBMIT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!submitRes.ok) throw new Error("Base database roadmap submission failed.");
  await submitRes.json();

  const therapyRes = await fetch(MAPPED_THERAPIES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!therapyRes.ok) {
    throw new Error(
      `Therapy API rejected request with status: ${therapyRes.status}`,
    );
  }
  const therapyData = await therapyRes.json();

  // The backend stores scores in user_roadmap_results; merge the therapies
  // into that same row's result so everything lives in one table
  const { data: existing, error: readError } = await supabase
    .from(ROADMAP_RESULTS_TABLE)
    .select("result, raw")
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) throw readError;

  const { error } = await supabase.from(ROADMAP_RESULTS_TABLE).upsert({
    user_id: userId,
    classification: therapyData.classification || payload.Classification,
    result: {
      ...(existing?.result || {}),
      aggregated_therapies: therapyData.aggregated_therapies || [],
    },
    raw: existing?.raw || payload,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
};

// ---------- Guest roadmap sessions (see the roadmap_sessions migration) ----------

const sessionPayload = ({ screeningAnswers, domainAnswers, classification, demographics }) => ({
  p_screening: screeningAnswers,
  p_domain: domainAnswers,
  p_classification: classification,
  p_demographics: demographics,
});

// Saves progress against the guest session id. Works before signing in.
export const saveRoadmapProgress = async (sessionId, data) => {
  const { error } = await supabase.rpc("save_roadmap_progress", {
    p_session_id: sessionId,
    ...sessionPayload(data),
  });
  if (error) throw error;
};

// Stores the final answers and marks the session completed. No sign-in
// needed, but the session's email must have been verified first; throws
// with code "28000" if it wasn't.
export const completeGuestRoadmapSession = async (sessionId, data) => {
  const { error } = await supabase.rpc("complete_guest_roadmap_session", {
    p_session_id: sessionId,
    ...sessionPayload(data),
  });
  if (error) throw error;
};

// Signed-in users with a confirmed email only: saves the finished roadmap
// straight to their account under the account email, with no emailed code.
// Throws with code "28000" if not signed in or the email isn't confirmed,
// and "42501" if the session belongs to someone else. Safe to retry.
export const completeMyRoadmapSession = async (sessionId, data) => {
  const { error } = await supabase.rpc("complete_my_roadmap_session", {
    p_session_id: sessionId,
    ...sessionPayload(data),
  });
  if (error) throw error;
};

// Signed-in users only: attaches completed roadmaps whose verified email
// matches the account's confirmed email, and returns the user's roadmaps
// not yet copied into the account
export const linkMyRoadmapSessions = async () => {
  const { data, error } = await supabase.rpc("link_my_roadmap_sessions");
  if (error) throw error;
  return data || [];
};

export const markRoadmapSessionSynced = async (sessionId) => {
  const { error } = await supabase.rpc("mark_roadmap_session_synced", {
    p_session_id: sessionId,
  });
  if (error) throw error;
};

// The signed-in user's completed session, for the subscription page.
// Row-level security only returns the user's own sessions.
export const fetchRoadmapSession = async (sessionId) => {
  const { data, error } = await supabase
    .from("roadmap_sessions")
    .select("id, status, email, classification, completed_at")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

// The signed-in user's completed roadmaps, newest first. These are the
// source of truth for what was completed and when. Returns [] if the
// lookup failed, so older roadmaps can still be shown.
export const fetchCompletedRoadmapSessions = async (userId) => {
  const { data, error } = await supabase
    .from("roadmap_sessions")
    .select("id, completed_at")
    .eq("user_id", userId)
    .eq("status", "completed")
    .order("completed_at", { ascending: false });
  if (error) {
    console.error("Completed roadmaps lookup failure:", error);
    return [];
  }
  return data || [];
};

// Saves answers to the chat history one at a time, in order, starting at
// `from`. Calls onSaved with the new count after each one so a retry can
// carry on without saving anything twice. Stops at the first failure.
export const saveChatTurnsInOrder = async ({
  sessionId,
  userId,
  turns,
  from = 0,
  onSaved,
}) => {
  for (let i = from; i < turns.length; i++) {
    const res = await saveChatTurn({ sessionId, userId, ...turns[i] });
    if (!res.ok) throw new Error(`save_turn failed with status ${res.status}`);
    onSaved?.(i + 1);
  }
};

// ---------- Email verification (one-time code, not a login) ----------
// The send-email-otp / verify-email-otp edge functions create, email
// (through Resend), expire and rate-limit the code; the browser only ever
// sees what the user types. Verifying marks the roadmap session's email as
// verified. Nobody is signed in and no account is created.

// Calls an OTP edge function. On failure throws an Error carrying the
// function's `code`, the HTTP `status` and `retryAfter` (seconds) if given.
const invokeOtpFunction = async (name, body) => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;

  let details = {};
  try {
    details = (await error.context?.json?.()) || {};
  } catch {
    // Not a JSON reply
  }
  const err = new Error(details.message || error.message);
  err.code =
    details.code || (error.name === "FunctionsFetchError" ? "network" : "");
  err.status = error.context?.status;
  err.retryAfter = details.retry_after ?? null;
  throw err;
};

// Wakes an OTP edge function ahead of use, so the real request doesn't
// wait for a cold start. Sends nothing and its result doesn't matter.
export const warmOtpFunction = (name) =>
  supabase.functions.invoke(name, { body: { warmup: true } }).catch(() => {});

export const sendEmailOtp = ({ email, sessionId }) =>
  invokeOtpFunction("send-email-otp", { email, sessionId });

// Checks the code and, with `roadmap` ({ screeningAnswers, domainAnswers,
// classification, demographics }), saves the finished roadmap in the same
// request. Resolves to { verified, saved }; throws on a wrong or expired code.
export const verifyEmailOtp = ({ email, sessionId, code, roadmap }) =>
  invokeOtpFunction("verify-email-otp", { email, sessionId, code, roadmap });

// Turns an OTP function error into a message for the user, plus how long
// to wait before resending when the server says so
export const describeOtpError = (error) => {
  const code = error?.code || "";
  const waitSeconds = error?.retryAfter || null;

  if (code === "otp_invalid") {
    return { message: "That code is incorrect. Check it and try again." };
  }
  if (code === "otp_expired") {
    return { message: "That code has expired. Please send a new one." };
  }
  if (code === "too_many_attempts") {
    return { message: "Too many incorrect attempts. Please send a new code." };
  }
  if (waitSeconds) {
    return {
      message: `Please wait ${waitSeconds} seconds before requesting another code.`,
      waitSeconds,
    };
  }
  if (code === "rate_limited" || error?.status === 429) {
    return {
      message: "Too many attempts. Please wait a few minutes and try again.",
    };
  }
  if (code === "email_address_invalid") {
    return { message: "That email address doesn't look right." };
  }
  if (code === "session_completed") {
    return { message: "This roadmap is already saved." };
  }
  if (code === "network") {
    return { message: "Couldn't reach the server. Check your connection and try again." };
  }
  return { message: "Something went wrong. Please try again." };
};

// Emails the roadmap results to the address the user typed after submitting.
// TODO: no backend endpoint exists for this yet. Until one is added, this
// rejects so the form shows its error instead of a false "sent" message.
export const sendRoadmapResultsEmail = async ({ email, userId }) => {
  void email;
  void userId;
  throw new Error("Roadmap results email endpoint is not set up yet");
};
