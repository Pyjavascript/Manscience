import { motion } from "framer-motion";
import { BRAIN_IMAGE_URL, ROADMAP_CONTROL_HEIGHT } from "./constants";

// Thank-you card shown once the email is verified. The roadmap saves on its
// own while this shows; the button then only goes on to the subscription
// page. If saving fails, the button retries it instead.
const RoadmapCompleted = ({ isSaving, error, onRetry, onContinue }) => (
  <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full">
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      className="my-auto w-full max-w-[480px] mx-auto px-4 text-center"
    >
      <div className="w-full bg-[#68270B]/20 rounded-[36px] p-3 text-white flex flex-col items-center gap-6 overflow-hidden relative">
        <img
          src={BRAIN_IMAGE_URL}
          alt="Brain Illustration"
          className="w-full h-auto object-cover rounded-[28px] [@media(max-height:700px)]:max-h-[180px]"
        />

        <div className="flex flex-col items-center gap-3 px-4">
          <span className="text-[14px] md:text-[16px] font-normal text-white/85 tracking-[2%]">
            Thank You
          </span>
          <h2 className="text-[26px] md:text-[32px] font-medium leading-[1.15] text-white tracking-[-3%] text-balance">
            Roadmap Completed!
          </h2>
          <p className="text-[14px] md:text-[15px] text-white/85 leading-normal max-w-85 font-normal text-balance">
            Personalised information
            &amp; practitioners will reach out within 3–5&nbsp;days.
          </p>
        </div>

        <button
          onClick={error ? onRetry : onContinue}
          disabled={isSaving}
          className={`w-full ${ROADMAP_CONTROL_HEIGHT} flex items-center justify-center bg-[#68270B] hover:bg-[#521e08] text-white font-medium rounded-full text-[16px] md:text-[18px] transition duration-200 active:scale-98 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isSaving ? "Saving your roadmap" : error ? "Try again" : "Continue"}
        </button>

        {error && (
          <p role="alert" className="text-[12px] md:text-[14px] text-white/90 pb-2 px-4">
            {error}
          </p>
        )}
      </div>
    </motion.div>
  </main>
);

export default RoadmapCompleted;
