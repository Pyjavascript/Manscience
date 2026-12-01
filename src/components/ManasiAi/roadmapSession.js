import { DEFAULT_COUNTRY, QUESTIONNAIRE } from "./constants.js";
import { generateSessionId, splitName } from "./helpers.js";

// The roadmap is taken before signing in, so progress is kept in the
// browser under one guest session id. A refresh picks up where the user
// left off; the same id is used until the roadmap is submitted.

const STORAGE_KEY = "manasi_roadmap_session";
const COMPLETED_KEY = "manasi_roadmap_completed";
const COMPLETED_EMAIL_KEY = "manasi_roadmap_completed_email";
const STORAGE_VERSION = 2;

export const ROADMAP_PHASES = [
  "screening",
  "intro",
  "scoring",
  "thankyou",
  "details",
  "otp",
  "plan",
];

export const EMPTY_DETAILS = {
  firstName: "",
  lastName: "",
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
  // The address whose code was verified for this session. The plan screen
  // only shows while the details email still matches it.
  verifiedEmail: null,
});

// Version 1 had one name field, six detail steps (name, gender, age,
// location, phone, email) and the thank-you card last, after the code.
// Moves such a save to today's shape so nobody loses their progress.
const migrateSession = (s) => {
  if (s?.version !== 1) return s;
  const { name = "", ...details } = s.details;
  const { firstName, lastName } = splitName(name);
  return {
    ...s,
    version: STORAGE_VERSION,
    phase: s.phase === "thankyou" ? "plan" : s.phase,
    details: { ...details, firstName, lastName },
    // Without a last name, the name screen has to be filled in again
    detailsStep: lastName ? ([0, 1, 2, 2, 3, 3][s.detailsStep] ?? 0) : 0,
  };
};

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
    const saved = migrateSession(JSON.parse(localStorage.getItem(STORAGE_KEY)));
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

// True if this browser has a started, unfinished roadmap that the roadmap
// page will resume. Once the email is verified the roadmap is already
// saved, so it no longer counts even if Continue hasn't been clicked.
export const hasPendingRoadmap = () => {
  const { screeningAnswers, verifiedEmail, details } = loadRoadmapSession();
  const isSaved = !!verifiedEmail && verifiedEmail === details.email;
  return screeningAnswers.length > 0 && !isSaved;
};

export const persistRoadmapSession = (session) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Private mode / storage full: the roadmap still works, just not across refreshes
  }
};

// Called when the user leaves the finished roadmap. Remembers which session was
// completed and its verified email, so the subscription cards and page can
// find it, and clears the progress so the next visit starts a new roadmap.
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
