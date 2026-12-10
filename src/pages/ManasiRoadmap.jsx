import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import Logo from "../assets/Ai/LogoPill.svg";

import { supabase } from "../supabase";
import {
  FEMALE_IMAGE_URL,
  MALE_IMAGE_URL,
  QUESTIONNAIRE,
  ROADMAP_COMPLETE_IMAGE_URL,
  initialScreeningAnswer,
} from "../components/ManasiAi/constants";
import {
  buildRoadmapDataset,
  fullName,
  getClassification,
  isScoringComplete,
  splitName,
} from "../components/ManasiAi/helpers";
import {
  fetchProfileDetails,
  saveRoadmapProgress,
  completeGuestRoadmapSession,
  completeMyRoadmapSession,
  sendEmailOtp,
  verifyEmailOtp,
  warmOtpFunction,
  describeOtpError,
} from "../components/ManasiAi/api";
import {
  loadRoadmapSession,
  persistRoadmapSession,
  finishRoadmapSession,
  getCompletedRoadmapSessionId,
} from "../components/ManasiAi/roadmapSession";
import {
  DEMOGRAPHIC_STEPS,
  preloadCities,
} from "../components/ManasiAi/demographics";
import ScreeningQuestion from "../components/ManasiAi/ScreeningQuestion";
import ScreeningComplete from "../components/ManasiAi/ScreeningComplete";
import DomainScoring from "../components/ManasiAi/DomainScoring";
import DemographicsQuestionnaire from "../components/ManasiAi/DemographicsQuestionnaire";
import EmailOtpVerification from "../components/ManasiAi/EmailOtpVerification";
import ThankYouCard from "../components/ManasiAi/ThankYouCard";
import RoadmapPlans from "../components/ManasiAi/RoadmapPlans";
import { PLANS_IMAGE_URL, PLANS_LOGO_URL } from "../components/ManasiAi/plans";
import PageBackground from "../components/ManasiAi/PageBackground";
import { linkGuestRoadmaps } from "../components/ManasiAi/linkGuestRoadmaps";

// How long the picked answer stays highlighted before moving on
const ANSWER_DELAY_MS = 250;
const PHASE_TRANSITION = { duration: 0.3, ease: "easeOut" };
// Progress is saved to Supabase once answers stop changing for this long
const PROGRESS_SAVE_DELAY_MS = 800;
// Added to the URL once the roadmap is finished, so a refresh (or Back from
// the checkout) shows the subscription cards again, not a new roadmap
const FINISHED_PARAM = "roadmap";
// The step that asks for the email address
const CONTACT_STEP = DEMOGRAPHIC_STEPS.indexOf("contact");

// True if the URL is for the roadmap this browser last finished
const isFinishedRoadmapUrl = () => {
  const id = new URLSearchParams(window.location.search).get(FINISHED_PARAM);
  return !!id && id === getCompletedRoadmapSessionId();
};

const EMPTY_SCORING = { currentDomainIdx: 0, currentQuestionIdx: 0, answers: {} };

// The rating questions the screening picked (empty until it's finished)
const datasetFor = buildRoadmapDataset;

// A session restored from storage goes back to the furthest phase its
// answers support, so a stale or edited save can't skip questions
const reconcileSession = (s) => {
  if (s.screeningAnswers.length < QUESTIONNAIRE.length) {
    return {
      ...s,
      phase: "screening",
      screeningStep: s.screeningAnswers.length,
      selectedOption:
        s.selectedOption ?? initialScreeningAnswer(s.screeningAnswers.length),
    };
  }

  const dataset = datasetFor(s.screeningAnswers);
  const { currentDomainIdx, currentQuestionIdx } = s.scoring;
  const scoringValid =
    currentDomainIdx < dataset.length &&
    currentQuestionIdx < dataset[currentDomainIdx].questions.length;
  const scoringDone = isScoringComplete(s.scoring.answers, dataset);

  if (["thankyou", "details", "otp", "plan"].includes(s.phase)) {
    return scoringDone
      ? s
      : { ...s, phase: "scoring", scoring: scoringValid ? s.scoring : EMPTY_SCORING };
  }
  if (s.phase === "scoring") {
    if (scoringDone) return { ...s, phase: "thankyou" };
    if (!scoringValid) return { ...s, scoring: EMPTY_SCORING };
  }
  if (s.phase === "screening") {
    // All answered but the page was left on the last question
    return { ...s, phase: "intro" };
  }
  return s;
};

