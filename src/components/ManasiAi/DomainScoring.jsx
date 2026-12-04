import { useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RATING_OPTIONS } from "./constants";
import { getQuestionWindowStart } from "./helpers";

// Card sizes are plain pixels worked out in JS, never rem, so the cards, the
// list window and the slide distance always match whatever the page's root
// font size is. Cards are 84px tall on mobile, where the text wraps more, and
// 80px from md up. They sit 14px apart, closing up to 10px when height is
// tight; short screens show fewer rows. Mobile still shows at least 3, with
// cards shrinking to 68px (3 lines of text) if that's what it takes.
const MIN_CARD_GAP = 10;
const MAX_CARD_GAP = 14;
const CARD_HEIGHT = 84;
const MIN_CARD_HEIGHT = 68;
const MIN_MOBILE_ROWS = 3;
const MD_CARD_HEIGHT = 80;
const MD_QUERY = "(min-width: 768px)";
const MAX_VISIBLE_ROWS = 4;

// Shared easing so the list slide and the card highlight move in sync
const SLIDE_TRANSITION = { duration: 0.45, ease: [0.22, 1, 0.36, 1] };

const px = (value) => parseFloat(value) || 0;

// How many question rows fit once the header, the rating buttons and the
// smallest gaps between them are taken out of the screen height, plus the card
// height and the gap between cards. Short screens show fewer rows instead of
// scrolling; on mobile the cards shrink first, to keep 3 rows in view.
// Rows never exceed `questionCount`, so a domain with fewer questions than
// would fit gets its spare height as card gap (up to the full 14px) instead
// of space for rows that aren't there.
const useCardLayout = (questionCount) => {
  const mainRef = useRef(null);
  const headerRef = useRef(null);
  const topSpacerRef = useRef(null);
  const bottomSpacerRef = useRef(null);
  const ratingsRef = useRef(null);
  const [layout, setLayout] = useState({
    rows: MAX_VISIBLE_ROWS,
    cardHeight: MD_CARD_HEIGHT,
    cardGap: MAX_CARD_GAP,
  });

  useLayoutEffect(() => {
    const main = mainRef.current;
    const header = headerRef.current;
    const topSpacer = topSpacerRef.current;
    const bottomSpacer = bottomSpacerRef.current;
    const ratings = ratingsRef.current;
    if (!main || !header || !topSpacer || !bottomSpacer || !ratings) return;

    const measure = () => {
      const mainStyle = getComputedStyle(main);
      const available =
        main.clientHeight -
        px(mainStyle.paddingTop) -
        px(mainStyle.paddingBottom) -
        header.offsetHeight -
        ratings.offsetHeight -
        px(getComputedStyle(topSpacer).minHeight) -
        px(getComputedStyle(bottomSpacer).minHeight);

      const rowsThatFit = (height) =>
        Math.floor((available + MIN_CARD_GAP) / (height + MIN_CARD_GAP));

      const isMd = window.matchMedia(MD_QUERY).matches;
      let cardHeight = isMd ? MD_CARD_HEIGHT : CARD_HEIGHT;
      const maxRows = Math.max(1, Math.min(MAX_VISIBLE_ROWS, questionCount));
      const minMobileRows = Math.min(MIN_MOBILE_ROWS, maxRows);
      let rows = Math.min(maxRows, Math.max(1, rowsThatFit(cardHeight)));

      if (
        !isMd &&
        rows < minMobileRows &&
        rowsThatFit(MIN_CARD_HEIGHT) >= minMobileRows
      ) {
        rows = minMobileRows;
        cardHeight = Math.floor(
          (available - (rows - 1) * MIN_CARD_GAP) / rows,
        );
      }

      // Height left over is shared by the gaps between the cards and the two
      // spacers, so widening the card gap never costs a row
      const spare =
        available - rows * cardHeight - (rows - 1) * MIN_CARD_GAP;
      const cardGap = Math.min(
        MAX_CARD_GAP,
        MIN_CARD_GAP + Math.max(0, Math.floor(spare / (rows + 1))),
      );

      setLayout((prev) =>
        prev.rows === rows &&
        prev.cardHeight === cardHeight &&
        prev.cardGap === cardGap
          ? prev
          : { rows, cardHeight, cardGap },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    // The header can change height when a long domain name wraps
    observer.observe(main);
    observer.observe(header);
    return () => observer.disconnect();
  }, [questionCount]);

  return {
    mainRef,
    headerRef,
    topSpacerRef,
    bottomSpacerRef,
    ratingsRef,
    ...layout,
  };
};

// Quiz-style layout that never scrolls. The header, question cards and 1-5
// rating buttons are grouped and centred, with an equal gap above and below
// the cards that grows up to 48px. Short screens show fewer cards, but mobile
// keeps at least 3. Gaps are in px, not Tailwind's rem scale: Webflow can set
// <html> to 14px, which would shrink them.
const DomainScoring = ({ scoringState, onRatingSelect, scrollRef }) => {
  const { dataset, currentDomainIdx, currentQuestionIdx, selectedRating } =
    scoringState;
  const activeDomain = dataset[currentDomainIdx];
  const totalDomains = dataset.length;
  const currentStepNum = currentDomainIdx + 1;
  const progressPercent =
    totalDomains > 0 ? (currentStepNum / totalDomains) * 100 : 0;

  const {
    mainRef,
    headerRef,
    topSpacerRef,
    bottomSpacerRef,
    ratingsRef,
    rows,
    cardHeight,
    cardGap,
  } = useCardLayout(activeDomain.questions.length);
  const rowHeight = cardHeight + cardGap;
  const visibleCount = Math.min(rows, activeDomain.questions.length);
  const topIndex = getQuestionWindowStart(
    activeDomain.questions.length,
    currentQuestionIdx,
    rows,
  );

  return (
    <main
      ref={mainRef}
      className="flex-1 min-h-0 flex flex-col items-center justify-center text-center max-w-2xl w-full mx-auto px-[16px] pt-[8px] md:pt-0"
    >
      {/* Step, domain name and progress */}
      <div
        ref={headerRef}
        className="flex flex-col items-center gap-[clamp(12px,2.2dvh,20px)] w-full shrink-0"
      >
        {/* Same progress circle as the screening questions */}
        <div
          className="size-[45px] md:size-[55px] shrink-0 flex items-center justify-center rounded-full bg-[#B77145] text-white text-[12px] md:text-[14px] font-medium tabular-nums"
          aria-label={`Step ${currentStepNum} of ${totalDomains}`}
        >
          {currentStepNum}/{totalDomains}
        </div>

        <h2 className="text-[24px] md:text-[30px] font-medium text-white tracking-[-4%] leading-[1.2] text-balance">
          {activeDomain.domain}
        </h2>

        <div className="w-full max-w-[420px] bg-white/20 h-1 rounded-full overflow-hidden mx-auto">
          <div
            className="bg-white h-full w-full origin-left transition-transform duration-300 rounded-full"
            style={{ transform: `scaleX(${progressPercent / 100})` }}
          />
        </div>
      </div>

      {/* The two spacers share the leftover height equally, up to 48px each,
          so the gap above the cards always matches the gap below them */}
      <div
        ref={topSpacerRef}
        aria-hidden="true"
        className="flex-1 min-h-[clamp(16px,3.5dvh,28px)] md:min-h-[32px] max-h-[48px]"
      />

      {/* Question list: up to 4 rows, fewer on short screens */}
      <div className="shrink-0 w-full flex justify-center">
        <div
          className="relative w-full max-w-[420px] overflow-hidden"
          style={{
            height: visibleCount * rowHeight - cardGap,
          }}
        >
          {/* Keyed by domain so a new domain fades in fresh instead of
            sliding back up through the previous domain's offset */}
          {/* Only opacity and full `transform` strings are animated here so the
            browser can run every animation on the GPU compositor */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={currentDomainIdx}
              initial={{ opacity: 0, transform: "translateY(16px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)" }}
              exit={{ opacity: 0, transform: "translateY(-16px)" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="absolute inset-x-0 top-0 flex justify-center"
            >
              <motion.div
                initial={false}
                animate={{
                  transform: `translateY(${-(topIndex * rowHeight)}px)`,
                }}
                transition={SLIDE_TRANSITION}
                style={{ willChange: "transform", rowGap: cardGap }}
                className="flex flex-col items-center w-full"
              >
                {activeDomain.questions.map((qText, idx) => {
                  const isCurrent = idx === currentQuestionIdx;
                  const label = `Q${idx + 1}. ${qText}`;

                  return (
                    <motion.div
                      key={idx}
                      initial={false}
                      animate={{ opacity: isCurrent ? 1 : 0.45 }}
                      transition={SLIDE_TRANSITION}
                      style={{ height: cardHeight }}
                      className="relative w-full rounded-[24px] lg:rounded-[30px] text-[15px] md:text-[16px] leading-[1.3] font-semibold text-left shrink-0 overflow-hidden bg-[#68270B]/20 text-white/80"
                    >
                      <span className="absolute inset-0 flex items-center px-[20px]">
                        {label}
                      </span>
                      {/* White highlight crossfades in, instead of animating colors */}
                      <motion.span
                        aria-hidden="true"
                        initial={false}
                        animate={{ opacity: isCurrent ? 1 : 0 }}
                        transition={SLIDE_TRANSITION}
                        className="absolute inset-0 flex items-center px-[20px] bg-[#FAFAE8] text-[#68270B]"
                      >
                        {label}
                      </motion.span>
                    </motion.div>
                  );
                })}
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div
        ref={bottomSpacerRef}
        aria-hidden="true"
        className="flex-1 min-h-[clamp(16px,3.5dvh,28px)] md:min-h-[32px] max-h-[48px]"
      />

      {/* Rating controls: always visible. Five rounded squares, up to 60px
          each, centred under the cards */}
      <div
        ref={ratingsRef}
        className="flex flex-col items-center gap-[12px] md:gap-[16px] shrink-0 w-full"
      >
        <div className="flex justify-center items-center gap-[10px] md:gap-[14px] w-full">
          {RATING_OPTIONS.map((num) => {
            const isSelected = selectedRating === num;
            return (
              <button
                key={num}
                onClick={() => onRatingSelect(num)}
                className={`flex-1 min-w-0 max-w-[60px] aspect-square rounded-[24px] flex items-center justify-center font-semibold text-[17px] transition-[background-color,color,transform] duration-150 cursor-pointer ${
                  isSelected
                    ? "bg-[#68270B] text-[#FAF4E8] scale-105"
                    : "bg-[#FAF4E8] text-[#68270B] hover:bg-[#FAF4E8]/90"
                }`}
              >
                {num}
              </button>
            );
          })}
        </div>

        <p className="text-[12px] text-white/90 font-medium">
          Rate from 1-5 based on the severity of your symptoms.
        </p>
      </div>

      <div ref={scrollRef} />
    </main>
  );
};

export default DomainScoring;
