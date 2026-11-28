import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import SelectDropdown from "./SelectDropdown";
import { ArrowLeft } from "./StepFooter";
import {
  COUNTRY_NAMES,
  DEMOGRAPHIC_STEPS,
  GENDER_OPTIONS,
  getStateNames,
  isValidEmail,
  isValidPhone,
} from "./demographics";

const QUESTION_TRANSITION = { duration: 0.35, ease: [0.22, 1, 0.36, 1] };

// Forward steps rise in from below, Back steps drop in from above
const stepVariants = {
  enter: (dir) => ({ opacity: 0, transform: `translateY(${dir * 16}px)` }),
  center: { opacity: 1, transform: "translateY(0px)" },
  exit: (dir) => ({ opacity: 0, transform: `translateY(${dir * -16}px)` }),
};

// Wording for each screen, in DEMOGRAPHIC_STEPS order. The questions are
// the same ones the old single-page form asked.
const STEP_COPY = {
  name: { title: "What's your name?" },
  gender: { title: "How do you identify?" },
  age: { title: "How old are you?" },
  location: { title: "Where are you based?" },
  phone: { title: "What's your phone number?" },
  email: {
    title: "What's your email address?",
    hint: "We'll email you a one-time code to verify it.",
  },
};

const STEPS = DEMOGRAPHIC_STEPS.map((id) => ({ id, ...STEP_COPY[id] }));

const isValidAge = (age) => {
  const n = Number(age);
  return Number.isInteger(n) && n >= 1 && n <= 120;
};

// Whether the answer on `stepId` is good enough to continue
const isStepValid = (stepId, d) => {
  switch (stepId) {
    case "name":
      return d.name.trim().length > 0;
    case "gender":
      return GENDER_OPTIONS.includes(d.gender);
    case "age":
      return isValidAge(d.age);
    case "location":
      return !!d.country && d.state.trim().length > 0;
    case "phone":
      return isValidPhone(d.phone.trim());
    case "email":
      return isValidEmail(d.email);
    default:
      return false;
  }
};

// Message under a field the user has typed something wrong into
const fieldError = (stepId, d) => {
  if (stepId === "age" && d.age !== "" && !isValidAge(d.age))
    return "Enter an age between 1 and 120";
  if (stepId === "phone" && d.phone.trim() && !isValidPhone(d.phone.trim()))
    return "Enter a valid phone number";
  if (stepId === "email" && d.email.trim().length > 3 && !isValidEmail(d.email))
    return "Enter a valid email address";
  return "";
};

