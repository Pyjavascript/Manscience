import { ArrowLeft } from "./StepFooter";

// Back / Next bar pinned to the bottom of the roadmap's details, code and
// plan screens. Same position and size as the ScreeningQuestion footer, so
// the buttons never move between screens. Without onNext, the Next button
// submits the form around it.
const StepNav = ({
  onBack,
  backLabel = "Back",
  backDisabled = false,
  onNext,
  nextLabel = "Next",
  nextDisabled = false,
}) => (
  <footer className="shrink-0 w-full max-w-[452px] mx-auto px-[16px] pt-[16px] flex items-center justify-between">
    <button
      type="button"
      onClick={onBack}
      disabled={backDisabled}
      className="h-[60px] flex items-center gap-[8px] text-white text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] cursor-pointer transition-opacity duration-200 hover:opacity-80 disabled:cursor-not-allowed"
    >
      <ArrowLeft />
      {backLabel}
    </button>

    <button
      type={onNext ? "button" : "submit"}
      onClick={onNext}
      disabled={nextDisabled}
      className="h-[60px] w-[140px] flex items-center justify-center rounded-full bg-[#FAF4E8] text-[#68270B] text-[15px] md:text-[16px] font-semibold md:font-medium leading-[1.4] md:leading-[1.2] transition-[background-color,color,opacity,transform] duration-200 enabled:cursor-pointer enabled:hover:bg-[#68270B] enabled:hover:text-white enabled:active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {nextLabel}
    </button>
  </footer>
);

export default StepNav;
