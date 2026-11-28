import { useState, useRef, useEffect, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Logo from "../assets/Ai/Logo.svg";

import { supabase } from "../supabase";
import {
  QUESTIONNAIRE,
  ROADMAP_ERROR_MESSAGE,
} from "../components/ManasiAi/constants";
import {
  classifyScreening,
  getClassification,
  isScoringComplete,
} from "../components/ManasiAi/helpers";
import {
  fetchProfileDetails,
  saveRoadmapProgress,
  completeGuestRoadmapSession,
  sendEmailOtp,
  verifyEmailOtp,
  describeOtpError,
} from "../components/ManasiAi/api";
import { linkGuestRoadmaps } from "../components/ManasiAi/linkGuestRoadmaps";
import {
  loadRoadmapSession,
  persistRoadmapSession,
  finishRoadmapSession,
} from "../components/ManasiAi/roadmapSession";
import { DEMOGRAPHIC_STEPS } from "../components/ManasiAi/demographics";
import ScreeningQuestion from "../components/ManasiAi/ScreeningQuestion";
import ScreeningComplete from "../components/ManasiAi/ScreeningComplete";
import DomainScoring from "../components/ManasiAi/DomainScoring";
import DemographicsQuestionnaire from "../components/ManasiAi/DemographicsQuestionnaire";
import EmailOtpVerification from "../components/ManasiAi/EmailOtpVerification";
import RoadmapCompleted from "../components/ManasiAi/RoadmapCompleted";
import PageBackground from "../components/ManasiAi/PageBackground";

// How long the picked answer stays highlighted before moving on
const ANSWER_DELAY_MS = 250;
const PHASE_TRANSITION = { duration: 0.3, ease: "easeOut" };
// Progress is saved to Supabase once answers stop changing for this long
const PROGRESS_SAVE_DELAY_MS = 800;
const SUBSCRIPTION_PATH = "/subscription";
const EMAIL_STEP = DEMOGRAPHIC_STEPS.indexOf("email");

const EMPTY_SCORING = { currentDomainIdx: 0, currentQuestionIdx: 0, answers: {} };

const datasetFor = (screeningAnswers) =>
  screeningAnswers.length === QUESTIONNAIRE.length
    ? classifyScreening(screeningAnswers)
    : [];

// A session restored from storage goes back to the furthest phase its
// answers support, so a stale or edited save can't skip questions
const reconcileSession = (s) => {
  if (s.screeningAnswers.length < QUESTIONNAIRE.length) {
    return {
      ...s,
      phase: "screening",
      screeningStep: s.screeningAnswers.length,
    };
  }

  const dataset = datasetFor(s.screeningAnswers);
  const { currentDomainIdx, currentQuestionIdx } = s.scoring;
  const scoringValid =
    currentDomainIdx < dataset.length &&
    currentQuestionIdx < dataset[currentDomainIdx].questions.length;
  const scoringDone = isScoringComplete(s.scoring.answers, dataset);

  if (["details", "otp", "thankyou"].includes(s.phase)) {
    return scoringDone
      ? s
      : { ...s, phase: "scoring", scoring: scoringValid ? s.scoring : EMPTY_SCORING };
  }
  if (s.phase === "scoring") {
    if (scoringDone) return { ...s, phase: "details" };
    if (!scoringValid) return { ...s, scoring: EMPTY_SCORING };
  }
  if (s.phase === "screening") {
    // All four answered but the page was left on the last question
    return { ...s, phase: "intro" };
  }
  return s;
};

// Saved profile details fill only the fields the user hasn't answered yet.
// Country and state go together, since the state depends on the country.
const fillBlankDetails = (current, saved) => {
  const next = { ...current };
  for (const key of ["name", "gender", "age", "phone", "email"]) {
    if (!next[key] && saved[key]) next[key] = saved[key];
  }
  if (!next.state && saved.state) {
    next.country = saved.country || next.country;
    next.state = saved.state;
  }
  return next;
};

// The roadmap, taken without signing in first:
// screening -> intro -> scoring -> details (one question per screen, ending
// with email) -> otp (verify the emailed code) -> thankyou -> /subscription.
// Progress is kept under one guest session id in the browser (survives a
// refresh) and saved to Supabase as the user goes. Verifying the code only
// proves the email (no sign-in); submitting saves the roadmap against it.
// It is added to an account later, when someone signs in with a confirmed
// account on that email (see linkGuestRoadmaps).
const ManasiRoadmap = () => {
  const [session, setSession] = useState(() =>
    reconcileSession(loadRoadmapSession()),
  );
  const { sessionId, phase: savedPhase, screeningAnswers, scoring, details } =
    session;

  // Transient UI state, not worth keeping across a refresh
  const [selectedRating, setSelectedRating] = useState(null);
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [otpMessage, setOtpMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const advanceTimer = useRef(null);
  const profileRequested = useRef(false);
  const finished = useRef(false);
  // Guards against a second save starting while one is in flight
  const submitStarted = useRef(false);
  // Latest session for async handlers that outlive the render they began in
  const sessionRef = useRef(session);

  const dataset = useMemo(() => datasetFor(screeningAnswers), [screeningAnswers]);

  const isVerified =
    !!session.verifiedEmail && session.verifiedEmail === details.email;

  // The thank-you screen needs the current email to be the verified one;
  // otherwise the code is asked for again
  const phase = savedPhase === "thankyou" && !isVerified ? "otp" : savedPhase;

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
  // signed-in users get their saved details prefilled
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, authSession) => {
      const user = authSession?.user ?? null;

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
  const { name, gender, age, country, state, phone } = details;
  useEffect(() => {
    if (screeningAnswers.length === 0) return;
    const timer = setTimeout(() => {
      saveRoadmapProgress(sessionId, {
        screeningAnswers,
        domainAnswers: scoring.answers,
        classification: dataset.length ? getClassification(dataset) : null,
        demographics: { name, gender, age, country, state, phone },
      }).catch((err) => console.error("Failed to save roadmap progress:", err));
    }, PROGRESS_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [sessionId, screeningAnswers, scoring.answers, dataset, name, gender, age, country, state, phone]);

  // ---------- Screening ----------

  // Picking an answer only selects it (and can be changed); Next commits it
  const handleScreeningNext = () =>
    updateSession((prev) => {
      if (prev.selectedOption === null) return prev;
      const answers = [...prev.screeningAnswers, prev.selectedOption];
      const nextStep = prev.screeningStep + 1;
      if (nextStep < QUESTIONNAIRE.length) {
        return { screeningAnswers: answers, screeningStep: nextStep, selectedOption: null };
      }
      // New screening answers can pick a different domain set
      return {
        screeningAnswers: answers,
        selectedOption: null,
        scoring: EMPTY_SCORING,
        phase: "intro",
      };
    });

  // Back to the previous question with the answer given there still selected
  const handleScreeningBack = () =>
    updateSession((prev) => {
      const prevStep = prev.screeningStep - 1;
      if (prevStep < 0) return prev;
      return {
        selectedOption: prev.screeningAnswers[prevStep] ?? null,
        screeningAnswers: prev.screeningAnswers.slice(0, prevStep),
        screeningStep: prevStep,
      };
    });

  // From "Screening done" back to the last screening question
  const handleIntroBack = () =>
    updateSession((prev) => {
      const lastStep = QUESTIONNAIRE.length - 1;
      return {
        selectedOption: prev.screeningAnswers[lastStep] ?? null,
        screeningAnswers: prev.screeningAnswers.slice(0, lastStep),
        screeningStep: lastStep,
        scoring: EMPTY_SCORING,
        phase: "screening",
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
          phase: "details",
          detailsStep: 0,
        }));
      }
    }, ANSWER_DELAY_MS);
  };

  // ---------- Demographics & email verification ----------

  // Last demographic screen submitted: email the code, then ask for it
  const handleDetailsComplete = async (finalDetails) => {
    if (isSendingCode) return;
    updateSession({ details: finalDetails });
    setIsSendingCode(true);
    setDetailsError("");
    try {
      await sendEmailOtp({
        email: finalDetails.email,
        sessionId: sessionRef.current.sessionId,
      });
      setOtpMessage("");
      updateSession({
        phase: "otp",
        otpSentAt: Date.now(),
        otpEmail: finalDetails.email,
      });
    } catch (err) {
      const { message, waitSeconds } = describeOtpError(err);
      // A code already went to this address moments ago: use that one
      if (waitSeconds && sessionRef.current.otpEmail === finalDetails.email) {
        setOtpMessage(
          "We already sent a code to this address. Enter it below, or resend when the timer ends.",
        );
        updateSession({ phase: "otp" });
      } else {
        setDetailsError(message);
      }
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleResendCode = async () => {
    const { sessionId: id, details: d } = sessionRef.current;
    await sendEmailOtp({ email: d.email, sessionId: id });
    updateSession({ otpSentAt: Date.now(), otpEmail: d.email });
  };

  // Throws on a wrong or expired code; the OTP screen shows the error
  const handleVerifyCode = async (code) => {
    const { sessionId: id, details: d } = sessionRef.current;
    await verifyEmailOtp({ email: d.email, sessionId: id, code });
    updateSession({ phase: "thankyou", verifiedEmail: d.email });
  };

  const handleChangeEmail = () => {
    setOtpMessage("");
    setDetailsError("");
    updateSession({ phase: "details", detailsStep: EMAIL_STEP });
  };

  // ---------- Submit ----------

  // Runs by itself once the thank-you card shows (right after the code is
  // verified), so the card never offers a second submit. Saving twice is
  // harmless anyway: the database ignores a repeat for a completed session.
  const submitRoadmap = async () => {
    if (submitStarted.current) return;
    submitStarted.current = true;
    setSubmitError("");

    try {
      const s = sessionRef.current;
      // Checked again here, not just on screen: no verified email, no submit
      if (!s.verifiedEmail || s.verifiedEmail !== s.details.email) {
        updateSession({ phase: "otp" });
        return;
      }

      const finalDataset = datasetFor(s.screeningAnswers);
      // The verified email is stored on the session row by verify-email-otp
      const profile = { ...s.details };
      delete profile.email;

      try {
        await completeGuestRoadmapSession(s.sessionId, {
          screeningAnswers: s.screeningAnswers,
          domainAnswers: s.scoring.answers,
          classification: getClassification(finalDataset),
          demographics: profile,
        });
      } catch (err) {
        // The database doesn't have this email as verified: ask for a code again
        if (err?.code === "28000") {
          updateSession({ phase: "otp", verifiedEmail: null });
          return;
        }
        throw err;
      }

      // Already signed in with this same email: add it to the account now.
      // Otherwise (or if this fails) it's added when they next sign in.
      const {
        data: { session: authSession },
      } = await supabase.auth.getSession();
      const user = authSession?.user;
      if (user?.email?.toLowerCase() === s.details.email) {
        await linkGuestRoadmaps(user).catch((err) =>
          console.error("Failed to add roadmap to account:", err),
        );
      }

      // Clears the saved progress, so coming back later starts a new
      // roadmap instead of reopening this one
      finished.current = true;
      finishRoadmapSession(s.sessionId, s.details.email);
      setIsSubmitted(true);
    } catch (err) {
      console.error("Roadmap submit failed:", err);
      setSubmitError(ROADMAP_ERROR_MESSAGE);
    } finally {
      submitStarted.current = false;
    }
  };

  // Saves to the server whenever the thank-you card shows unsaved: right
  // after verifying, or when the page reopens before the save finished.
  // An error waits for the user to press Try again rather than looping.
  useEffect(() => {
    if (phase === "thankyou" && !isSubmitted && !submitError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      submitRoadmap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isSubmitted, submitError]);

  // Replace, so Back doesn't land on the finished roadmap
  const continueToSubscription = () =>
    window.location.replace(
      `${window.location.origin}${SUBSCRIPTION_PATH}?roadmap=${encodeURIComponent(sessionId)}`,
    );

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
          onBack={handleIntroBack}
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

    if (phase === "details") {
      return (
        <DemographicsQuestionnaire
          details={details}
          step={session.detailsStep}
          onDetailsChange={(next) => {
            if (detailsError) setDetailsError("");
            updateSession({ details: next });
          }}
          onStepChange={(step) => updateSession({ detailsStep: step })}
          onComplete={handleDetailsComplete}
          isSending={isSendingCode}
          error={detailsError}
        />
      );
    }

    if (phase === "otp") {
      return (
        <EmailOtpVerification
          email={details.email}
          sentAt={session.otpEmail === details.email ? session.otpSentAt : null}
          initialMessage={otpMessage}
          onVerify={handleVerifyCode}
          onResend={handleResendCode}
          onChangeEmail={handleChangeEmail}
        />
      );
    }

    return (
      <RoadmapCompleted
        isSaving={!isSubmitted && !submitError}
        error={submitError}
        onRetry={submitRoadmap}
        onContinue={continueToSubscription}
      />
    );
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
            <img src={Logo} className="w-28.75 md:w-51" alt="Manascience" />
          </a>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase}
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
