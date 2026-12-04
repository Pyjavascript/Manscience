import { CORE_DOMAINS, ND_DOMAINS, NT_DOMAINS } from "../../data/questionnaires.js";
import {
  CHILD_AGE_LIMIT,
  DEVELOPMENTAL_HELP_OPTIONS,
  QUESTIONNAIRE,
  SCREENING_MAX_AGE,
  WELLBEING_HELP_OPTIONS,
} from "./constants.js";

export const getCurrentTime = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const generateSessionId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "session_" + Math.random().toString(36).substring(2, 11);
};

// ---------- Names ----------
// The roadmap asks for first and last name; everywhere else (profile,
// account) keeps one full name

export const fullName = ({ firstName, lastName }) =>
  `${firstName.trim()} ${lastName.trim()}`.trim();

// The first word is the first name, the rest the last name
export const splitName = (name) => {
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
};

// ---------- Message factories ----------

export const createUserMessage = (content) => ({
  role: "user",
  content,
  time: getCurrentTime(),
});

// Marks the CTA on the message at `index` as used so its buttons disappear
export const withActiveCta = (messages, index, label) =>
  messages.map((m, idx) => (idx === index ? { ...m, activeCta: label } : m));

// Compares URLs loosely so ".../tomatis" and ".../tomatis/" count as one
const normalizeUrl = (url) => url.trim().toLowerCase().replace(/\/+$/, "");

// Link buttons for a /chat reply: the main cta_url first, then any link
// actions, skipping URLs that are already shown
export const getLinkCtas = (cta) => {
  const candidates = [
    { label: cta.cta_trigger, url: cta.cta_url },
    ...(cta.actions ?? [])
      .filter((a) => a.action_type === "Link" && a.available !== false)
      .map((a) => ({ label: a.label, url: a.url })),
  ];

  const seen = new Set();
  return candidates.reduce((links, { label, url }) => {
    if (!url) return links;
    const key = normalizeUrl(url);
    if (seen.has(key)) return links;
    seen.add(key);
    links.push({ label: label || "Learn More", url });
    return links;
  }, []);
};

// ---------- Screening & scoring ----------

const isScreeningComplete = (answers) =>
  Array.isArray(answers) && answers.length === QUESTIONNAIRE.length;

// The answer to the screening question with this `key` (see QUESTIONNAIRE)
const screeningValue = (answers, key) =>
  answers[QUESTIONNAIRE.findIndex((q) => q.key === key)];

const countTicks = (ticked, options) =>
  ticked.filter((opt) => options.includes(opt)).length;

// "ND" or "NT" from the "help with" ticks: more developmental ticks than
// wellbeing ones, a tie, or nothing ticked is ND; otherwise NT. Null until
// the screening is finished.
export const getClassification = (answers) => {
  if (!isScreeningComplete(answers)) return null;
  const help = screeningValue(answers, "help");
  const ticked = Array.isArray(help) ? help : [];
  return countTicks(ticked, DEVELOPMENTAL_HELP_OPTIONS) >=
    countTicks(ticked, WELLBEING_HELP_OPTIONS)
    ? "ND"
    : "NT";
};

const isChild = (answers) =>
  Number(screeningValue(answers, "age")) < CHILD_AGE_LIMIT;

// The rating questions the screening picks: the core domains, then the ND
// or NT module, worded for a child (answered by a parent) under 18 and for
// an adult otherwise. The NT module is adults only, so a child classed NT
// gets the core domains alone. Each domain is { domain, type, questions }
// with the questions as plain text. Empty until the screening is finished.
export const buildRoadmapDataset = (answers) => {
  const classification = getClassification(answers);
  if (!classification) return [];

  const child = isChild(answers);
  const module = classification === "ND" ? ND_DOMAINS : child ? [] : NT_DOMAINS;
  return [...CORE_DOMAINS, ...module].map(({ domain, type, questions }) => ({
    domain,
    type,
    questions: questions.map((q) => (child ? q.child : q.adult)),
  }));
};

const getSeverity = (percentage) => {
  if (percentage >= 70) return "High";
  if (percentage >= 40) return "Moderate";
  return "Low";
};

