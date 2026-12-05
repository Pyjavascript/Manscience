import { motion } from "framer-motion";
import PlanChart from "./PlanChart";
import StepHeading from "./StepHeading";
import StepNav from "./StepNav";

// Shown once the email is verified and the roadmap is saved, just before
// the subscription cards. The chart is an illustration, the same for everyone. It shrinks on
// short screens so everything fits without scrolling.
const PlanPreview = ({ onBack, onContinue }) => (
  <main className="flex-1 min-h-0 flex flex-col w-full">
    <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
      <motion.div
        initial={{ opacity: 0, transform: "translateY(16px)" }}
        animate={{ opacity: 1, transform: "translateY(0px)" }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center w-full text-center gap-[clamp(20px,4dvh,30px)] pt-[max(12px,calc(40dvh-200px))] pb-[12px] md:my-auto md:py-[56px]"
      >
        {/* From md up the logo floats over the top of the page, so the
            content is centred with 56px kept clear above it (and below, to
            stay centred); the chart is sized so this still fits */}
        <StepHeading title={["A plan designed around your wellbeing"]} />

        <div className="flex flex-col justify-center items-center gap-2">
          <PlanChart className="w-full h-auto max-w-[clamp(260px,calc((100dvh-360px)*1.67),611px)] md:max-w-[clamp(260px,calc((100dvh-380px)*1.67),611px)]" />
         <p className="text-[8px] md:text-[13px] leading-[1.4] text-white/80 text-balance">
            Illustration only. It is not a prediction, and results vary from
            person to person.
          </p>
        </div>
{/* 
        <div className="flex flex-col items-center gap-[8px]">
          <p className="text-[18px] md:text-[16px] font-medium leading-[1.4] text-white text-balance">
            Based on your answers, this is the direction your plan works toward.
          </p>
         
        </div> */}
      </motion.div>
    </div>

    <StepNav onBack={onBack} onNext={onContinue} nextLabel="Continue" />
  </main>
);

export default PlanPreview;
