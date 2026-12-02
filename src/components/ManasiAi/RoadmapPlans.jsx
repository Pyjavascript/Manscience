import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "../../supabase";
import { linkGuestRoadmaps } from "./linkGuestRoadmaps";
import {
  BUY_URL,
  DEFAULT_PLAN_ID,
  FREE_ROADMAP_REDIRECT_SECONDS,
  HOME_URL,
  PLANS,
  PLANS_IMAGE_URL,
  PLANS_LOGO_URL,
} from "./plans";

// Same account work as the Subscription page: adds the finished roadmap to
// the signed-in user's account and returns their current plan. Neither
// waits for the other. Guests have nothing to load.
const loadActivePlan = async () => {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  linkGuestRoadmaps(user).catch((err) =>
    console.error("Failed to add roadmaps to account:", err),
  );

  const { data } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  return data?.plan ?? null;
};

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
  transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] },
};

const PlanOption = ({ plan, isSelected, isActive, onSelect }) => (
  <label
    className={`relative flex items-center gap-[14px] lg:gap-[18px] min-h-[60px] lg:min-h-[88px] px-[14px] md:px-[18px] lg:px-[20px] py-[10px] lg:py-[14px] rounded-[24px] lg:rounded-[30px] border cursor-pointer transition-colors duration-200 ${
      isSelected
        ? "bg-white border-white"
        : "bg-[#FAF4E8] border-[#E8D3C1] hover:bg-[#FDF9F2]"
    }`}
  >
    <input
      type="radio"
      name="roadmap-plan"
      value={plan.id}
      checked={isSelected}
      onChange={onSelect}
      className="peer sr-only"
    />
    {/* The dot is the filled circle showing through a white inset ring, so
        it is always exactly centred, even when the card is zoomed down */}
    <span
      aria-hidden="true"
      className={`shrink-0 size-[24px] rounded-full border-2 transition-[background-color,border-color,box-shadow] duration-200 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#68270B] ${
        isSelected
          ? "border-[#B77145] bg-[#B77145] shadow-[inset_0_0_0_4px_#fff]"
          : "border-[#DCC4B1] bg-transparent"
      }`}
    />

    <span className="min-w-0 flex-1 flex flex-col gap-[4px] lg:gap-[6px] text-left">
      <span className="text-[14px] md:text-[16px] lg:text-[17px] font-semibold leading-[1.2] tracking-[-0.02em] text-[#68270B]">
        {plan.title}
        {isActive && (
          <span className="ml-[6px] align-middle inline-block px-[8px] py-[2px] rounded-full bg-[#B77145] text-white text-[10px] font-semibold tracking-normal">
            Current
          </span>
        )}
      </span>
      <span className="text-[11px] md:text-[13px] lg:text-[14px] font-normal leading-[1.25] text-[#9E7B66]">
        {plan.subtitle}
      </span>
    </span>

    <span className="shrink-0 self-start flex flex-col items-end gap-[2px] lg:gap-[4px] pt-[2px]">
      <span className="text-[15px] md:text-[18px] lg:text-[21px] font-bold leading-[1.2] tracking-[-0.01em] text-[#68270B]">
        {plan.price}
      </span>
      {/* The plan length only shows on desktop, like the design */}
      <span className="hidden lg:block text-[12px] font-normal leading-[1.2] text-[#9E7B66]">
        {plan.period}
      </span>
    </span>
  </label>
);

const OneStepCard = ({ className }) => (
  <div
    className={`relative overflow-hidden rounded-[22px] md:rounded-[28px] lg:rounded-[32px] bg-[#C99572] ${className}`}
  >
    <img
      src={PLANS_IMAGE_URL}
      alt="A mother playing with her child"
      draggable={false}
      className="absolute inset-0 size-full object-cover object-[65%_30%] lg:object-[60%_center]"
    />
    <div className="absolute inset-0 bg-linear-to-t from-[#B77145]/70 via-[#B77145]/10 to-transparent" />
    <img
      src={PLANS_LOGO_URL}
      alt=""
      draggable={false}
      className="absolute top-[14px] right-[14px] lg:top-[22px] lg:right-[22px] w-[28px] md:w-[34px] lg:w-[42px] h-auto"
    />
    <p className="absolute left-[20px] bottom-[18px] md:left-[26px] md:bottom-[24px] lg:left-[28px] lg:bottom-[30px] text-[20px] md:text-[26px] lg:text-[34px] font-medium leading-[1.25] tracking-[-0.04em] text-white text-left">
      You&apos;re One
      <br />
      Step Away!
    </p>
  </div>
);

