// API endpoints
export const CHAT_ENDPOINT = "https://web-production-9cd48.up.railway.app/chat";
const MANASI_API_BASE = "https://web-production-9cd48.up.railway.app";
export const SAVE_TURN_ENDPOINT = `${MANASI_API_BASE}/chat/save_turn`;
export const historyEndpoint = (uid) =>
  `${MANASI_API_BASE}/chat/user/${uid}/history`;
export const ROADMAP_SUBMIT_ENDPOINT = `${MANASI_API_BASE}/roadmap/submit`;
export const MAPPED_THERAPIES_ENDPOINT = `${MANASI_API_BASE}/roadmap/mapped-therapies`;
export const FEEDBACK_ENDPOINT = `${MANASI_API_BASE}/chat/feedback`;

// Country preselected in the roadmap details form
export const DEFAULT_COUNTRY = "India";

// Backend limit for the thumbs-down text (FEEDBACK_MAX_SUGGESTION_CHARS)
export const FEEDBACK_MAX_CHARS = 1000;

// Picture on the "Roadmap Completed!" screen
export const ROADMAP_COMPLETE_IMAGE_URL =
  "https://res.cloudinary.com/dspwbbjyt/image/upload/v1796130393/Group_1261155399_phnshs.png";

// Pictures on the roadmap's gender cards
export const MALE_IMAGE_URL =
  "https://res.cloudinary.com/dspwbbjyt/image/upload/v1796115029/Male_card_wq0fbc.png";
export const FEMALE_IMAGE_URL =
  "https://res.cloudinary.com/dspwbbjyt/image/upload/v1796115028/Female_card_kahtys.png";

// "How to use Manasi AI" video shown in the tutorial pop-up.
// Must be a direct video file link (e.g. .mp4), not a YouTube page link.
export const TUTORIAL_VIDEO_URL = "https://res.cloudinary.com/dspwbbjyt/video/upload/v1786289444/SAAS_video_yww5gm.mp4";

// "What would you most like help with?" options. Ticks from the first list
// count towards the ND module, ticks from the second towards the NT module
// (see classifyScreening in helpers.js).
export const DEVELOPMENTAL_HELP_OPTIONS = [
  "Reading, writing, spelling or maths",
  "Attention, focus or hyperactivity",
  "Speech, language or listening",
  "Making friends or social communication",
  "Sensitivity to sound, touch, light or food textures",
  "Coordination, balance, handwriting or physical milestones",
  "Meltdowns, rigid routines or repetitive behaviours",
];
export const WELLBEING_HELP_OPTIONS = [
  "Stress or anxiety",
  "Low mood or low motivation",
  "Sleep problems",
  "Memory, brain fog or slower thinking",
  "Recovery after stroke, head injury or illness",
  "Distress after a difficult or traumatic experience",
  "Ongoing pain or body tension",
  "Fatigue or low energy",
];

// Age slider range. The top value is shown as "60+"; under CHILD_AGE_LIMIT
// gets the child wording of the questions.
export const SCREENING_MIN_AGE = 1;
export const SCREENING_MAX_AGE = 60;
export const CHILD_AGE_LIMIT = 18;

// Initial screening questions shown before the domain scoring, one per
// screen. `lines` are the question's lines as broken in the design;
// `question` is the same text as one sentence, which is what gets saved to
// history. `kind` sets the answer control and the shape of the answer:
//   single    - one of `options` (a string)
//   age       - the age slider (a number)
//   multi     - any of `options`, none is fine (an array of strings)
//   diagnosis - Yes / No, with a text box on Yes ({ answer, detail })
// `key` names the answer for the routing in helpers.js.
export const QUESTIONNAIRE = [
  {
    key: "for",
    kind: "single",
    lines: ["Who are you filling", "this in for?"],
    options: ["Myself", "My child", "Another"],
  },
  {
    key: "age",
    kind: "age",
    lines: ["How old are they?"],
  },
  {
    key: "help",
    kind: "multi",
    lines: [
      "What would you most like",
      "help with?",
      "(select all that apply)",
    ],
    options: [...DEVELOPMENTAL_HELP_OPTIONS, ...WELLBEING_HELP_OPTIONS],
  },
  {
    key: "onset",
    kind: "single",
    lines: [
      "When did you first begin",
      "noticing these difficulties in",
      "everyday life?",
    ],
    options: ["Early Childhood", "Started Recently", "Not Sure"],
  },
  {
    key: "settings",
    kind: "single",
    lines: [
      "Do these challenges occur",
      "across different settings?",
      "(home, school, work, social)",
    ],
    options: ["Yes", "No", "Not Sure"],
  },
  {
    key: "diagnosis",
    kind: "diagnosis",
    lines: [
      "Has a professional mentioned",
      "autism, ADHD, dyslexia, or a",
      "related condition?",
    ],
    options: ["Yes", "No"],
  },
].map((q) => ({ ...q, question: q.lines.join(" ") }));

// The answer a screening question starts with: ticking nothing is a valid
// answer to the multi-select, so it starts empty rather than unanswered
export const initialScreeningAnswer = (step) =>
  QUESTIONNAIRE[step]?.kind === "multi" ? [] : null;

// Typed messages that open the roadmap page instead of hitting the chat API
export const ROADMAP_TRIGGER_PHRASES = [
  "Give me my personalized roadmap",
  "Help me navigate neuroplasticity",
];

export const RATING_OPTIONS = [1, 2, 3, 4, 5];

export const INITIAL_SCORING_STATE = {
  isActive: false,
  isCompleted: false,
  pendingPayload: null,
  dataset: [],
  currentDomainIdx: 0,
  currentQuestionIdx: 0,
  answers: {},
  selectedRating: null,
};

// Email verification code. OTP_LENGTH must match Supabase Auth's
// "Email OTP Length" setting; the code is checked automatically once this
// many digits are typed.
export const OTP_LENGTH = 6;
// Supabase allows one code per address every 60 seconds by default
export const OTP_RESEND_SECONDS = 60;
// Wrong codes allowed before the user has to request a new one
export const OTP_MAX_ATTEMPTS = 5;

export const SCREENING_COMPLETE_MESSAGE = "Screening done. Now let's map how your mind works.";
export const ROADMAP_ERROR_MESSAGE =
  "We encountered an issue saving your profile data records. Please try again.";

// One height for every roadmap button and input: 60px on every screen size.
// Use this instead of hard-coding heights so they stay in sync.
export const ROADMAP_CONTROL_HEIGHT = "h-[60px]";
