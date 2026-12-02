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

// Initial screening questions shown before the domain scoring.
// `lines` are the question's lines as broken in the design; `question` is
// the same text as one sentence, which is what gets saved to history.
export const QUESTIONNAIRE = [
  {
    id: 0,
    lines: [
      "When did you first begin",
      "noticing these difficulties in",
      "everyday life?",
    ],
    options: ["Early Childhood", "Started Recently", "Not Sure"],
  },
  {
    id: 1,
    lines: [
      "Do these challenges occur",
      "across different settings?",
      "(home, school, work, social)",
    ],
    options: ["Yes", "No", "Not Sure"],
  },
  {
    id: 2,
    lines: [
      "Did these difficulties begin",
      "after an illness, injury, or major",
      "life event?",
    ],
    options: ["Yes", "No", "Not Sure"],
  },
  {
    id: 3,
    lines: [
      "Has a professional mentioned",
      "autism, ADHD, dyslexia, or a",
      "related condition?",
    ],
    options: ["Yes", "No", "Not Sure"],
  },
].map((q) => ({ ...q, question: q.lines.join(" ") }));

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
