
import { useState } from "react";
import { supabase } from "../supabase";
import { useSearchParams } from "react-router-dom";
import bg from "../assets/Ai/bg.svg";
import Logo from "../assets/form/LogoBrown.svg";
import google from "../assets/form/google.svg";
import hide from "../assets/form/hide.svg";
import show from "../assets/form/show.svg";

import or from "../assets/form/or.svg";

const DEFAULT_REDIRECT_PATH = "/ai";

// Same-site path from ?redirect=, so the link can't send users off-site
const toSafeRedirectPath = (value) => {
  if (!value) return DEFAULT_REDIRECT_PATH;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return DEFAULT_REDIRECT_PATH;
    return url.pathname + url.search + url.hash;
  } catch {
    return DEFAULT_REDIRECT_PATH;
  }
};

export default function Auth() {
  const [searchParams] = useSearchParams();
  // Where to land after signing in: the page that sent the user here
  // (e.g. Manasi AI), otherwise Manasi AI itself
  const redirectUrl = `${window.location.origin}${toSafeRedirectPath(
    searchParams.get("redirect"),
  )}`;
  // authMode can be: "login", "signup", or "forgot"
  const [authMode, setAuthMode] = useState("login");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resending, setResending] = useState(false);

  // Field-specific error messages
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const maskEmail = (str) => {
    if (!str || !str.includes("@")) return str;
    const [local, domain] = str.split("@");
    const maskedLocal =
      local.length > 2
        ? local[0] + "*".repeat(local.length - 2) + local[local.length - 1]
        : local;
    return `${maskedLocal}@${domain}`;
  };

  const resetErrors = () => {
    setEmailError("");
    setPasswordError("");
  };

  async function signup() {
    resetErrors();

    if (password.length < 8) {
      setPasswordError("Minimum 8 Characters Required");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name },
        emailRedirectTo: redirectUrl,
      },
    });

    if (error) {
      if (error.message.toLowerCase().includes("email")) {
        setEmailError(error.message);
      } else if (error.message.toLowerCase().includes("password")) {
        setPasswordError(error.message);
      } else {
        setEmailError(error.message);
      }
      return;
    }

    // Supabase reports success but sends no email when the address already
    // has an account (e.g. from Google sign-in); it returns no identities then
    if (data.user && data.user.identities?.length === 0) {
      setAuthMode("login");
      setEmailError(
        "This email already has an account.",
      );
      return;
    }

    if (data.user && !data.session) {
      setIsSubmitted(true);
    } else {
      // navigate("/profile");
      window.location.href = redirectUrl;
    }
  }

  async function login() {
    resetErrors();

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes("invalid login credentials")) {
        // Accounts made with Google have no password until one is set
        const message =
          "Invalid email or password. If you signed up with Google, use Continue with Google.";
        setEmailError(message);
        setPasswordError(message);
      } else {
        setPasswordError(error.message);
      }
      return;
    }

    // navigate("/profile");
    window.location.href = redirectUrl;
  }

  async function handleForgotPassword(e) {
    e?.preventDefault();
    resetErrors();

    if (!email) {
      setEmailError("Please enter your email address");
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      setEmailError(error.message);
    } else {
      alert("Password reset link sent to your email!");
      setAuthMode("login");
    }
  }

  async function resendVerificationEmail() {
    setResending(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email,
      options: {
        emailRedirectTo: redirectUrl,
      },
    });

    setResending(false);
    if (error) {
      alert(error.message);
    } else {
      alert("Verification link resent successfully!");
    }
  }

  async function googleLogin() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectUrl,
      },
    });
  }

  return (
    <main
      className="flex justify-center items-center min-h-dvh w-full text-black manrope bg-cover bg-center bg-no-repeat p-4 md:p-4"
      style={{ backgroundImage: `url("${bg}")` }}
    >
      {/* Outer White Card */}
      <section className="bg-white min-h-[600px] py-[20px] px-[15px] md:w-[890px] md:h-[600px] rounded-[30px] md:rounded-[40px] flex flex-col md:flex-row justify-between items-center p-[12px] md:p-[15px] gap-3 md:gap-0">
        {/* Mobile Top Branding / Desktop Left Side Branding */}
        <div className="w-full md:flex-1 h-auto md:h-full flex flex-col justify-between p-2 md:p-8">
          <div className="w-fit cursor-pointer" onClick={() => {
             window.location.href = `${window.location.origin}/`
          }}>
            <img src={Logo} alt="Manascience" className="h-6 md:h-auto" />
          </div>
          <div className="hidden md:flex flex-col gap-[20px]">
            <p className="text-[15px] text-[#68270B] font-normal">
              Begin your journey
            </p>
            <h1 className="text-[24px] md:text-[16px] lg:text-[24px] font-medium text-[#68270B] tracking-[-2%]">
              Discover your brain. <br />
              Unlock your potential.
            </h1>
          </div>
        </div>

        {/* Right Side Inner Beige Card */}
        <div className="w-full md:w-[500px] md:h-[570px] bg-[#FAF4E8] rounded-[30px] md:rounded-[40px] p-5 md:px-10 flex flex-col justify-between">
          {isSubmitted ? (
            /* VERIFY EMAIL VIEW */
            <div className="flex flex-col justify-between h-full">
              <div className="flex flex-col gap-[12px] md:gap-[20px]">
                <h1 className="text-[20px] md:text-[28px] font-semibold md:font-medium text-[#68270B]">
                  Verify your Email
                </h1>
                <p className="text-[13px] md:text-[16px] font-normal text-[#68270B] leading-relaxed">
                  A verification email has been sent to{" "}
                  <span className="font-semibold">{maskEmail(email)}</span>.
                  Click the link to activate your account.
                </p>
                <p className="text-[12px] md:text-[14px] font-normal text-[#68270B]">
                  Not the Correct Email?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setIsSubmitted(false);
                      resetErrors();
                    }}
                    className="hover:underline cursor-pointer font-medium"
                  >
                    Change Email address
                  </button>
                </p>
              </div>

              <div className="flex flex-col gap-[10px] mt-auto">
                <p className="text-[12px] md:text-[14px] font-normal text-[#68270B]">
                  Didn't receive the email?{" "}
                  <button
                    type="button"
                    onClick={resendVerificationEmail}
                    disabled={resending}
                    className="hover:underline cursor-pointer disabled:cursor-not-allowed font-medium"
                  >
                    {resending ? "Sending..." : "Resend Email"}
                  </button>
                </p>

                <button
                  onClick={resendVerificationEmail}
                  disabled={resending}
                  className="w-full h-[50px] md:h-[70px] bg-[#B77145] text-white font-medium rounded-[20px] md:rounded-[34px] text-[15px] md:text-[16px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 hover:scale-[1.02] transition-all"
                >
                  {resending ? "Resending..." : "Resend Email"}
                </button>
              </div>
            </div>
          ) : authMode === "forgot" ? (
            /* FORGOT PASSWORD VIEW (Matches Figma) */
            <div className="flex flex-col justify-between h-full">
              <div className="flex flex-col gap-[6px] md:gap-[8px]">
                <h1 className="text-[18px] md:text-[28px] font-semibold md:font-medium text-[#68270B]">
                  Forgot password?
                </h1>
                <p className="text-[13px] md:text-[16px] font-normal text-[#68270B] leading-snug">
                  Don't worry! It happens. Please enter the email associated
                  with your account.
                </p>
              </div>

              {/* Email Input */}
              <div>
                <div>
                  <label className="block text-[14px] md:text-[16px] font-normal text-[#68270B] poppin">
                    Email address
                  </label>
                  <input
                    type="email"
                    placeholder="example@example.com"
                    className={`w-full poppin h-[50px] md:h-[60px] bg-white rounded-[20px] md:rounded-[34px] px-4 py-3 text-sm focus:outline-none transition-all ${
                      emailError
                        ? "border border-[#ED0000]"
                        : "border border-transparent"
                    }`}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailError("");
                    }}
                  />
                </div>
              </div>

              {/* Action Section */}
              <div className="flex flex-col gap-[10px]">
                <p className="text-[13px] font-normal text-[#68270B]">
                  Remember password?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      resetErrors();
                    }}
                    className="underline cursor-pointer font-medium"
                  >
                    Log in
                  </button>
                </p>

                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={!email}
                  className="w-full h-[50px] md:h-[70px] bg-[#B77145] text-white font-medium rounded-[20px] md:rounded-[34px] text-[16px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Send Code
                </button>
              </div>
            </div>
          ) : (
            /* REGULAR LOGIN / SIGNUP VIEW */
            <div className="flex flex-col gap-[15px] md:gap-[20px] h-full justify-between">
              <div className="flex flex-col gap-[6px] md:gap-[8px]">
                <h1 className="text-[18px] md:text-[28px] font-semibold md:font-medium text-[#68270B]">
                  {authMode === "login" ? "Welcome Back!" : "Create Account"}
                </h1>
                <p className="text-[14px] md:text-[16px] font-normal text-[#68270B]">
                  {authMode === "login"
                    ? "New here? "
                    : "Already have an account? "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "signup" : "login");
                      resetErrors();
                    }}
                    className="text-[14px] md:text-[16px] font-normal text-[#2e1004] hover:underline cursor-pointer"
                  >
                    {authMode === "login" ? "Create a free account" : "Login"}
                  </button>
                </p>
              </div>

              {/* Form Fields */}
              <div className="space-y-3 md:space-y-4">
                <div className="flex flex-col gap-[12px] md:gap-[15px]">
                  {authMode === "signup" && (
                    <div>
                      <label className="block text-[14px] md:text-[16px] font-normal text-[#68270B] poppin">
                        Name
                      </label>
                      <input
                        type="text"
                        placeholder="Enter your name"
                        className="poppin w-full h-[50px] md:h-[60px] bg-white border border-transparent rounded-[20px] md:rounded-[34px] px-4 py-3 text-sm focus:outline-none"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                  )}

                  {/* Email Field */}
                  <div>
                    <label className="block text-[14px] md:text-[16px] font-normal text-[#68270B] poppin">
                      Email address
                    </label>
                    <input
                      type="email"
                      placeholder="example@example.com"
                      className={`w-full poppin h-[50px] md:h-[60px] bg-white rounded-[20px] md:rounded-[34px] px-5 py-5 my-[5px] text-sm focus:outline-none transition-all ${
                        emailError
                          ? "border border-[#ED0000]"
                          : "border border-transparent"
                      }`}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailError("");
                      }}
                    />
                    {/* Skip when the password field already shows the same message */}
                    {emailError && emailError !== passwordError && (
                      <p className="text-[14px] font-normal text-[#ED0000] mt-[4px]">
                        {emailError}
                      </p>
                    )}
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex justify-between items-center">
                      <label className="block text-[14px] md:text-[16px] font-normal text-[#68270B] poppin">
                        Password
                      </label>
                      <div
                        className="flex justify-center items-center gap-[5px] cursor-pointer"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <img src={show} alt="show" /> : <img src={hide} alt="hide" />}
                        
                        <p className="hidden md:block text-[14px] md:text-[16px] font-normal text-[#68270B]">
                          {showPassword ? "Hide" : "Show"}
                        </p>
                      </div>
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      className={`poppin w-full h-[50px] md:h-[60px] bg-white rounded-[20px] md:rounded-[34px] px-5 py-5 my-[5px] text-sm focus:outline-none transition-all ${
                        passwordError
                          ? "border border-[#ED0000]"
                          : "border border-transparent"
                      }`}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError("");
                      }}
                    />
                    {passwordError ? (
                      <p className="text-[14px] font-normal text-[#ED0000] mt-[4px]">
                        {passwordError}
                      </p>
                    ) : authMode === "login" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("forgot");
                          resetErrors();
                        }}
                        className="text-[14px] font-normal text-[#68270B] mt-[4px] cursor-pointer hover:underline block text-left"
                      >
                        Forgot password?
                      </button>
                    ) : (
                      <p className="text-[14px] font-normal text-[#68270B] mt-[4px]">
                        Minimum length is 8 characters
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col">
                <button
                  onClick={authMode === "login" ? login : signup}
                  disabled={
                    authMode === "login"
                      ? !email || !password
                      : !name || !email || !password
                  }
                  className="w-full h-[50px] md:h-[70px] bg-[#B77145] text-white font-medium rounded-[20px] md:rounded-[34px] text-[16px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed hover:bg-[#A65827] hover:scale-[1.02] transition-all"
                >
                  {authMode === "login" ? "Login" : "Save & Continue"}
                </button>
                {authMode === "login" ? (
                  <>
                    <img src={or} alt="OR" className="my-1" />
                    <button
                      onClick={googleLogin}
                      className="w-full h-[50px] md:h-[70px] font-medium text-[16px] md:text-[18px] bg-white text-[#232323] rounded-[20px] md:rounded-[34px] flex justify-center items-center gap-[10px] cursor-pointer hover:scale-[1.02] transition-all"
                    >
                      <p>Continue with Google</p>
                      <img
                        src={google}
                        alt="google"
                        className="w-[20px] md:w-[24px] h-[20px] md:h-[24px]"
                      />
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Mobile Bottom Branding Section */}
        <div className="w-full flex md:hidden flex-col gap-[2px] px-3 pb-2 self-start">
          <p className="text-[12px] text-[#68270B] font-normal">
            Begin your journey
          </p>
          <h1 className="text-[15px] font-medium text-[#68270B] leading-snug">
            Discover your brain. <br />
            Unlock your potential.
          </h1>
        </div>
      </section>
    </main>
  );
}