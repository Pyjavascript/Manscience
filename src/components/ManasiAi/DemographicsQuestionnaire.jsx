import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import SelectDropdown from "./SelectDropdown";
import StepHeading from "./StepHeading";
import StepNav from "./StepNav";
import { FEMALE_IMAGE_URL, MALE_IMAGE_URL } from "./constants";
import {
  COUNTRY_NAMES,
  DEMOGRAPHIC_STEPS,
  GENDER_OPTIONS,
  getCityNames,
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

// Wording for each screen, by DEMOGRAPHIC_STEPS id, with the design's line
// breaks
const STEP_COPY = {
  name: {
    eyebrow: "Tell us who you are",
    title: ["What name should", "we know you by?"],
    hint: ["Let's get to know you better."],
  },
  gender: {
    title: ["How do you identify?"],
    hint: ["Tell us who you are"],
  },
  location: {
    eyebrow: "Tell us who you are",
    title: ["How old are you & which", "city or country do you", "currently live?"],
  },
  contact: {
    eyebrow: "Tell us who you are",
    title: ["Where can we reach", "you to verify your", "account?"],
    hint: ["We'll email you a code to verify."],
  },
};

// Signed-in users have no code to verify: the email is their account's
const SIGNED_IN_CONTACT_COPY = {
  eyebrow: "Tell us who you are",
  title: ["Where can we", "reach you?"],
  hint: ["Your roadmap will be saved to your account."],
};

const GENDER_CARDS = [
  { value: "Male", image: MALE_IMAGE_URL },
  { value: "Female", image: FEMALE_IMAGE_URL },
];

const isValidAge = (age) => {
  const n = Number(age);
  return Number.isInteger(n) && n >= 1 && n <= 120;
};

// Whether the answers on `stepId` are good enough to continue
const isStepValid = (stepId, d) => {
  switch (stepId) {
    case "name":
      return d.firstName.trim().length > 0 && d.lastName.trim().length > 0;
    case "gender":
      // Includes "Prefer not to say", which has no card here but can be
      // prefilled from a saved profile
      return GENDER_OPTIONS.includes(d.gender);
    case "location":
      return (
        isValidAge(d.age) &&
        !!d.country &&
        d.state.trim().length > 0 &&
        d.city.trim().length > 0
      );
    case "contact":
      return isValidPhone(d.phone.trim()) && isValidEmail(d.email);
    default:
      return false;
  }
};

// Messages for the fields on `stepId` the user has typed something wrong into
const getFieldErrors = (stepId, d) => {
  const errors = {};
  if (stepId === "location" && d.age !== "" && !isValidAge(d.age))
    errors.age = "Enter an age between 1 and 120";
  if (stepId === "contact") {
    if (d.phone.trim() && !isValidPhone(d.phone.trim()))
      errors.phone = "Enter a valid phone number";
    if (d.email.trim().length > 3 && !isValidEmail(d.email))
      errors.email = "Enter a valid email address";
  }
  return errors;
};

// Same size, corners and text size as the screening question options
const TextField = ({ label, hasError = false, className = "", ...props }) => (
  <input
    placeholder={label}
    aria-label={label}
    aria-invalid={hasError}
    className={`w-full h-[70px] md:h-[80px] px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-[15px] md:text-[16px] font-medium text-[#68270B] placeholder:text-[#B77145] outline-none manrope ${
      hasError ? "ring-1 ring-red-400" : ""
    } ${className}`}
    {...props}
  />
);

const GenderCard = ({ value, image, isSelected, onSelect }) => (
  <button
    type="button"
    role="radio"
    aria-checked={isSelected}
    aria-label={value}
    onClick={onSelect}
    className="relative flex-1 min-w-0 rounded-[24px] md:rounded-[36px] cursor-pointer transition-transform duration-200 active:scale-[0.99]"
  >
    <img
      src={image}
      width={275}
      height={342}
      alt=""
      draggable={false}
      className="w-full h-auto"
    />
    <span
      className={`absolute inset-x-[6px] md:inset-x-[10px] bottom-[6px] md:bottom-[10px] h-[44px] md:h-[55px] px-[14px] md:px-[20px] flex items-center justify-between gap-[8px] rounded-[18px] md:rounded-[26px] text-[14px] md:text-[16px] font-medium transition-colors duration-200 ${
        isSelected ? "bg-[#68270B] text-white" : "bg-white text-[#68270B]"
      }`}
    >
      {value}
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M6 4l4 4-4 4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  </button>
);

// The user's details over a few screens, with Back / Next. The parent keeps
// `details` and `step` (so they survive a refresh). Back on the first screen
// calls onExit. Next on the last one calls onComplete, where the parent
// emails the verification code (or, for a signed-in user, saves the
// roadmap). With readOnly (the roadmap is already saved) the answers can be
// looked through but not changed. With emailLocked (signed in) the email is
// the account's and can't be edited. While busy, Next shows "Saving…".
// Sizes mirror ScreeningQuestion so the two read as one flow.
const DemographicsQuestionnaire = ({
  details,
  step,
  onDetailsChange,
  onStepChange,
  onExit,
  onComplete,
  readOnly = false,
  emailLocked = false,
  busy = false,
  error = "",
}) => {
  // 1 when moving forward, -1 when going back; sets the slide direction
  const [direction, setDirection] = useState(1);
  // The <main> element, which the dropdown lists are drawn on top of
  const [overlay, setOverlay] = useState(null);

  const lastIdx = DEMOGRAPHIC_STEPS.length - 1;
  const stepIdx = Math.min(Math.max(step, 0), lastIdx);
  const stepId = DEMOGRAPHIC_STEPS[stepIdx];
  const isLast = stepIdx === lastIdx;
  const canContinue = readOnly || isStepValid(stepId, details);
  const fieldErrors = readOnly ? {} : getFieldErrors(stepId, details);
  const errorText = Object.values(fieldErrors)[0] || (isLast ? error : "");
  const message = readOnly
    ? "Your details are saved and can't be changed here."
    : errorText;

  const stateOptions = useMemo(
    () => getStateNames(details.country),
    [details.country],
  );
  // Cities are only looked up for a state picked from the list (a typed
  // state has none). The list downloads in the background, so the city
  // field waits for it; if the download fails, the city is typed instead
  const needsCities = stateOptions.includes(details.state);
  const cityKey = `${details.country}|${details.state}`;
  const [cityResult, setCityResult] = useState({ key: null, names: [] });
  const citiesLoading = needsCities && cityResult.key !== cityKey;
  const cityOptions =
    needsCities && !citiesLoading ? cityResult.names : [];

  useEffect(() => {
    if (!needsCities) return;
    let active = true;
    getCityNames(details.country, details.state).then(
      (names) => active && setCityResult({ key: cityKey, names }),
      () => active && setCityResult({ key: cityKey, names: [] }),
    );
    return () => {
      active = false;
    };
  }, [needsCities, cityKey, details.country, details.state]);

  const setField = (field, value) =>
    onDetailsChange({ ...details, [field]: value });

  // A new country invalidates the chosen state and city
  const changeCountry = (country) => {
    if (country === details.country) return;
    onDetailsChange({ ...details, country, state: "", city: "" });
  };

  // A new state invalidates the chosen city
  const changeState = (state) => {
    if (state === details.state) return;
    onDetailsChange({ ...details, state, city: "" });
  };

  const goBack = () => {
    if (stepIdx === 0) {
      onExit();
      return;
    }
    setDirection(-1);
    onStepChange(stepIdx - 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canContinue || busy) return;
    if (isLast) {
      onComplete({
        ...details,
        firstName: details.firstName.trim(),
        lastName: details.lastName.trim(),
        state: details.state.trim(),
        city: details.city.trim(),
        phone: details.phone.trim(),
        email: details.email.trim().toLowerCase(),
      });
      return;
    }
    setDirection(1);
    onStepChange(stepIdx + 1);
  };

  const renderFields = () => {
    switch (stepId) {
      case "name":
        return (
          <>
            <TextField
              label="Your First Name"
              type="text"
              value={details.firstName}
              onChange={(e) => setField("firstName", e.target.value)}
              autoComplete="given-name"
              maxLength={50}
              autoFocus
            />
            <TextField
              label="Your Last Name"
              type="text"
              value={details.lastName}
              onChange={(e) => setField("lastName", e.target.value)}
              autoComplete="family-name"
              maxLength={50}
            />
          </>
        );

      case "gender":
        return (
          <div
            role="radiogroup"
            aria-label="Gender"
            className="w-full flex gap-[10px] md:gap-[20px]"
          >
            {GENDER_CARDS.map(({ value, image }) => (
              <GenderCard
                key={value}
                value={value}
                image={image}
                isSelected={details.gender === value}
                onSelect={() => setField("gender", value)}
              />
            ))}
          </div>
        );

      // Country, state and city are picked separately; the state list
      // follows the chosen country and the city list the chosen state
      case "location":
        return (
          <>
            <TextField
              label="Your Age"
              hasError={!!fieldErrors.age}
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={details.age}
              onChange={(e) => setField("age", e.target.value)}
              className="no-spinner"
              autoFocus
            />
            <SelectDropdown
              value={details.country}
              onChange={changeCountry}
              options={COUNTRY_NAMES}
              placeholder="Country"
              triggerClassName="w-full h-[70px] md:h-[80px] px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-[15px] md:text-[16px] font-medium text-[#68270B] outline-none manrope"
              matchTriggerWidth
              searchable
              shortList
              overlay={overlay}
            />
            {/* State and city share one row, half width each */}
            <div className="w-full grid grid-cols-2 gap-[10px]">
              <div className="min-w-0">
                {stateOptions.length > 0 ? (
                  <SelectDropdown
                    value={details.state}
                    onChange={changeState}
                    options={stateOptions}
                    placeholder="State"
                    triggerClassName="w-full h-[70px] md:h-[80px] px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-[15px] md:text-[16px] font-medium text-[#68270B] outline-none manrope"
                    matchTriggerWidth
                    searchable
                    shortList
                    overlay={overlay}
                  />
                ) : (
                  // Countries without a state list get a free-text field
                  <TextField
                    label="State / Province"
                    type="text"
                    value={details.state}
                    onChange={(e) => changeState(e.target.value)}
                    autoComplete="address-level1"
                    maxLength={100}
                  />
                )}
              </div>
              <div className="min-w-0">
                {citiesLoading ? (
                  <TextField
                    label="Loading cities…"
                    type="text"
                    value={details.city}
                    disabled
                    readOnly
                  />
                ) : cityOptions.length > 0 ? (
                  <SelectDropdown
                    value={details.city}
                    onChange={(city) => setField("city", city)}
                    options={cityOptions}
                    placeholder="City"
                    triggerClassName="w-full h-[70px] md:h-[80px] px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-[15px] md:text-[16px] font-medium text-[#68270B] outline-none manrope"
                    matchTriggerWidth
                    searchable
                    shortList
                    overlay={overlay}
                  />
                ) : (
                  // States without a city list (or a typed state) get a
                  // free-text field
                  <TextField
                    label="City"
                    type="text"
                    value={details.city}
                    onChange={(e) => setField("city", e.target.value)}
                    autoComplete="address-level2"
                    maxLength={100}
                  />
                )}
              </div>
            </div>
          </>
        );

      // The email gets the focus when the phone is already filled in, e.g.
      // after "Change email" on the code screen
      case "contact":
        return (
          <>
            <TextField
              label="Phone"
              hasError={!!fieldErrors.phone}
              type="tel"
              inputMode="tel"
              value={details.phone}
              onChange={(e) => setField("phone", e.target.value)}
              autoComplete="tel"
              maxLength={30}
              autoFocus={!details.phone}
            />
            <TextField
              label="Email"
              hasError={!!fieldErrors.email || !!error}
              type="email"
              inputMode="email"
              value={details.email}
              onChange={(e) => setField("email", e.target.value)}
              readOnly={emailLocked}
              aria-readonly={emailLocked}
              title={emailLocked ? "Your account email" : undefined}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              autoFocus={!!details.phone && !emailLocked}
              className={emailLocked ? "opacity-70 cursor-default" : ""}
            />
          </>
        );

      default:
        return null;
    }
  };

  return (
    // Question area fills the screen and scrolls on its own (bar hidden);
    // Back / Next are pinned below it, in the same spot on every step.
    // On laptops and tablets, open dropdown lists cover them instead of
    // scrolling
    <main
      ref={setOverlay}
      className="relative flex-1 min-h-0 flex flex-col w-full"
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex-1 min-h-0 flex flex-col w-full"
      >
        {/* Every step starts at the same height, a little above centre, and
            taller ones only grow downwards. The top gap depends on the
            screen height alone (never the question) and shrinks on short
            screens so the tallest step still fits. EmailOtpVerification and
            PlanPreview use the same gaps */}
        <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <motion.div
              key={stepId}
              custom={direction}
              variants={stepVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={QUESTION_TRANSITION}
              className="flex flex-col items-center w-full gap-[clamp(20px,4dvh,30px)] pt-[max(12px,calc(40dvh-200px))] md:pt-[max(12px,calc(40dvh-222px))] pb-[8px]"
            >
              <StepHeading
                {...(stepId === "contact" && emailLocked
                  ? SIGNED_IN_CONTACT_COPY
                  : STEP_COPY[stepId])}
              />

              {/* The gender cards are wider than the fields, and shrink on
                  short screens so they fit above the buttons. The message
                  hangs below without taking up space */}
              <div
                className={`relative w-full ${
                  stepId === "gender"
                    ? "max-w-[clamp(260px,calc((100dvh-340px)*1.6),570px)]"
                    : "max-w-[420px]"
                }`}
              >
                <div inert={readOnly} className="w-full flex flex-col gap-[10px]">
                  {renderFields()}
                </div>
                <p
                  role={errorText ? "alert" : undefined}
                  className="absolute top-full inset-x-0 mt-[8px] px-[20px] text-[12px] font-medium text-white text-center manrope"
                >
                  {message}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <StepNav
          onBack={goBack}
          backDisabled={busy}
          nextDisabled={!canContinue || busy}
          nextLabel={busy ? "Saving…" : "Next"}
        />
      </form>
    </main>
  );
};

export default DemographicsQuestionnaire;