// Converts the per-domain ratings into the body sent to the roadmap APIs
export const buildRoadmapPayload = (answers, dataset, classification, userId) => {
  const score = Object.keys(answers).map((domainName) => {
    const ratings = answers[domainName];
    const rawScore = ratings.reduce((sum, val) => sum + val, 0);
    const percentage = Math.round((rawScore / (ratings.length * 5)) * 100);
    const domainObj = dataset.find((item) => item.domain === domainName);

    return {
      domain: domainName,
      domain_type: domainObj?.type || null,
      Score: percentage,
      Severity: getSeverity(percentage),
    };
  });

  return {
    user_id: userId,
    Classification: classification,
    score,
  };
};

// A screening answer as one line of text, for chat history and reports
export const formatScreeningAnswer = (question, value) => {
  if (value === null || value === undefined) return "";
  if (question.kind === "age") {
    return Number(value) >= SCREENING_MAX_AGE ? `${SCREENING_MAX_AGE}+` : String(value);
  }
  if (question.kind === "multi") {
    return value.length ? value.join(", ") : "None selected";
  }
  if (question.kind === "diagnosis") {
    const detail = value.detail?.trim();
    return value.answer === "Yes" && detail ? `Yes: ${detail}` : value.answer;
  }
  return value;
};

// True once every question in every domain of `dataset` has a rating
export const isScoringComplete = (answers, dataset) =>
  dataset.length > 0 &&
  dataset.every(
    (d) => (answers[d.domain]?.length ?? 0) >= d.questions.length,
  );

// The roadmap's answers as chat-history turns, in the order they were
// asked: screening first, then each domain's questions
export const buildRoadmapTurns = (screeningAnswers, dataset, answers) => [
  ...QUESTIONNAIRE.map((q, i) => ({
    question: q.question,
    answer: formatScreeningAnswer(q, screeningAnswers[i]),
  })),
  ...dataset.flatMap((d) =>
    (answers[d.domain] || []).map((rating, qi) => ({
      question: `[${d.domain}] ${d.questions[qi]}`,
      answer: `Severity Rating: ${rating}/5`,
    })),
  ),
];

// ---------- Roadmap page routing ----------

export const AI_PAGE_PATH = "/ai";
export const ROADMAP_PAGE_PATH = "/roadmap";
const AUTH_PAGE_PATH = "/auth";
export const PROFILE_PAGE_PATH = "/profile";
const DEFAULT_RETURN_PATH = AI_PAGE_PATH;
const AI_RETURN_STORAGE_KEY = "manasi_ai_return_to";

const isUnderPath = (pathname, base) =>
  pathname === base || pathname.startsWith(`${base}/`);

