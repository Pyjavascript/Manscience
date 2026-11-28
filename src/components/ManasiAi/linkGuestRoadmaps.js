import { QUESTIONNAIRE } from "./constants.js";
import {
  classifyScreening,
  buildRoadmapPayload,
  buildRoadmapTurns,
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

// One run per user at a time, so App and a page can both call it safely
const runs = new Map();

const copyToAccount = async (userId, s) => {
  const screening = s.screening_answers || [];
  const answers = s.domain_answers || {};
  const dataset =
    screening.length === QUESTIONNAIRE.length ? classifyScreening(screening) : [];

  // Must succeed, or the roadmap is retried next time
  await submitRoadmap(buildRoadmapPayload(answers, dataset, userId), userId);

  // Nice to have: failures are logged, not retried (a retry could save
  // chat turns twice)
  if (s.demographics?.name) {
    await saveProfileDetails(userId, s.demographics).catch((err) =>
      console.error("Failed to save profile details:", err),
    );
  }
  await saveChatTurnsInOrder({
    sessionId: s.id,
    userId,
    turns: buildRoadmapTurns(screening, dataset, answers),
  }).catch((err) => console.error("Failed to copy roadmap to chat history:", err));

  await markRoadmapSessionSynced(s.id);
};

// Resolves to the roadmaps that were waiting to be copied into the account
export const linkGuestRoadmaps = (user) => {
  if (!user?.id) return Promise.resolve([]);
  if (!runs.has(user.id)) {
    const run = (async () => {
      const sessions = await linkMyRoadmapSessions();
      for (const s of sessions) {
        try {
          await copyToAccount(user.id, s);
        } catch (err) {
          console.error(`Failed to add roadmap ${s.id} to account:`, err);
        }
      }
      return sessions;
    })().finally(() => runs.delete(user.id));
    runs.set(user.id, run);
  }
  return runs.get(user.id);
};