// Saved profile details fill only the fields the user hasn't answered yet.
// First and last name go together, as they come from one saved name. So do
// country, state and city, since each depends on the one before.
const fillBlankDetails = (current, saved) => {
  const next = { ...current };
  for (const key of ["gender", "age", "phone", "email"]) {
    if (!next[key] && saved[key]) next[key] = saved[key];
  }
  if (!next.firstName && !next.lastName && saved.name) {
    Object.assign(next, splitName(saved.name));
  }
  if (!next.state && saved.state) {
    next.country = saved.country || next.country;
    next.state = saved.state;
    next.city = saved.city || "";
  }
  return next;
};

// The finished roadmap, as sent with the code to be saved on verification.
// The verified email is stored on the session row by verify-email-otp.
const finishedRoadmap = (s) => {
  const demographics = { name: fullName(s.details), ...s.details };
  delete demographics.email;
  return {
    screeningAnswers: s.screeningAnswers,
    domainAnswers: s.scoring.answers,
    classification: getClassification(s.screeningAnswers),
    demographics,
  };
};

// The roadmap, taken without signing in first:
// screening -> intro -> scoring -> thankyou -> details (name, gender, age and
// location, then phone and email) -> otp (verify the emailed code) -> plan
// (no screen: moves straight on) -> subscribe (the subscription cards).
// Progress is kept under one guest session id in the browser (survives a
// refresh) and saved to Supabase as the user goes. Verifying the code
// proves the email (no sign-in) and saves the finished roadmap in the same
// request, so the roadmap is finished and the subscription cards show
// straight away. A saved roadmap can't be changed.
// It is added to an account later, when someone signs in with a confirmed
// account on that email (see linkGuestRoadmaps).
//
// Signed-in users (with a confirmed account email) skip the code: the email
// is fixed to the account's, and the last details screen saves the roadmap
// straight to their account (complete_my_roadmap_session) and goes on to the
// plan. Copying it into the account starts right away.
const ManasiRoadmap = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState(() =>
    reconcileSession(loadRoadmapSession()),
  );
  const { sessionId, phase: savedPhase, screeningAnswers, scoring, details } =
    session;

  // The roadmap is finished and the subscription cards are showing. Kept in
  // the URL rather than the session, which is cleared by then.
  const [isFinished, setIsFinished] = useState(isFinishedRoadmapUrl);

  // Transient UI state, not worth keeping across a refresh
  const [selectedRating, setSelectedRating] = useState(null);
  const [detailsError, setDetailsError] = useState("");
  const [otpMessage, setOtpMessage] = useState("");
  // Saving the roadmap to a signed-in user's account
  const [isSaving, setIsSaving] = useState(false);
  // The signed-in user, if their account email is confirmed; such users
  // skip the emailed code. null for guests and unconfirmed accounts.
  const [accountUser, setAccountUser] = useState(null);
  const accountEmail = accountUser?.email?.toLowerCase() || null;

  const advanceTimer = useRef(null);
  const profileRequested = useRef(false);
  const finished = useRef(isFinished);
  // Bumped on each code send, so a late failure from an older one is ignored
  const sendSeq = useRef(0);
  // Latest session for async handlers that outlive the render they began in
  const sessionRef = useRef(session);

  const dataset = useMemo(() => datasetFor(screeningAnswers), [screeningAnswers]);

  // Verified also means saved: both happen in the same request
  const isVerified =
    !!session.verifiedEmail && session.verifiedEmail === details.email;

  // The plan screen needs the current email to be the verified one;
  // otherwise the code is asked for again
  const codePhase = savedPhase === "plan" && !isVerified ? "otp" : savedPhase;
  // Signed-in users never need the code (e.g. they signed in after it was
  // sent): they get the last details screen instead, whose Next saves
  const skipsCode = !!accountUser && codePhase === "otp";
  const currentPhase = skipsCode ? "details" : codePhase;
  const detailsStep = skipsCode ? CONTACT_STEP : session.detailsStep;
  const phase = isFinished ? "subscribe" : currentPhase;

  const updateSession = (patch) =>
    setSession((prev) => ({
      ...prev,
      ...(typeof patch === "function" ? patch(prev) : patch),
    }));

  // ---------- Effects ----------

  useEffect(() => {
    sessionRef.current = session;
    if (!finished.current) persistRoadmapSession(session);
  }, [session]);

  // Not required to start: just tells us who is signed in, if anyone, so
  // signed-in users get their saved details prefilled and skip the code
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, authSession) => {
      const user = authSession?.user ?? null;
      const confirmed = user?.email && user.email_confirmed_at ? user : null;
      setAccountUser(confirmed);

      // The email is the account's. Not once the roadmap is saved (its
      // email was verified with a code before signing in): it can't change.
      if (confirmed) {
        const email = confirmed.email.toLowerCase();
        setSession((prev) =>
          prev.verifiedEmail || prev.details.email === email
            ? prev
            : { ...prev, details: { ...prev.details, email } },
        );
      }

      // Not awaited: awaiting Supabase calls inside this callback can deadlock
      if (user && !profileRequested.current) {
        profileRequested.current = true;
        fetchProfileDetails(user).then((saved) => {
          setSession((prev) => ({
            ...prev,
            details: fillBlankDetails(prev.details, {
              ...(saved || {}),
              email: user.email?.toLowerCase() || "",
            }),
          }));
        });
      }
    });

    return () => {
      subscription.unsubscribe();
      clearTimeout(advanceTimer.current);
    };
  }, []);

  // Save progress against the guest session as the user goes. The email
  // is left out until it has been verified.
  const { firstName, lastName, gender, age, country, state, city, phone } = details;
  useEffect(() => {
    if (screeningAnswers.length === 0) return;
    const timer = setTimeout(() => {
      saveRoadmapProgress(sessionId, {
        screeningAnswers,
        domainAnswers: scoring.answers,
        classification: getClassification(screeningAnswers),
        demographics: {
          name: fullName({ firstName, lastName }),
          firstName,
          lastName,
          gender,
          age,
          country,
          state,
          city,
          phone,
        },
      }).catch((err) => console.error("Failed to save roadmap progress:", err));
    }, PROGRESS_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [sessionId, screeningAnswers, scoring.answers, firstName, lastName, gender, age, country, state, city, phone]);

  // Download the city list in the background as soon as the roadmap opens,
  // so the city dropdown is ready by the time the location screen is reached
  useEffect(() => {
    if (!finished.current) preloadCities();
  }, []);

  // Wake the email-code functions while the user types their email, so
  // sending and checking the code don't wait for a cold start
  // (signed-in users don't use them)
  const onEmailStep =
    savedPhase === "details" &&
    session.detailsStep === CONTACT_STEP &&
    !isVerified &&
    !accountUser;
  useEffect(() => {
    if (!onEmailStep) return;
    warmOtpFunction("send-email-otp");
    warmOtpFunction("verify-email-otp");
  }, [onEmailStep]);

  // Load the later screens' pictures while the questions are answered, so
  // they're ready when those screens open
  const pastScreening = savedPhase !== "screening";
  useEffect(() => {
    if (!pastScreening) return;
    for (const url of [
      ROADMAP_COMPLETE_IMAGE_URL,
      MALE_IMAGE_URL,
      FEMALE_IMAGE_URL,
    ]) {
      new Image().src = url;
    }
  }, [pastScreening]);

  // Same for the subscription card picture, once it's the next screen.
  const nearPlans = ["otp", "plan", "subscribe"].includes(phase);
  useEffect(() => {
    if (!nearPlans) return;
    for (const url of [PLANS_IMAGE_URL, PLANS_LOGO_URL]) new Image().src = url;
  }, [nearPlans]);

  // ---------- Screening ----------

  // Picking an answer only selects it (and can be changed); Next commits it.
  // The next question shows the answer it had before the user went back,
  // if any (see handleScreeningBack).
  const handleScreeningNext = () =>
    updateSession((prev) => {
      if (prev.selectedOption === null) return prev;
      const answers = [...prev.screeningAnswers, prev.selectedOption];
      const nextStep = prev.screeningStep + 1;
      const [nextAnswer = null, ...laterAnswers] = Array.isArray(prev.laterAnswers)
        ? prev.laterAnswers
        : [];
      if (nextStep < QUESTIONNAIRE.length) {
        return {
          screeningAnswers: answers,
          screeningStep: nextStep,
          selectedOption: nextAnswer ?? initialScreeningAnswer(nextStep),
          laterAnswers,
        };
      }
      // New screening answers can pick a different domain set
      return {
        screeningAnswers: answers,
        selectedOption: null,
        laterAnswers: [],
        scoring: EMPTY_SCORING,
        phase: "intro",
      };
    });

  // Back to the previous question with the answer given there still selected.
  // This question's answer (even if not yet committed with Next) and the ones
  // after it are kept aside in `laterAnswers`, so going forward again shows
  // them instead of blank questions.
  const handleScreeningBack = () =>
    updateSession((prev) => {
      const prevStep = prev.screeningStep - 1;
      if (prevStep < 0) return prev;
      return {
        selectedOption: prev.screeningAnswers[prevStep] ?? null,
        screeningAnswers: prev.screeningAnswers.slice(0, prevStep),
        screeningStep: prevStep,
        laterAnswers: [
          prev.selectedOption,
          ...(Array.isArray(prev.laterAnswers) ? prev.laterAnswers : []),
        ],
      };
    });

  // ---------- Domain scoring ----------

  const handleRatingSelect = (rating) => {
    // Ignore extra clicks while the previous answer is still transitioning
    if (selectedRating !== null) return;
    setSelectedRating(rating);

    const { currentDomainIdx, currentQuestionIdx, answers } = scoring;
    const currentDomain = dataset[currentDomainIdx];
    const domainName = currentDomain.domain;
    const updatedAnswers = {
      ...answers,
      // Sliced to the current question so a restored session can't double up
      [domainName]: [
        ...(answers[domainName] || []).slice(0, currentQuestionIdx),
        rating,
      ],
    };

    const hasMoreQuestions =
      currentQuestionIdx + 1 < currentDomain.questions.length;
    const hasMoreDomains = currentDomainIdx + 1 < dataset.length;

    advanceTimer.current = setTimeout(() => {
      setSelectedRating(null);
      if (hasMoreQuestions) {
        updateSession({
          scoring: {
            currentDomainIdx,
            currentQuestionIdx: currentQuestionIdx + 1,
            answers: updatedAnswers,
          },
        });
      } else if (hasMoreDomains) {
        updateSession({
          scoring: {
            currentDomainIdx: currentDomainIdx + 1,
            currentQuestionIdx: 0,
            answers: updatedAnswers,
          },
        });
      } else {
        updateSession((prev) => ({
          scoring: { ...prev.scoring, answers: updatedAnswers },
          phase: "thankyou",
        }));
      }
    }, ANSWER_DELAY_MS);
  };

  // ---------- Demographics & email verification ----------

  // Signed in: saves the finished roadmap straight to the account under the
  // account email (no code), then shows the plan. Copying it into the
  // account (roadmap backend, profile, chat history) starts in the background.
  const saveToAccount = async (finalDetails) => {
    if (isSaving) return;
    const user = accountUser;
    const s = sessionRef.current;
    const nextDetails = { ...finalDetails, email: accountEmail };
    setDetailsError("");
    setIsSaving(true);
    updateSession({ details: nextDetails });

    try {
      await completeMyRoadmapSession(
        s.sessionId,
        finishedRoadmap({ ...s, details: nextDetails }),
      );
    } catch (err) {
      console.error("Roadmap save failed:", err);
      setDetailsError(
        err?.code === "42501"
          ? "This roadmap was saved by someone else on this device. Please sign in with that account or start a new roadmap."
          : "We couldn't save your roadmap. Please try again.",
      );
      setIsSaving(false);
      return;
    }

    setIsSaving(false);
    updateSession({ phase: "plan", verifiedEmail: nextDetails.email });
    linkGuestRoadmaps(user).catch((err) =>
      console.error("Failed to add roadmaps to account:", err),
    );
  };

  // Last demographic screen submitted: shows the code screen straight away
  // and emails the code in the background, so the user never waits on the
  // email service. A failed send shows up on the code screen.
  const handleDetailsComplete = (finalDetails) => {
    // Already verified and saved (the user came back from the plan screen)
    if (isVerified) {
      updateSession({ phase: "plan" });
      return;
    }

    if (accountUser) {
      saveToAccount(finalDetails);
      return;
    }

    const { sessionId: id, otpEmail: lastEmail, otpSentAt: lastSentAt } =
      sessionRef.current;
    const send = ++sendSeq.current;
    setDetailsError("");
    setOtpMessage("");
    updateSession({
      details: finalDetails,
      phase: "otp",
      otpSentAt: Date.now(),
      otpEmail: finalDetails.email,
    });

    sendEmailOtp({ email: finalDetails.email, sessionId: id }).catch((err) => {
      // The user has since changed the email or sent again: not relevant now
      if (send !== sendSeq.current) return;
      const { message, waitSeconds } = describeOtpError(err);

      if (err?.code === "email_address_invalid") {
        setDetailsError(message);
        updateSession({ phase: "details", detailsStep: CONTACT_STEP, otpSentAt: null });
      } else if (waitSeconds && lastEmail === finalDetails.email) {
        // A code already went to this address moments ago: use that one
        setOtpMessage(
          "We already sent a code to this address. Enter it below, or resend when the timer ends.",
        );
        updateSession({ otpSentAt: lastSentAt });
      } else {
        setOtpMessage(message);
        // Nothing went out, so Resend is available right away
        updateSession({ otpSentAt: null });
      }
    });
  };

  const handleResendCode = async () => {
    const { sessionId: id, details: d } = sessionRef.current;
    sendSeq.current++;
    setOtpMessage("");
    await sendEmailOtp({ email: d.email, sessionId: id });
    updateSession({ otpSentAt: Date.now(), otpEmail: d.email });
  };

  // Checks the code and saves the finished roadmap in one request. Throws
  // on a wrong or expired code; the OTP screen shows the error.
  const handleVerifyCode = async (code) => {
    const s = sessionRef.current;
    setOtpMessage("");
    const roadmap = finishedRoadmap(s);
    const result = await verifyEmailOtp({
      email: s.details.email,
      sessionId: s.sessionId,
      code,
      roadmap,
    });
    updateSession({ phase: "plan", verifiedEmail: s.details.email });

    // An older verify-email-otp only verifies the email: save the roadmap
    // separately then (in the background; the answers are already stored
    // as progress, this marks it completed)
    if (!result?.saved) {
      completeGuestRoadmapSession(s.sessionId, roadmap).catch((err) =>
        console.error("Roadmap save failed:", err),
      );
    }
  };

  const handleChangeEmail = () => {
    sendSeq.current++;
    setOtpMessage("");
    setDetailsError("");
    updateSession({ phase: "details", detailsStep: CONTACT_STEP });
  };

  // ---------- Finish ----------

  // The roadmap was saved when the code was verified, so Continue only moves
  // on to the subscription cards. Adding it to an account happens there
  // (and in App) for signed-in users.
  const finishAndContinue = () => {
    const s = sessionRef.current;
    // Checked again here, not just on screen: no verified email, no moving on
    if (!s.verifiedEmail || s.verifiedEmail !== s.details.email) {
      updateSession({ phase: "otp" });
      return;
    }

    // Clears the saved progress, so coming back later starts a new
    // roadmap instead of reopening this one
    finished.current = true;
    finishRoadmapSession(s.sessionId, s.details.email);
    setIsFinished(true);
    // Replace, so Back doesn't land on the finished roadmap
    navigate(
      { search: `?${FINISHED_PARAM}=${encodeURIComponent(s.sessionId)}` },
      { replace: true },
    );
  };

  // There is no plan screen any more: once the roadmap is verified and
  // saved (or a restored session lands here), go straight to the
  // subscription cards. "plan" only appears with a verified email.
  useEffect(() => {
    if (phase === "plan") finishAndContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ---------- Render ----------

  const renderPhase = () => {
    if (phase === "screening") {
      return (
        <ScreeningQuestion
          step={session.screeningStep}
          selectedOption={session.selectedOption}
          onSelect={(opt) => updateSession({ selectedOption: opt })}
          onNext={handleScreeningNext}
          // Nothing comes before the first question
          onBack={session.screeningStep > 0 ? handleScreeningBack : undefined}
        />
      );
    }

    if (phase === "intro") {
      return (
        <ScreeningComplete
          onBegin={() => updateSession({ phase: "scoring" })}
        />
      );
    }

    if (phase === "scoring") {
      return (
        <DomainScoring
          scoringState={{ ...scoring, dataset, selectedRating }}
          onRatingSelect={handleRatingSelect}
        />
      );
    }

    if (phase === "thankyou") {
      return (
        <ThankYouCard
          onContinue={() => updateSession({ phase: "details", detailsStep: 0 })}
        />
      );
    }

    if (phase === "details") {
      return (
        <DemographicsQuestionnaire
          details={details}
          step={detailsStep}
          onDetailsChange={(next) => {
            if (detailsError) setDetailsError("");
            updateSession({ details: next });
          }}
          onStepChange={(step) => updateSession({ phase: "details", detailsStep: step })}
          onExit={() => updateSession({ phase: "thankyou" })}
          onComplete={handleDetailsComplete}
          readOnly={isVerified}
          emailLocked={!!accountUser}
          busy={isSaving}
          error={detailsError}
        />
      );
    }

    if (phase === "otp") {
      return (
        <EmailOtpVerification
          email={details.email}
          sentAt={session.otpEmail === details.email ? session.otpSentAt : null}
          sendMessage={otpMessage}
          onVerify={handleVerifyCode}
          onResend={handleResendCode}
          onChangeEmail={handleChangeEmail}
        />
      );
    }

    if (phase === "subscribe") return <RoadmapPlans />;

    // "plan": moving straight on to the subscription cards (see the effect above)
    return null;
  };

  return (
    <div className="flex flex-col h-dvh w-full text-white select-none manrope overflow-hidden relative isolate pt-6 md:pt-10 pb-6 md:pb-10">
      <PageBackground />
      <div className="flex-1 flex flex-col min-h-0 relative">
        <div className="md:absolute pl-5 md:pl-11 pb-2 z-10">
          <a
            href="https://www.manascience.in/"
            target="_top"
            aria-label="Go to Manascience home"
            className="inline-block"
          >
            <img
              src={Logo}
              width={259}
              height={69}
              className="w-[146px] md:w-[150px] lg:w-[150px] xl:w-[170px] short-landscape:w-[146px] h-auto"
              alt="Manascience"
            />
          </a>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            // "plan" turns into "subscribe" at once: one fade, not two
            key={phase === "plan" ? "subscribe" : phase}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PHASE_TRANSITION}
            className="flex-1 min-h-0 flex flex-col"
          >
            {renderPhase()}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ManasiRoadmap;