// Same-origin path for `value`, or null if it points anywhere else
// or into one of the `excludedBases` sections of the site
const toSameOriginPath = (value, ...excludedBases) => {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (excludedBases.some((base) => isUnderPath(url.pathname, base))) {
      return null;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
};

// Where the AI page's close button goes: the page the user opened the AI
// from. Remembered for the tab so a roadmap or login round-trip doesn't
// lose it.
export const resolveAiReturnPath = (from) => {
  const fresh =
    toSameOriginPath(from, AI_PAGE_PATH, ROADMAP_PAGE_PATH) ||
    toSameOriginPath(
      document.referrer,
      AI_PAGE_PATH,
      ROADMAP_PAGE_PATH,
      AUTH_PAGE_PATH,
    );
  try {
    if (fresh) sessionStorage.setItem(AI_RETURN_STORAGE_KEY, fresh);
    return fresh || sessionStorage.getItem(AI_RETURN_STORAGE_KEY) || "/";
  } catch {
    return fresh || "/";
  }
};

// Link to the roadmap page that remembers where the user came from
export const getRoadmapUrl = (
  returnTo = window.location.pathname + window.location.search,
) => `${ROADMAP_PAGE_PATH}?from=${encodeURIComponent(returnTo)}`;

// Login page link that brings the user back to this exact URL afterwards
export const getAuthUrl = (
  returnTo = window.location.pathname +
    window.location.search +
    window.location.hash,
) => `${AUTH_PAGE_PATH}?redirect=${encodeURIComponent(returnTo)}`;

// Where to send the user after submitting: ?from=, then the referring
// page on this site, then the AI chat
export const resolveRoadmapReturnPath = (from) =>
  toSameOriginPath(from, ROADMAP_PAGE_PATH) ||
  toSameOriginPath(document.referrer, ROADMAP_PAGE_PATH) ||
  DEFAULT_RETURN_PATH;

// ---------- Chat history ----------

const ROADMAP_SESSION_TITLE = "Roadmap Assessment";

export const isRoadmapSession = (record) =>
  record.title === ROADMAP_SESSION_TITLE;

// Roadmaps saved before the current screening had 4 screening questions and
// one of two fixed question sets: 49 rating questions (ND) or 50 (NT),
// picked by this rule. Kept so their history still shows as complete.
const LEGACY_SCREENING_LENGTH = 4;
const LEGACY_RATING_TOTALS = { ND: 49, NT: 50 };
const legacyClassification = ([onset, settings, lifeEvent, mentioned]) => {
  let nd = 0;
  let nt = 0;
  if (onset === "Early Childhood") nd++;
  if (onset === "Started Recently") nt++;
  if (settings === "Yes" || settings === "No") nd++;
  if (lifeEvent === "Yes" || lifeEvent === "No") nd++;
  if (mentioned === "Yes") nd++;
  if (mentioned === "No") nt++;
  return nd >= nt ? "ND" : "NT";
};

// Screening answers back from their history text (see formatScreeningAnswer).
// Only what routing needs has to survive: the age and the ticked options.
const screeningAnswersFromTurns = (turns) =>
  QUESTIONNAIRE.map((q, i) => {
    const text = String(turns[i]?.answer ?? "");
    if (q.kind === "age") return parseInt(text, 10);
    if (q.kind === "multi") return q.options.filter((opt) => text.includes(opt));
    return text;
  });

// The screening answers pick the domain set, which fixes how many
// questions the roadmap has. Total is null until screening is done.
export const getRoadmapProgress = (record) => {
  const turns = record.history || [];
  const answered = turns.length;
  const isLegacy =
    answered > 0 && turns[0].question !== QUESTIONNAIRE[0].question;

  if (isLegacy) {
    if (answered < LEGACY_SCREENING_LENGTH) {
      return { answered, total: null, isComplete: false };
    }
    const classification = legacyClassification(
      turns.slice(0, LEGACY_SCREENING_LENGTH).map((turn) => turn.answer),
    );
    const total = LEGACY_SCREENING_LENGTH + LEGACY_RATING_TOTALS[classification];
    return { answered, total, isComplete: answered >= total };
  }

  if (answered < QUESTIONNAIRE.length) {
    return { answered, total: null, isComplete: false };
  }
  const dataset = buildRoadmapDataset(screeningAnswersFromTurns(turns));
  const total =
    QUESTIONNAIRE.length +
    dataset.reduce((sum, domain) => sum + domain.questions.length, 0);
  return { answered, total, isComplete: answered >= total };
};

// Every roadmap attempt, newest first. Completed sessions (from
// roadmap_sessions) replace their chat history copy, which can be partial
// and is dated when it was copied. Chat history covers roadmaps from before
// sessions existed. Falls back to the stored result's date when neither
// has a finished attempt.
export const buildRoadmapTimeline = (
  records,
  roadmapRow,
  completedSessions = [],
) => {
  const sessionIds = new Set(completedSessions.map((s) => s.id));
  const entries = [
    ...completedSessions.map((s) => ({
      id: s.id,
      date: s.completed_at,
      isComplete: true,
    })),
    ...records
      .filter((r) => isRoadmapSession(r) && !sessionIds.has(r.session_id))
      .map((record) => ({
        id: record.session_id,
        date: record.updated_at,
        turns: record.history || [],
        ...getRoadmapProgress(record),
      })),
  ];

  if (roadmapRow?.updated_at && !entries.some((e) => e.isComplete)) {
    entries.push({
      id: "saved-roadmap",
      date: roadmapRow.updated_at,
      turns: [],
      answered: null,
      total: null,
      isComplete: true,
    });
  }

  return entries.sort((a, b) => new Date(b.date) - new Date(a.date));
};

const formatTime = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : getCurrentTime();

// Sidebar label: the first message for chats, the stored title otherwise
export const getConversationTitle = (record) => {
  const firstQuestion = record.history?.[0]?.question?.trim();
  if (record.title === ROADMAP_SESSION_TITLE || !firstQuestion) {
    return record.title || "Untitled chat";
  }
  return firstQuestion;
};

const dayLabel = (date, now) => {
  const startOfDay = (d) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);

  if (daysAgo <= 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  if (daysAgo < 7) return date.toLocaleDateString([], { weekday: "long" });
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
};

// Newest first, bucketed as [{ label: "Today", items: [...] }, ...]
export const groupConversationsByDay = (records, now = new Date()) => {
  const groups = [];
  [...records]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .forEach((record) => {
      const label = dayLabel(new Date(record.updated_at), now);
      const last = groups[groups.length - 1];
      if (last?.label === label) last.items.push(record);
      else groups.push({ label, items: [record] });
    });
  return groups;
};

const ROADMAP_SUBMITTED_MESSAGE = "Thank you for submitting this roadmap.";
const ROADMAP_UNFINISHED_MESSAGE =
  "This roadmap wasn't finished. You can start a new one any time from the chat.";

// Rebuilds chat messages from a stored conversation. Roadmap answers aren't
// replayed in the chat; the session shows a single closing note instead.
export const historyToMessages = (record) => {
  const time = formatTime(record.updated_at);

  if (isRoadmapSession(record)) {
    const { isComplete } = getRoadmapProgress(record);
    return [
      {
        role: "assistant",
        content: isComplete
          ? ROADMAP_SUBMITTED_MESSAGE
          : ROADMAP_UNFINISHED_MESSAGE,
        time,
      },
    ];
  }

  return (record.history || []).flatMap(
    ({ question, answer, cta, response_id }) => [
      { role: "user", content: question, time },
      {
        role: "assistant",
        content: answer,
        cta: cta ?? null,
        // Only present if the history endpoint returns it
        responseId: response_id ?? null,
        time,
      },
    ],
  );
};

// ---------- Stored roadmaps ----------

export const ROADMAP_RESULTS_TABLE = "user_roadmap_results";

// Flattens a user_roadmap_results row (result / raw jsonb) into the
// mapped_domains / aggregated_therapies shape the dashboards and PDFs use
export const normalizeRoadmapResult = (row) => {
  if (!row) return null;
  const result = row.result || {};
  const raw = row.raw || result.raw || {};
  const domains = result.scores || raw.score || [];

  return {
    ...row,
    classification:
      row.classification || result.classification || raw.Classification,
    mapped_domains: domains.map((d) => ({
      domain: (d.domain || "").trim(),
      domain_type: d.domain_type ?? d.type,
      score: d.score ?? d.Score,
      severity: d.severity ?? d.Severity,
    })),
    aggregated_therapies: result.aggregated_therapies || [],
    practitioner_summary: result.practitioner_summary || "",
  };
};

// The same shape as normalizeRoadmapResult, for a guest roadmap session
// (roadmap_sessions row) that has no account yet: its answers are scored here,
// as linkGuestRoadmaps does before sending them. `payload` is what the
// mapped-therapies API takes; therapies are fetched separately.
export const guestRoadmapResult = (session) => {
  const screening = session.screening_answers || [];
  const classification =
    getClassification(screening) || session.classification;
  const dataset = buildRoadmapDataset(screening);
  const payload = buildRoadmapPayload(
    session.domain_answers || {},
    dataset,
    classification,
    session.id,
  );

  return {
    id: session.id,
    user_id: null,
    isGuest: true,
    classification,
    updated_at: session.completed_at || session.updated_at,
    payload,
    mapped_domains: payload.score.map((d) => ({
      domain: (d.domain || "").trim(),
      domain_type: d.domain_type,
      score: d.Score,
      severity: d.Severity,
    })),
    aggregated_therapies: [],
    practitioner_summary: "",
  };
};

// Index of the first question in the visible window of `visibleRows`
// questions (4 normally, fewer on short phones). The current question sits
// one row from the top when there's room, and is always kept in view.
export const getQuestionWindowStart = (
  totalQuestions,
  currentIdx,
  visibleRows = 4,
) => {
  if (totalQuestions <= visibleRows) return 0;
  const rowsAbove = visibleRows >= 3 ? 1 : 0;
  const maxStart = totalQuestions - visibleRows;
  return Math.min(Math.max(currentIdx - rowsAbove, 0), maxStart);
};