// Shown after "Receive my free roadmap", then goes to the homepage
const FreeRoadmapSent = () => {
  const [secondsLeft, setSecondsLeft] = useState(FREE_ROADMAP_REDIRECT_SECONDS);

  useEffect(() => {
    if (secondsLeft <= 0) {
      window.location.assign(HOME_URL);
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  return (
    <motion.main
      key="sent"
      {...fadeUp}
      className="flex-1 min-h-0 flex flex-col items-center w-full px-[16px] md:px-[24px] text-center text-white"
    >
      <div className="my-auto flex flex-col items-center">
        <img
          src={PLANS_LOGO_URL}
          alt=""
          draggable={false}
          className="w-[60px] md:w-[72px] lg:w-[88px] short-landscape:w-[44px] h-auto"
        />
        <h1 className="mt-[56px] md:mt-[72px] lg:mt-[90px] short-landscape:mt-[24px] text-[clamp(20px,7vw,30px)] md:text-[40px] lg:text-[48px] short-landscape:text-[24px] font-normal leading-[1.25] tracking-[-0.04em] whitespace-nowrap">
          {/* Fixed line breaks, like the design: after "sent" on phones,
              after "on" from tablet up. The text never wraps anywhere else */}
          Your roadmap will be sent <br className="md:hidden" />
          on
          <br className="hidden md:block" /> email within 24hrs.
        </h1>
        <p
          aria-live="polite"
          className="hidden md:block mt-[72px] lg:mt-[100px] short-landscape:mt-[24px] text-[13px] lg:text-[15px] font-normal"
        >
          Redirecting to homepage within {secondsLeft}{" "}
          {secondsLeft === 1 ? "second" : "seconds"}.
        </p>
      </div>
      {/* On phones the countdown sits at the bottom of the screen */}
      <p className="md:hidden shrink-0 text-[12px] font-normal">
        Redirecting to homepage within {secondsLeft}{" "}
        {secondsLeft === 1 ? "second" : "seconds"}.
      </p>
    </motion.main>
  );
};

// Last roadmap screen: pick a plan ("Get this plan" goes to checkout, coming
// soon for now) or take the free roadmap, which shows a confirmation and
// then goes to the homepage. Side by side from 1024px, stacked below that.
// Short laptop screens zoom it down so it fits without scrolling; anything
// still too short scrolls.
const RoadmapPlans = () => {
  const [selectedId, setSelectedId] = useState(DEFAULT_PLAN_ID);
  const [activePlanId, setActivePlanId] = useState(null);
  const [isSent, setIsSent] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    loadActivePlan()
      .then((planId) => {
        if (isCurrent) setActivePlanId(planId);
      })
      .catch((err) => console.error("Failed to load the current plan:", err));
    return () => {
      isCurrent = false;
    };
  }, []);

  const isActivePlan = activePlanId === selectedId;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {isSent ? (
        <FreeRoadmapSent key="sent" />
      ) : (
        <motion.main
          key="plans"
          {...fadeUp}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px] md:px-[32px] md:pt-[56px] lg:pt-0"
        >
          <div className="my-auto py-[16px] md:py-[8px] lg:py-[16px] shrink-0 w-full flex flex-col items-center lg:[@media(min-height:701px)_and_(max-height:800px)]:[zoom:0.88] lg:[@media(max-height:700px)]:[zoom:0.78]">
          
            <div className="w-full max-w-[360px] md:max-w-[460px] lg:max-w-[880px] p-[12px] md:p-[14px] lg:p-[20px] rounded-[36px] md:rounded-[44px] lg:rounded-[52px] bg-white/20 flex flex-col lg:flex-row gap-[12px] lg:gap-[28px]">
              <OneStepCard className="w-full h-[148px] md:h-[clamp(110px,calc(100dvh_-_520px),220px)] short-landscape:h-[120px] lg:h-auto lg:w-[42%] lg:shrink-0 lg:min-h-[440px]" />

              <div className="flex-1 min-w-0 flex flex-col gap-[10px] lg:gap-[8px]">
                <div
                  role="radiogroup"
                  aria-label="Choose a plan"
                  className="flex flex-col gap-[10px] lg:gap-[8px]"
                >
                  {PLANS.map((plan) => (
                    <PlanOption
                      key={plan.id}
                      plan={plan}
                      isSelected={plan.id === selectedId}
                      isActive={plan.id === activePlanId}
                      onSelect={() => setSelectedId(plan.id)}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setIsSent(true)}
                  className="mt-[2px] lg:mt-[4px] h-[52px] lg:h-[70px] rounded-full bg-[#B77145] text-white text-[14px] md:text-[15px] lg:text-[17px] font-semibold tracking-[-0.01em] cursor-pointer transition-[background-color,transform] duration-200 hover:bg-[#A9633A] active:scale-[0.98]"
                >
                  Receive my free roadmap
                </button>

                <button
                  type="button"
                  onClick={() => window.location.assign(BUY_URL)}
                  disabled={isActivePlan}
                  className="h-[52px] lg:h-[70px] rounded-full bg-[#68270B] text-white text-[14px] md:text-[15px] lg:text-[17px] font-semibold tracking-[-0.01em] cursor-pointer disabled:cursor-default disabled:opacity-70 transition-[background-color,transform] duration-200 hover:bg-[#561F08] active:scale-[0.98] disabled:active:scale-100"
                >
                  {isActivePlan ? "Current plan" : "Get this plan"}
                </button>
              </div>
            </div>
          </div>
        </motion.main>
      )}
    </AnimatePresence>
  );
};

export default RoadmapPlans;
