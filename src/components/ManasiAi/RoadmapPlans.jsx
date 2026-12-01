import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import tick from "../../assets/tick.svg";
import { supabase } from "../../supabase";
import { linkGuestRoadmaps } from "./linkGuestRoadmaps";
import { BUY_URL, PLANS } from "./plans";

// How far a card has to be dragged before it changes plan
const SWIPE_THRESHOLD = 60;

// Card slides in from the side it was asked for
const cardSlide = {
  enter: (dir) => ({ opacity: 0, x: dir * 80 }),
  center: { opacity: 1, x: 0 },
  exit: (dir) => ({ opacity: 0, x: dir * -80 }),
};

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

// What the plan includes. Opens on click, and on hover on desktop: above the
// button on small screens, right beside it on desktop.
const KnowMore = ({ plan }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handlePressOutside = (event) => {
      // composedPath, because on Webflow the app is in a shadow root, where
      // event.target is always the root and never the button
      if (!event.composedPath().includes(wrapperRef.current)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", handlePressOutside);
    return () => document.removeEventListener("pointerdown", handlePressOutside);
  }, []);

  return (
    <div ref={wrapperRef} className="group relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="py-[4px] text-[14px] md:text-[16px] font-bold leading-[1.2] tracking-[-0.02em] text-white underline-offset-4 hover:underline cursor-pointer"
      >
        Know more
      </button>

      {/* The gap to the button is padding, so moving the mouse across it
          doesn't close the pop-up */}
      <div
        className={`${isOpen ? "block" : "hidden lg:group-hover:block"} absolute z-30 bottom-full left-1/2 -translate-x-1/2 pb-[8px] lg:bottom-0 lg:left-full lg:translate-x-0 lg:pb-0 lg:pl-[16px]`}
      >
        <div className="w-[288px] max-w-[calc(100vw-32px)] lg:w-[320px] p-[20px] short-landscape:p-[14px] rounded-[20px] bg-[#FAF4E8] text-[#B77145] text-left shadow-xl">
          <h3 className="mb-[12px] short-landscape:mb-[8px] text-[14px] lg:text-[16px] font-semibold leading-[1.3]">
            What&apos;s included
          </h3>
          <ul className="flex flex-col gap-[5px] text-[12px] lg:text-[16px] short-landscape:text-[12px] font-normal">
            {plan.includes.map((item) => (
              <li key={item} className="flex items-center gap-[4px]">
                <img src={tick} alt="" className="size-[10px] lg:size-[16px]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

// Last roadmap screen: the Subscription page's plans as a carousel, one card
// at a time (swipe, drag or use the dots) instead of the plan tabs. The card
// is an exact copy of the one in PlanPicker.jsx, so change it in both places.
// Everything is shown at 90% size (zoom, so it takes up less space too), and
// smaller on short laptop screens so it fits without scrolling. Screens that
// are still too short scroll.
const RoadmapPlans = () => {
  const [{ index, direction }, setSlide] = useState({ index: 0, direction: 1 });
  const [activePlanId, setActivePlanId] = useState(null);
  const wasDragged = useRef(false);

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

  const plan = PLANS[index];
  const isActivePlan = activePlanId === plan.id;

  const showPlan = (next) => {
    if (next < 0 || next >= PLANS.length || next === index) return;
    setSlide({ index: next, direction: next > index ? 1 : -1 });
  };

  const handleDragEnd = (_event, { offset }) => {
    if (offset.x < -SWIPE_THRESHOLD) showPlan(index + 1);
    else if (offset.x > SWIPE_THRESHOLD) showPlan(index - 1);
  };

  return (
    <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative my-auto shrink-0 w-full [zoom:0.9] lg:[@media(min-height:631px)_and_(max-height:690px)]:[zoom:0.82] lg:[@media(max-height:630px)]:[zoom:0.75] flex flex-col items-center text-center"
      >
        <h1 className="shrink-0 mb-[clamp(10px,3.8dvh,40px)] short-landscape:mb-[8px] text-[clamp(26px,min(4.6dvh,8.5vw),44px)] short-landscape:text-[22px] font-normal leading-[1.2] tracking-[-0.04em] text-white whitespace-nowrap">
          Find Your Perfect Plan
        </h1>

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={plan.id}
            custom={direction}
            variants={cardSlide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: "easeOut" }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.35}
            onDragStart={() => {
              wasDragged.current = true;
            }}
            onDragEnd={handleDragEnd}
            // A drag that starts and ends on the button must not click it
            onPointerDownCapture={() => {
              wasDragged.current = false;
            }}
            onClickCapture={(event) => {
              // Keyboard clicks (detail 0) never come from a drag
              if (!wasDragged.current || event.detail === 0) return;
              event.preventDefault();
              event.stopPropagation();
            }}
            className="shrink-0 md:h-[480px] lg:h-[540px] h-auto w-full max-w-82.5  md:max-w-[420px] lg:max-w-[440px] lg:max-w-125 bg-[#FAF4E8] text-[#B77145] rounded-[45px] md:rounded-[60px] px-[15px] py-[15px] pt-[25px] md:pb-[25px] md:pt-[40px] md:px-[25px] flex flex-col items-center text-center shadow-xs manrope touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <h2 className="text-[28px] md:text-[32px] lg:text-[38px] mb-3 font-medium text-[#B77145] leading-[120%] tracking-[-4%]">
              {plan.title}
            </h2>
            <p className="text-[13px] md:text-[16px] mb-6.5 text-[#B77145]/80 max-w-[220px] md:max-w-[280px] leading-relaxed min-h-[3.25em] line-clamp-2 font-normal tracking-[-2%]">
              {plan.subtitle}
            </p>

            <div className="text-[20px] md:text-[24px] mb-6 font-bold text-[#B77145]">
              {plan.price}
              <span className="text-lg md:text-[16px] font-semibold mb-6 text-[#B77145]">
                {plan.period}
              </span>
            </div>

            <div className="relative w-full aspect-4/3 rounded-[30px] md:rounded-[40px] overflow-hidden group">
              <img
                src={plan.image}
                alt={plan.title}
                draggable={false}
                className="w-full h-full object-cover transition-transform duration-500"
              />

              <div className="absolute inset-0 flex items-end justify-center p-6 bg-linear-to-t from-black/20 via-transparent to-transparent">
                <button
                  type="button"
                  onClick={() => window.location.assign(BUY_URL)}
                  disabled={isActivePlan}
                  className="cursor-pointer disabled:cursor-default bg-[#b77145]  text-white w-[160px] md:w-[160px] h-[60px] md:h-[70px] rounded-full text-sm  font-semibold transition-all duration-200 flex items-center justify-center gap-2 hover:scale-[1.02]"
                >
                  {isActivePlan ? "Current Plan" : plan.buttonText}
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="shrink-0 mt-[clamp(4px,1.6dvh,16px)] short-landscape:mt-[4px] flex flex-col short-landscape:flex-row items-center gap-[clamp(0px,0.6dvh,8px)] short-landscape:gap-[24px]">
          {/* Padding around each dot makes it easier to tap */}
          <div className="flex items-center">
            {PLANS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => showPlan(i)}
                aria-label={`Show ${p.title}`}
                aria-current={i === index}
                className="group/dot px-[3px] py-[10px] short-landscape:py-[8px] cursor-pointer"
              >
                <span
                  className={`block h-[7px] rounded-full transition-all duration-300 ${
                    i === index
                      ? "w-[18px] bg-white"
                      : "w-[7px] bg-white/50 group-hover/dot:bg-white/80"
                  }`}
                />
              </button>
            ))}
          </div>

          <KnowMore plan={plan} />
        </div>
      </motion.div>
    </main>
  );
};

export default RoadmapPlans;
