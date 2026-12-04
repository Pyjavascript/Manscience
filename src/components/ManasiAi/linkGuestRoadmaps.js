import { QUESTIONNAIRE } from "./constants.js";
import {
  buildRoadmapDataset,
  buildRoadmapPayload,
  buildRoadmapTurns,
  getClassification,
} from "./helpers.js";
import {
  linkMyRoadmapSessions,
  markRoadmapSessionSynced,
  submitRoadmap,
  saveProfileDetails,
  saveChatTurnsInOrder,
} from "./api.js";

// Roadmaps are saved as guest records against a verified email. When
// someone signs in with a confirmed account on that email, this attaches
// those roadmaps to the account and does what needs a user id: sends the
// roadmap to the roadmap backend, fills the profile and copies the answers
// into chat history. A roadmap whose copy fails is retried on next sign-in.

// Roadmaps being copied right now, so App and a page calling this at the
// same time don't copy one twice
const copying = new Set();

const copyToAccount = async (userId, s) => {
  const screening = s.screening_answers || [];
  const answers = s.domain_answers || {};
  // A roadmap from before the current screening has fewer answers: it keeps
  // its stored classification, and its answers aren't copied to history,
  // as they don't match today's questions
  const isCurrentScreening = screening.length === QUESTIONNAIRE.length;
  const dataset = buildRoadmapDataset(screening);
  const classification = getClassification(screening) || s.classification;

  // Must succeed, or the roadmap is retried next time
  await submitRoadmap(
    buildRoadmapPayload(answers, dataset, classification, userId),
    userId,
  );

  // Nice to have: failures are logged, not retried (a retry could save
  // chat turns twice)
  if (s.demographics?.name) {
    await saveProfileDetails(userId, s.demographics).catch((err) =>
      console.error("Failed to save profile details:", err),
    );
  }
  if (isCurrentScreening) {
    await saveChatTurnsInOrder({
      sessionId: s.id,
      userId,
      turns: buildRoadmapTurns(screening, dataset, answers),
    }).catch((err) => console.error("Failed to copy roadmap to chat history:", err));
  }

  await markRoadmapSessionSynced(s.id);
};

// Copies in the background, one roadmap after another
const copyInBackground = async (userId, sessions) => {
  for (const s of sessions) {
    try {
      await copyToAccount(userId, s);
    } catch (err) {
      console.error(`Failed to add roadmap ${s.id} to account:`, err);
    } finally {
      copying.delete(s.id);
    }
  }
};

// Attaches the user's guest roadmaps to their account (one quick database
// call) and resolves as soon as that's done, to the roadmaps waiting to be
// copied. The slow copying (roadmap backend, chat history) carries on in
// the background, so pages don't wait for it.
export const linkGuestRoadmaps = async (user) => {
  if (!user?.id) return [];
  const sessions = await linkMyRoadmapSessions();
  const toCopy = sessions.filter((s) => !copying.has(s.id));
  for (const s of toCopy) copying.add(s.id);
  copyInBackground(user.id, toCopy);
  return sessions;
};