// Demographic questions, one per screen, with Back / Continue and a step
// counter. The parent keeps `details` and `step` (so they survive a
// refresh) and is told when the last step is submitted, at which point it
// sends the verification code to the email address.
// Layout and sizes mirror ScreeningQuestion so the two read as one flow.
const DemographicsQuestionnaire = ({
  details,
  step,
  onDetailsChange,
  onStepChange,
  onComplete,
  isSending = false,
  error = "",
}) => {
  // 1 when moving forward, -1 when going back; sets the slide direction
  const [direction, setDirection] = useState(1);

  const total = STEPS.length;
  const stepIdx = Math.min(Math.max(step, 0), total - 1);
  const current = STEPS[stepIdx];
  const isLast = stepIdx === total - 1;
  const canContinue = isStepValid(current.id, details) && !isSending;
  const errorText = fieldError(current.id, details);

  const stateOptions = useMemo(
    () => getStateNames(details.country),
    [details.country],
  );

  const setField = (field, value) =>
    onDetailsChange({ ...details, [field]: value });

  // A new country invalidates the chosen state
  const changeCountry = (country) => {
    if (country === details.country) return;
    onDetailsChange({ ...details, country, state: "" });
  };

  const goBack = () => {
    if (stepIdx === 0 || isSending) return;
    setDirection(-1);
    onStepChange(stepIdx - 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue) return;
    if (isLast) {
      onComplete({
        ...details,
        name: details.name.trim(),
        state: details.state.trim(),
        phone: details.phone.trim(),
        email: details.email.trim().toLowerCase(),
      });
      return;
    }
    setDirection(1);
    onStepChange(stepIdx + 1);
  };

  const renderField = () => {
    switch (current.id) {
      case "name":
        return (
          <input
            type="text"
            value={details.name}
            onChange={(e) => setField("name", e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            autoComplete="name"
            maxLength={100}
            autoFocus
            className="w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope"
          />
        );

      case "gender":
        return (
          <div role="radiogroup" aria-label="Gender" className="w-full flex flex-col gap-[10px]">
            {GENDER_OPTIONS.map((opt) => {
              const isSelected = details.gender === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setField("gender", opt)}
                  className={`w-full h-[60px] md:h-[70px] px-[20px] md:px-[30px] flex items-center justify-between gap-[12px] rounded-[24px] text-left text-[15px] md:text-[16px] font-semibold cursor-pointer transition-[background-color,color,transform] duration-200 active:scale-[0.99] ${
                    isSelected
                      ? "bg-[#FAF4E8] text-[#68270B]"
                      : "bg-[#68270B]/5 text-white/60 hover:bg-[#68270B]/10 hover:text-white"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  <span
                    className={`size-[36px] md:size-[40px] shrink-0 flex items-center justify-center rounded-full transition-colors duration-200 ${
                      isSelected ? "bg-[#B77145] text-white" : "bg-transparent text-white/40"
                    }`}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M3.5 8.5l3 3 6-7"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </button>
              );
            })}
          </div>
        );

      case "age":
        return (
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            value={details.age}
            onChange={(e) => setField("age", e.target.value)}
            placeholder="Age"
            aria-label="Age"
            aria-invalid={!!errorText}
            autoFocus
            className={`w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope no-spinner ${
              errorText ? "ring-1 ring-red-400" : ""
            }`}
          />
        );

      // Country and state on one screen, each picked separately; the state
      // list follows the chosen country
      case "location":
        return (
          <div className="w-full flex flex-col gap-[10px]">
            <SelectDropdown
              value={details.country}
              onChange={changeCountry}
              options={COUNTRY_NAMES}
              placeholder="Country"
              triggerClassName="w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope"
              matchTriggerWidth
              searchable
              shortList
            />
            {stateOptions.length > 0 ? (
              <SelectDropdown
                value={details.state}
                onChange={(state) => setField("state", state)}
                options={stateOptions}
                placeholder="State"
                triggerClassName="w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope"
                matchTriggerWidth
                searchable
                shortList
              />
            ) : (
              // Countries without a state list get a free-text field
              <input
                type="text"
                value={details.state}
                onChange={(e) => setField("state", e.target.value)}
                placeholder="State / Province"
                aria-label="State or province"
                autoComplete="address-level1"
                maxLength={100}
                className="w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope"
              />
            )}
          </div>
        );

      case "phone":
        return (
          <input
            type="tel"
            inputMode="tel"
            value={details.phone}
            onChange={(e) => setField("phone", e.target.value)}
            placeholder="Phone number"
            aria-label="Phone number"
            aria-invalid={!!errorText}
            autoComplete="tel"
            maxLength={30}
            autoFocus
            className={`w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope ${
              errorText ? "ring-1 ring-red-400" : ""
            }`}
          />
        );

      case "email":
        return (
          <input
            type="email"
            inputMode="email"
            value={details.email}
            onChange={(e) => setField("email", e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address"
            aria-invalid={!!errorText}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            autoFocus
            disabled={isSending}
            className={`w-full h-[60px] px-[20px] rounded-[24px] bg-white text-[14px] leading-5 font-semibold text-[#68270B] placeholder:text-[#B77145] outline-none manrope disabled:opacity-70 ${
              errorText ? "ring-1 ring-red-400" : ""
            }`}
          />
        );

      default:
        return null;
    }
  };

  const message = errorText || (isLast ? error : "");

  return (
    // Question area fills the screen and scrolls on its own (bar hidden);
    // Back / Continue are pinned below it, in the same spot on every step
    <main className="flex-1 min-h-0 flex flex-col w-full">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex-1 min-h-0 flex flex-col w-full"
      >
        {/* Step counter sits outside the animated, scrolling question so it
            stays in the same spot no matter how tall each question is */}
        <div className="shrink-0 w-full flex justify-center px-[16px] pt-[12px]">
          <div
            className="size-[45px] md:size-[55px] shrink-0 flex items-center justify-center rounded-full bg-[#B77145] text-white text-[12px] md:text-[14px] font-medium tabular-nums"
            aria-label={`Question ${stepIdx + 1} of ${total}`}
          >
            {stepIdx + 1}/{total}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
        <div className="w-full pt-[clamp(20px,4.5dvh,40px)] pb-[12px]">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={current.id}
            custom={direction}
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={QUESTION_TRANSITION}
            className="flex flex-col items-center w-full text-center gap-[clamp(20px,4.5dvh,40px)]"
          >
            <div className="flex flex-col items-center gap-[10px]">
              <p className="text-[13px] md:text-[14px] font-medium text-white/70 tracking-[0.02em]">
                Tell us who you are
              </p>
              <h1 className="text-[20px] md:text-[30px] font-medium leading-[1.2] tracking-[-0.04em] text-white text-balance">
                {current.title}
              </h1>
              {current.hint && (
                <p className="text-[13px] md:text-[15px] text-white/80 leading-normal max-w-[340px] text-balance">
                  {current.hint}
                </p>
              )}
            </div>

            <div className="w-full max-w-[420px] flex flex-col text-left">
              {renderField()}
              <p
                role={message ? "alert" : undefined}
                className="min-h-[18px] mt-[8px] px-[20px] text-[12px] font-medium text-white manrope"
              >
                {message}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
        </div>
        </div>

        {/* Pinned below the questions so it stays put on every step. Back is
            hidden (not removed) on the first step so Continue never moves */}
        <footer className="shrink-0 w-full max-w-[452px] mx-auto px-[16px] pt-[16px] flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
            disabled={isSending || stepIdx === 0}
            aria-hidden={stepIdx === 0}
            tabIndex={stepIdx === 0 ? -1 : undefined}
            className={`h-[60px] flex items-center gap-[8px] text-white text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] cursor-pointer transition-opacity duration-200 hover:opacity-80 disabled:cursor-not-allowed ${
              stepIdx === 0 ? "invisible" : ""
            }`}
          >
            <ArrowLeft />
            Back
          </button>

          <button
            type="submit"
            disabled={!canContinue}
            className="h-[60px] min-w-[140px] px-[24px] flex items-center justify-center rounded-full bg-[#FAF4E8] text-[#68270B] text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] transition-[background-color,color,opacity,transform] duration-200 enabled:cursor-pointer enabled:hover:bg-[#68270B] enabled:hover:text-white enabled:active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLast ? (isSending ? "Sending code" : "Send code") : "Continue"}
          </button>
        </footer>
      </form>
    </main>
  );
};

export default DemographicsQuestionnaire;
