import { motion, useReducedMotion } from "framer-motion";
import journey from "../../assets/Ai/journey.svg";
import journeyWhite from "../../assets/Ai/journeyWhite.svg";
import {
  SCREENING_COMPLETE_MESSAGE,
  ROADMAP_CONTROL_HEIGHT,
} from "./constants";

// Completion badge: the circle pops in, then the tick draws itself.
// Decorative, as the message below it already says the screening is done.
const CompletionTick = () => {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        scale: { type: "spring", stiffness: 260, damping: 18, delay: 0.1 },
        opacity: { duration: 0.2, delay: 0.1 },
      }}
      className="shrink-0 p-[8px] rounded-full bg-[#FAF4E8]/25"
    >
      <div className="size-[64px] flex items-center justify-center rounded-full bg-[#FAF4E8] text-[#68270B]">
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="size-[36px]"
        >
          <motion.path
            d="M3.5 8.5l3 3 6-7"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? false : { opacity: 0, pathLength: 0 }}
            animate={{ opacity: 1, pathLength: 1 }}
            transition={{
              pathLength: { duration: 0.4, delay: 0.4, ease: "easeOut" },
              opacity: { duration: 0.01, delay: 0.4 },
            }}
          />
        </svg>
      </div>
    </motion.div>
  );
};

// Shown between the screening questions and the domain scoring
const ScreeningComplete = ({ onBegin }) => (
  <main className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-6 md:gap-10 max-w-2xl w-full mx-auto px-4">
    <CompletionTick />

    <p className="text-[22px] md:text-[32px] font-medium text-white tracking-[-3%] leading-[1.25] max-w-82.5 md:max-w-120">
      {SCREENING_COMPLETE_MESSAGE}
    </p>

    <button
      onClick={onBegin}
      className={`group flex items-center justify-center gap-2.5 font-medium text-[14px] md:text-[16px] ${ROADMAP_CONTROL_HEIGHT} min-w-[140px] px-6 md:px-10 rounded-full transition-all duration-200 cursor-pointer active:scale-95 bg-[#FAF4E8] text-[#68270B] hover:bg-[#68270B] hover:text-white`}
    >
      <img src={journey} alt="" className="group-hover:hidden" />
      <img src={journeyWhite} alt="" className="hidden group-hover:block" />
      <span className="manrope">Begin My Journey</span>
    </button>
  </main>
);

export default ScreeningComplete;
