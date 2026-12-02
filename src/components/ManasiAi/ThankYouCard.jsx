import { motion } from "framer-motion";
import { ROADMAP_COMPLETE_IMAGE_URL } from "./constants";

// Shown once every question is answered, before the details
const ThankYouCard = ({ onContinue }) => (
  <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[28px] md:pt-[50px]">
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      className="my-auto mx-auto w-full flex flex-col items-center text-center text-white"
    >
      {/* The rounded corners and logo are part of the picture, so it must not
          be cropped. width and height keep its space while it loads, and it
          shrinks on short screens so the button stays in view */}
      <img
        src={ROADMAP_COMPLETE_IMAGE_URL}
        alt=""
        width={413}
        height={323}
        className="w-full h-auto max-w-[clamp(180px,calc((100dvh_-_360px)_*_1.28),413px)]"
      />

      <h1 className="mt-[26px] md:mt-[32px] text-[24px] md:text-[34px] font-medium leading-[1.1] tracking-[-0.04em]">
        Roadmap Completed!
      </h1>

      <p className="mt-[14px] md:mt-[18px] text-[12px] md:text-[14px] font-light leading-[1.2] md:leading-[1.3]">
        Your first step is open. See what comes
        <br />
        next for you.
      </p>

      <button
        type="button"
        onClick={onContinue}
        className="shrink-0 mt-[22px] md:mt-[36px] h-[60px] md:h-[60px] px-[22px] md:px-[28px] flex items-center justify-center rounded-full bg-white text-[#B77145] text-[13px] md:text-[16px] font-medium tracking-[-0.02em] whitespace-nowrap cursor-pointer transition-[background-color,color,transform] duration-200 hover:bg-[#68270B] hover:text-white active:scale-[0.98]"
      >
        Unlock Full Roadmap
      </button>
    </motion.div>
  </main>
);

export default ThankYouCard;
