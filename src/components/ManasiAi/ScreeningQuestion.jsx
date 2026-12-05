import { Fragment } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  QUESTIONNAIRE,
  SCREENING_MAX_AGE,
  SCREENING_MIN_AGE,
} from "./constants";
import { ArrowLeft } from "./StepFooter";

const QUESTION_TRANSITION = { duration: 0.35, ease: [0.22, 1, 0.36, 1] };

const CheckIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3.5 8.5l3 3 6-7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// One answer card with the tick on the right. Long labels wrap to a second
// line instead of being cut off.
const OptionCard = ({ label, isSelected, onClick }) => (
  <button
    type="button"
    aria-pressed={isSelected}
    onClick={onClick}
    className={`w-full h-[var(--card)] shrink-0 px-[20px] md:px-[20px] flex items-center justify-between gap-[12px] rounded-[24px] lg:rounded-[30px] text-left text-[15px] md:text-[16px] leading-[1.25] font-semibold cursor-pointer transition-[background-color,color,transform] duration-200 active:scale-[0.99] ${
      isSelected
        ? "bg-[#FAF4E8] text-[#68270B]"
        : "bg-[#68270B]/5 text-white/60 hover:bg-[#68270B]/10 hover:text-white"
    }`}
  >
    <span className="line-clamp-2">{label}</span>
    {/* Unselected options show a faint bare tick in the same
      spot, so nothing shifts when one is picked */}
    <span
      className={`size-[calc(var(--card)-25px)] shrink-0 flex items-center justify-center rounded-full transition-colors duration-200 ${
        isSelected
          ? "bg-[#B77145] text-white"
          : "bg-transparent text-white/40"
      }`}
    >
      <CheckIcon />
    </span>
  </button>
);

const formatAge = (age) =>
  age >= SCREENING_MAX_AGE ? `${SCREENING_MAX_AGE}+` : String(age);

// Where the slider thumb sits before an age is picked
const AGE_SLIDER_START = 30;

// The age slider: the picked age in a card above it, in the same size and
// colours as an answer card. Next stays off until the slider is touched,
// so nobody moves on with an age they didn't choose.
const AgeSlider = ({ value, onChange }) => {
  const shown = value ?? AGE_SLIDER_START;
  const fill = `${((shown - SCREENING_MIN_AGE) / (SCREENING_MAX_AGE - SCREENING_MIN_AGE)) * 100}%`;
  const pick = (e) => onChange(Number(e.currentTarget.value));

  return (
    <div className="w-full max-w-[420px] flex flex-col gap-[16px]">
      <div
        aria-live="polite"
        className={`w-full h-[var(--card)] flex items-center justify-center rounded-[24px] lg:rounded-[30px] text-[15px] md:text-[16px] font-semibold transition-colors duration-200 ${
          value === null
            ? "bg-[#68270B]/5 text-white/60"
            : "bg-[#FAF4E8] text-[#68270B]"
        }`}
      >
        {value === null ? "Slide to choose an age" : `${formatAge(value)} years`}
      </div>

      <input
        type="range"
        min={SCREENING_MIN_AGE}
        max={SCREENING_MAX_AGE}
        step={1}
        value={shown}
        onChange={pick}
        // Picks the starting age too, when the thumb is tapped but not moved
        onPointerUp={pick}
        aria-label="Age"
        aria-valuetext={value === null ? "Not chosen" : `${formatAge(value)} years`}
        style={{ "--fill": fill }}
        className="w-full h-[28px] appearance-none bg-transparent cursor-pointer [&::-webkit-slider-runnable-track]:h-[6px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,#FAF4E8_var(--fill),rgb(255_255_255/0.2)_var(--fill))] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-[28px] [&::-webkit-slider-thumb]:mt-[-11px] [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#B77145] [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-[#FAF4E8] [&::-moz-range-track]:h-[6px] [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-[linear-gradient(to_right,#FAF4E8_var(--fill),rgb(255_255_255/0.2)_var(--fill))] [&::-moz-range-thumb]:size-[22px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#B77145] [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-[#FAF4E8]"
      />

      <div className="flex justify-between text-[12px] md:text-[14px] font-medium text-white/60 tabular-nums">
        <span>{SCREENING_MIN_AGE}</span>
        <span>{SCREENING_MAX_AGE}+</span>
      </div>
    </div>
  );
};

