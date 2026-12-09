import { useState } from "react";
import { AI_PAGE_PATH, getRoadmapUrl } from "./ManasiAi/helpers";
import { hasPendingRoadmap } from "./ManasiAi/roadmapSession";
import loaderGif from "../assets/profile/loader.gif";

// Shared type scale so every card in the pop-up reads the same way
const CARD_CLASS = "bg-white rounded-[24px] md:rounded-[30px] p-5 md:p-7";
const CARD_TITLE_SIZE = "text-[16px] md:text-[18px] font-medium leading-[130%]";
const CARD_TEXT_SIZE = "text-[13px] md:text-[14px] leading-[140%]";
const CARD_TITLE_CLASS = `${CARD_TITLE_SIZE} text-[#5F2305]`;
// Same size as the buttons in the profile pop-up
const BUTTON_CLASS =
  "w-full bg-[#B77145] hover:opacity-90 text-white text-[14px] md:text-[15px] font-semibold rounded-full h-[48px] md:h-[52px] flex items-center justify-center leading-[124%] transition cursor-pointer";

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const SectionTitle = ({ children }) => (
  <h3 className="text-[13px] md:text-[14px] font-medium text-[#B77145]/70 mb-3 px-1">
    {children}
  </h3>
);

// Brown check circle, as on the profile page's "Completed" pill
const CheckCircle = () => (
  <span className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-[#B77145] flex items-center justify-center shrink-0">
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="white"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

// Started but not finished: the roadmap page picks up where the user left off
const PendingRoadmap = ({ onContinue }) => (
  <div className={CARD_CLASS}>
    <p className={CARD_TITLE_CLASS}>Roadmap pending</p>
    <div className="mt-[20px]">
      <button onClick={onContinue} className={BUTTON_CLASS}>
        Continue roadmap
      </button>
    </div>
  </div>
);

// Most recent finished roadmap
const CompletedRoadmap = ({ entry }) => (
  <div className={`${CARD_CLASS} flex items-center gap-4`}>
    <CheckCircle />
    <div className="flex flex-col gap-0.5 min-w-0">
      <p className={CARD_TITLE_CLASS}>Roadmap completed</p>
      <p className={`${CARD_TEXT_SIZE} text-[#B77145]/70`}>
        {formatDate(entry.date)}
      </p>
    </div>
  </div>
);

// One row in the "Earlier" list, with softer text than the cards above
const EarlierRoadmap = ({ entry }) => (
  <li className="flex items-center justify-between gap-3 px-5 md:px-7 py-4">
    <p className={`${CARD_TEXT_SIZE} font-medium text-[#5F2305]/70 min-w-0`}>
      Completed roadmap
    </p>
    <span className={`${CARD_TEXT_SIZE} text-[#B77145]/70 shrink-0`}>
      {formatDate(entry.date)}
    </span>
  </li>
);

// The journey sections on their own, so the profile pop-up can show them too.
// `timeline` is null while it loads.
export const JourneyContent = ({ timeline }) => {
  // Checked each time it opens. Unfinished chat history entries are
  // ignored: they can't be resumed, and may be partial copies of roadmaps
  // that were finished.
  const [isPending] = useState(hasPendingRoadmap);
  const [latestComplete, ...earlier] = (timeline ?? []).filter(
    (e) => e.isComplete,
  );

  // Resumes the pending roadmap if there is one, otherwise starts a new one
  const openRoadmap = () => {
    window.location.href = `${window.location.origin}${getRoadmapUrl(AI_PAGE_PATH)}`;
  };

  return (
    <>
      <section>
        <SectionTitle>Roadmap</SectionTitle>
        {!isPending && !timeline ? (
          <div className="flex items-center justify-center py-[24px]">
            <img
              src={loaderGif}
              alt="Loading your roadmaps…"
              className="w-[56px] h-[56px] object-contain"
            />
          </div>
        ) : !isPending && !latestComplete ? (
          <div className={CARD_CLASS}>
            <p className={CARD_TITLE_CLASS}>
              You haven't completed a roadmap yet
            </p>
            <div className="mt-[20px]">
              <button onClick={openRoadmap} className={BUTTON_CLASS}>
                Start my roadmap
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {isPending && <PendingRoadmap onContinue={openRoadmap} />}
            {latestComplete && <CompletedRoadmap entry={latestComplete} />}
          </div>
        )}
      </section>

      {earlier.length > 0 && (
        <section>
          <SectionTitle>Earlier</SectionTitle>
          <ul className="bg-white rounded-[24px] md:rounded-[30px] divide-y divide-[#B77145]/15">
            {earlier.map((entry) => (
              <EarlierRoadmap key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
};

// The user's roadmap history. `timeline` is null while it loads.
const ProfileHistoryModal = ({ onClose, timeline }) => {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-white/70 z-50 flex justify-center items-center p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="My Journey"
        className="bg-[#FAF4EB] w-full max-w-[600px] max-h-[90vh] rounded-[32px] md:rounded-[40px] overflow-y-auto scrollbar-none shadow-xl manrope"
      >
        <div className="sticky top-0 z-10 bg-[#FAF4EB] flex items-center justify-between gap-4 px-5 md:px-8 pt-6 md:pt-8 pb-5">
          <h2 className="text-[22px] md:text-[28px] font-medium text-[#5F2305] leading-[120%] tracking-[-2%]">
            My Journey
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 flex items-center justify-center rounded-full text-[#68270B] text-[18px] font-bold hover:bg-[#68270B]/8 transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-8 md:gap-10 px-5 md:px-8 pb-6 md:pb-8">
          <JourneyContent timeline={timeline} />
        </div>
      </div>
    </div>
  );
};

export default ProfileHistoryModal;
