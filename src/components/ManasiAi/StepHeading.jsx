import { Fragment } from "react";

// Text broken exactly where the design breaks it
const Lines = ({ lines }) =>
  lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));

// Heading of the roadmap's details, code and plan screens: an optional small
// line above the title and an optional hint below it. `title` and `hint` are
// lists of lines. The title is the same size as the screening questions.
const StepHeading = ({ eyebrow, title, hint }) => (
  <div className="flex flex-col items-center gap-[12px] md:gap-[16px] text-center">
    {eyebrow && (
      <p className="text-[13px] md:text-[14px] font-medium leading-[1.4] text-white/90">
        {eyebrow}
      </p>
    )}
    <h1 className="text-[30px] md:text-[30px] font-medium leading-[1.2] tracking-[-0.04em] text-white">
      <Lines lines={title} />
    </h1>
    {hint && (
      <p className="text-[13px] md:text-[14px] font-medium leading-[1.4] text-white/90">
        <Lines lines={hint} />
      </p>
    )}
  </div>
);

export default StepHeading;