// The answer area for each kind of question (see QUESTIONNAIRE)
const Answers = ({ question, selectedOption, onSelect }) => {
  const { kind, options } = question;

  if (kind === "age") {
    return <AgeSlider value={selectedOption} onChange={onSelect} />;
  }

  if (kind === "multi") {
    const ticked = selectedOption || [];
    const toggle = (opt) =>
      onSelect(
        ticked.includes(opt)
          ? ticked.filter((o) => o !== opt)
          : // Kept in list order, whatever order they're ticked in
            options.filter((o) => o === opt || ticked.includes(o)),
      );
    // The list scrolls inside the fixed answer area, the half card at the
    // bottom showing there's more below
    return (
      <div className="w-full max-w-[420px] h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col gap-[10px]">
        {options.map((opt) => (
          <OptionCard
            key={opt}
            label={opt}
            isSelected={ticked.includes(opt)}
            onClick={() => toggle(opt)}
          />
        ))}
      </div>
    );
  }

  // The short lists (2 or 3 cards) fit the answer area and don't scroll; on
  // a very short screen they scroll inside it rather than move the page
  if (kind === "diagnosis") {
    const detail = selectedOption?.detail ?? "";
    return (
      <div className="w-full max-w-[420px] max-h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col gap-[10px]">
        {options.map((opt) => (
          <OptionCard
            key={opt}
            label={opt}
            isSelected={selectedOption?.answer === opt}
            onClick={() =>
              onSelect({ answer: opt, detail: opt === "Yes" ? detail : "" })
            }
          />
        ))}
        {/* Same size, corners and text as the details form's fields */}
        {selectedOption?.answer === "Yes" && (
          <input
            type="text"
            value={detail}
            onChange={(e) => onSelect({ answer: "Yes", detail: e.target.value })}
            maxLength={300}
            placeholder="What was mentioned or diagnosed?"
            aria-label="What was mentioned or diagnosed?"
            className="w-full h-[var(--card)] shrink-0 px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-[15px] md:text-[16px] font-medium text-[#68270B] placeholder:text-[#B77145] outline-none manrope"
          />
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-[420px] max-h-full overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col gap-[10px]">
      {options.map((opt) => (
        <OptionCard
          key={opt}
          label={opt}
          isSelected={selectedOption === opt}
          onClick={() => onSelect(opt)}
        />
      ))}
    </div>
  );
};

// One screening question: progress circle, question, the answers, then
// Back / Next. Picking an answer only selects it; Next moves on.
// Keyed by step so each question fades out fully before the next fades in.
// Sizes are in px, not Tailwind's rem scale: Webflow can set <html> to 14px,
// which would shrink rem values away from the design.
// Counter, question and options are centred as one stack with the same gap
// between each, scaling with the screen height (dvh) up to the design size so
// everything fits without scrolling on short screens. The question always
// reserves 3 lines, so the stack is the same height on every question.
// Back / Next are pinned below it, in the same spot as in
// DemographicsQuestionnaire.
const ScreeningQuestion = ({
  step,
  selectedOption,
  onSelect,
  onNext,
  onBack,
}) => {
  const question = QUESTIONNAIRE[step];
  const { lines } = question;
  const total = QUESTIONNAIRE.length;

  return (
    <main className="flex-1 min-h-0 flex flex-col w-full">
      {/* Never scrolls: on short screens the answer area shrinks to fit
          instead, and only a long option list scrolls inside it. The 16px
          above and below is room for the 16px slide between questions, so
          it isn't cut off at the edge */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col w-full px-[16px] py-[16px]">
        {/* Only the question part fades between steps; the buttons stay put */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, transform: "translateY(16px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            exit={{ opacity: 0, transform: "translateY(-16px)" }}
            transition={QUESTION_TRANSITION}
            className="my-auto min-h-0 max-h-full flex flex-col items-center w-full text-center gap-[clamp(20px,4.5dvh,40px)] [--card:clamp(56px,10dvh,70px)] md:[--card:clamp(56px,10dvh,80px)]"
          >
            <div
              className="size-[45px] md:size-[55px] shrink-0 flex items-center justify-center rounded-full bg-[#B77145] text-white text-[12px] md:text-[14px] font-medium tabular-nums"
              aria-label={`Question ${step + 1} of ${total}`}
            >
              {step + 1}/{total}
            </div>

            {/* Breaks exactly where the design does (lines from constants).
                min-h keeps 3 lines of height (3 x 1.2 line-height) */}
            <h1 className="min-h-[3.6em] flex items-center justify-center text-[24px] md:text-[30px] font-medium leading-[1.2] tracking-[-0.04em] text-white">
              <span>
                {lines.map((line, i) => (
                  <Fragment key={line}>
                    {i > 0 && <br />}
                    {line}
                  </Fragment>
                ))}
              </span>
            </h1>

            {/* The same height on every question (three and a half cards),
                answers from the top, so the counter and heading never move
                between questions. A card (--card, on the stack above) is
                70px / 80px from md up, and on short screens (e.g. a
                landscape tablet) shrinks with the screen height so three
                cards still fit whole; longer lists scroll with half a card
                showing. On a very short screen it shrinks to what's left,
                never making the page scroll */}
            <div className="w-full max-w-[420px] h-[calc(var(--card)*3.5+30px)] min-h-0 shrink flex flex-col items-center">
              <Answers
                question={question}
                selectedOption={selectedOption}
                onSelect={onSelect}
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Same position and size as the DemographicsQuestionnaire footer */}
      <footer className="shrink-0 w-full max-w-[452px] mx-auto px-[32px] pt-[16px] flex items-center justify-between">
        {/* Hidden, not removed, when there's nowhere to go back to, so
            Next stays on the right */}
        <button
          type="button"
          onClick={onBack}
          disabled={!onBack}
          className={`${onBack ? "" : "invisible"} h-[60px] flex items-center gap-[8px] text-white text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] cursor-pointer transition-opacity duration-200 hover:opacity-80`}
        >
          <ArrowLeft />
          Back
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={selectedOption === null}
          className="h-[60px] w-[140px] flex items-center justify-center rounded-full bg-[#FAF4E8] text-[#68270B] text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] transition-[background-color,color,opacity,transform] duration-200 enabled:cursor-pointer enabled:hover:bg-[#68270B] enabled:hover:text-white enabled:active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </footer>
    </main>
  );
};

export default ScreeningQuestion;
