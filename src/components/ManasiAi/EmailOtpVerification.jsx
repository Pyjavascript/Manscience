import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import StepHeading from "./StepHeading";
import StepNav from "./StepNav";
import { describeOtpError } from "./api";
import { OTP_LENGTH, OTP_MAX_ATTEMPTS, OTP_RESEND_SECONDS } from "./constants";

// Seconds left until `until` (a ms timestamp), ticking once a second
const useSecondsLeft = (until) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
};

// Shows a@b.com as a•••@b.com so the screen confirms the address without
// putting it in full on screen
const maskEmail = (email) => {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${visible}${"•".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
};

// Asks for the code emailed to `email`. The code is checked by Supabase via
// onVerify; this screen only collects it. Handles wrong and expired codes,
// a resend countdown and a cap on wrong attempts per code. The code is
// emailed in the background while this shows; `sendMessage` reports a
// problem with that send (the parent clears it on resend or verify).
// Laid out like DemographicsQuestionnaire, so it reads as its next step.
const EmailOtpVerification = ({
  email,
  sentAt,
  sendMessage = "",
  onVerify,
  onResend,
  onChangeEmail,
}) => {
  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [localError, setError] = useState("");
  const error = localError || sendMessage;
  const [notice, setNotice] = useState("");
  const [attempts, setAttempts] = useState(0);
  // Server-imposed wait, when Supabase says to hold off longer than usual
  const [serverWaitUntil, setServerWaitUntil] = useState(null);
  const inputRef = useRef(null);

  const resendAt = Math.max(
    sentAt ? sentAt + OTP_RESEND_SECONDS * 1000 : 0,
    serverWaitUntil ?? 0,
  );
  const resendIn = useSecondsLeft(resendAt);
  const tooManyAttempts = attempts >= OTP_MAX_ATTEMPTS;
  const canVerify =
    code.length === OTP_LENGTH && !isVerifying && !tooManyAttempts;

  const verify = async (value) => {
    if (value.length !== OTP_LENGTH || isVerifying || tooManyAttempts) return;
    setIsVerifying(true);
    setError("");
    setNotice("");
    try {
      await onVerify(value);
      // The parent moves on to the plan screen
    } catch (err) {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setError(
        nextAttempts >= OTP_MAX_ATTEMPTS
          ? "Too many incorrect attempts. Please send a new code."
          : describeOtpError(err).message,
      );
      setCode("");
      setIsVerifying(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH);
    setCode(digits);
    if (error && !tooManyAttempts) setError("");
    // Check as soon as the full code is typed or pasted
    if (digits.length === OTP_LENGTH) verify(digits);
  };

  const resend = async () => {
    if (resendIn > 0 || isResending) return;
    setIsResending(true);
    setError("");
    setNotice("");
    try {
      await onResend();
      setAttempts(0);
      setCode("");
      setServerWaitUntil(null);
      setNotice("A new code is on its way.");
      inputRef.current?.focus();
    } catch (err) {
      const { message, waitSeconds } = describeOtpError(err);
      if (waitSeconds) setServerWaitUntil(Date.now() + waitSeconds * 1000);
      setError(message);
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    verify(code);
  };

  return (
    <main className="flex-1 min-h-0 flex flex-col w-full">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex-1 min-h-0 flex flex-col w-full"
      >
        <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col w-full px-[16px]">
          <motion.div
            initial={{ opacity: 0, transform: "translateY(16px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center w-full gap-[clamp(20px,4dvh,30px)] pt-[max(12px,calc(40dvh-200px))] md:pt-[max(12px,calc(40dvh-222px))] pb-[12px]"
          >
            <StepHeading
              eyebrow="Verify your email"
              title={["Enter the code we", "emailed you"]}
              hint={[
                `We sent a ${OTP_LENGTH}-digit code to ${maskEmail(email)}.`,
                "It may take a minute, so check your spam folder too.",
              ]}
            />

            <div className="w-full max-w-[420px] flex flex-col items-center gap-[10px]">
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={OTP_LENGTH}
                value={code}
                onChange={handleChange}
                disabled={isVerifying || tooManyAttempts}
                aria-label="Verification code"
                aria-invalid={!!error}
                aria-describedby="otp-status"
                placeholder={"•".repeat(OTP_LENGTH)}
                autoFocus
                className={`w-full h-[70px] md:h-[80px] px-[20px] md:px-[30px] rounded-[24px] lg:rounded-[30px] bg-[#FAF4E8] text-center text-[22px] tracking-[0.5em] indent-[0.5em] font-semibold tabular-nums text-[#68270B] placeholder:text-[#B77145]/60 outline-none manrope disabled:opacity-70 ${
                  error ? "ring-1 ring-red-400" : ""
                }`}
              />

              <button
                type="button"
                onClick={resend}
                disabled={resendIn > 0 || isResending || isVerifying}
                className="h-[44px] px-[12px] text-white text-[13px] md:text-[14px] font-medium underline underline-offset-4 decoration-white/40 tabular-nums transition-opacity duration-200 enabled:cursor-pointer enabled:hover:opacity-80 disabled:no-underline disabled:cursor-not-allowed"
              >
                {isResending
                  ? "Sending"
                  : resendIn > 0
                    ? `Resend in ${resendIn}s`
                    : "Resend code"}
              </button>

              <p
                id="otp-status"
                role={error ? "alert" : "status"}
                className="min-h-[18px] px-[20px] text-[12px] md:text-[13px] font-medium text-center text-white manrope"
              >
                {error || notice}
              </p>
            </div>
          </motion.div>
        </div>

        <StepNav
          onBack={onChangeEmail}
          backLabel="Change email"
          backDisabled={isVerifying}
          nextLabel={isVerifying ? "Verifying" : "Verify"}
          nextDisabled={!canVerify}
        />
      </form>
    </main>
  );
};

export default EmailOtpVerification;
