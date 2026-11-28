import { DEFAULT_COUNTRY, QUESTIONNAIRE } from "./constants.js";
import { generateSessionId } from "./helpers.js";

// The roadmap is taken before signing in, so progress is kept in the
// browser under one guest session id. A refresh picks up where the user
// left off; the same id is used until the roadmap is submitted.

const STORAGE_KEY = "manasi_roadmap_session";
const COMPLETED_KEY = "manasi_roadmap_completed";
const COMPLETED_EMAIL_KEY = "manasi_roadmap_completed_email";
const STORAGE_VERSION = 1;

export const ROADMAP_PHASES = [
  "screening",
  "intro",
  "scoring",
  "details",
  "otp",
  "thankyou",
];

export const EMPTY_DETAILS = {
  name: "",
  gender: "",
  age: "",
  country: DEFAULT_COUNTRY,
  state: "",
  phone: "",
  email: "",
};

export const createRoadmapSession = () => ({
  version: STORAGE_VERSION,
  sessionId: generateSessionId(),
  phase: "screening",
  screeningStep: 0,
  screeningAnswers: [],
  selectedOption: null,
  // Domain scoring position and the ratings given so far, by domain name
  scoring: { currentDomainIdx: 0, currentQuestionIdx: 0, answers: {} },
  details: EMPTY_DETAILS,
  detailsStep: 0,
  // When the last code was sent and to which address, for the resend countdown
  otpSentAt: null,
  otpEmail: null,
  // The address whose code was verified for this session. The thank-you
  // screen only shows while the details email still matches it.
  verifiedEmail: null,
});

const isValidSession = (s) =>
  s &&
  s.version === STORAGE_VERSION &&
  typeof s.sessionId === "string" &&
  ROADMAP_PHASES.includes(s.phase) &&
  Array.isArray(s.screeningAnswers) &&
  s.screeningAnswers.length <= QUESTIONNAIRE.length &&
  s.scoring &&
  typeof s.scoring.answers === "object" &&
  s.details &&
  typeof s.details === "object";

// The saved session, or a new one if none is saved or it can't be read
export const loadRoadmapSession = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (isValidSession(saved)) {
      return {
        ...createRoadmapSession(),
        ...saved,
        details: { ...EMPTY_DETAILS, ...saved.details },
      };
    }
  } catch {
    // Storage blocked or corrupt: start fresh
  }
  return createRoadmapSession();
};

export const persistRoadmapSession = (session) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Private mode / storage full: the roadmap still works, just not across refreshes
  }
};

// Called once the roadmap is submitted. Remembers which session was
// completed and its verified email so the subscription page can find it,
// and clears the progress so the next visit starts a new roadmap.
export const finishRoadmapSession = (sessionId, email) => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(COMPLETED_KEY, sessionId);
    localStorage.setItem(COMPLETED_EMAIL_KEY, email);
  } catch {
    // Nothing to clean up if storage is unavailable
  }
};

export const getCompletedRoadmapSessionId = () => {
  try {
    return localStorage.getItem(COMPLETED_KEY);
  } catch {
    return null;
  }
};

export const getCompletedRoadmapEmail = () => {
  try {
    return localStorage.getItem(COMPLETED_EMAIL_KEY);
  } catch {
    return null;
  }
};
