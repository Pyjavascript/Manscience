import { motion } from "framer-motion";
import { BRAIN_IMAGE_URL } from "./constants";

// Thank-you card shown once every question is answered, before the details
const ThankYouCard = ({ onContinue }) => (
  <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      className="my-auto mx-auto w-full max-w-[436px] p-[10px] pb-[16px] flex flex-col items-center gap-[30px] rounded-[40px] bg-[#68270B]/20 text-center text-white"
    >
      {/* Keeps its space while the picture loads. Its 30px radius is the card's
          40px minus the 10px padding, so the two curves run parallel. The SVG
          has its own rounder corners, so it is scaled up to crop them off */}
      <div className="w-full aspect-[2/1] overflow-hidden rounded-[30px] [@media(max-height:600px)]:aspect-[3/1]">
        <img
          src={BRAIN_IMAGE_URL}
          alt=""
          className="size-full object-cover scale-105"
        />
      </div>

      <div className="flex flex-col items-center gap-[12px] px-[10px]">
        {/* <p className="text-[14px] md:text-[16px] font-normal leading-[1.4] text-white/90">
          Thank You
        </p> */}
        <h1 className="text-[22px] md:text-[30px] font-medium leading-[1.1] tracking-[-0.04em]">
          Thoughtfully designed
          <br />
          with licensed therapists.
        </h1>
        <p className="text-[13px] md:text-[14px] font-normal leading-[1.2] text-white/90">
          Expert-guided exercises for a
          <br />
          healthier mind.
        </p>
      </div>

      <div className="w-full px-[6px]">
        <button
          type="button"
          onClick={onContinue}
          className="w-full h-[60px] md:h-[72px] flex items-center justify-center rounded-full bg-white text-[#B77145] text-[16px] md:text-[20px] font-medium cursor-pointer transition-[background-color,color,transform] duration-200 hover:bg-[#68270B] hover:text-white active:scale-[0.98]"
        >
          Continue
        </button>
      </div>
    </motion.div>
  </main>
);

export default ThankYouCard;
