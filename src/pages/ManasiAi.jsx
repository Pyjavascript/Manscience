import { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { FiClock, FiPlay, FiX } from "react-icons/fi";
import ai from "../assets/Ai/ai.svg";
import Logo from "../assets/Ai/LogoPill.svg";

import { supabase } from "../supabase";
import { ROADMAP_TRIGGER_PHRASES } from "../components/ManasiAi/constants";
import {
  generateSessionId,
  createUserMessage,
  withActiveCta,
  getRoadmapUrl,
  getAuthUrl,
  AI_PAGE_PATH,
  resolveAiReturnPath,
  historyToMessages,
} from "../components/ManasiAi/helpers";
import {
  postChatMessage,
  fetchChatHistory,
  fetchUserProfile,
} from "../components/ManasiAi/api";
import { useStableCallback } from "../components/ManasiAi/useStableCallback";
import ChatMessage from "../components/ManasiAi/ChatMessage";
import WelcomeScreen from "../components/ManasiAi/WelcomeScreen";
import ChatComposer from "../components/ManasiAi/ChatComposer";
import PageBackground from "../components/ManasiAi/PageBackground";
import HistoryPanel from "../components/ManasiAi/HistoryPanel";
import TutorialVideoModal from "../components/ManasiAi/TutorialVideoModal";
import ProfileInfoModal from "../components/ProfileInfoModal";

const CHAT_FADE_MASK =
  "linear-gradient(to bottom, transparent 0%, black 8%, black 88%, transparent 100%)";

// Shared by the greeting fade and the input moving between centre and bottom
const VIEW_TRANSITION = { duration: 0.45, ease: [0.22, 1, 0.36, 1] };

const HEADER_BUTTON_CLASS =
  "w-[30px] h-[30px] @min-[700px]:w-[40px] @min-[700px]:h-[40px] shrink-0 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.08)] text-[#68270B] hover:shadow-[0_2px_8px_rgba(0,0,0,0.12)] flex items-center justify-center transition-shadow duration-150 cursor-pointer";

const isSmallScreen = () => window.matchMedia("(max-width: 767px)").matches;

const ManasiAi = () => {
  const [searchParams] = useSearchParams();
  const [returnPath] = useState(() =>
    resolveAiReturnPath(searchParams.get("from")),
  );
  const [userInput, setUserInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(generateSessionId);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // History sidebar state: closed by default, opened from the header button
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [sessionsList, setSessionsList] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const scrollRef = useRef(null);
  // Session a pending reply belongs to, so switching chats mid-reply
  // doesn't drop the answer into the wrong conversation
  const activeSessionRef = useRef(sessionId);

  // ---------- Effects ----------

  // Auto-scroll only when new content appears, not on every state update
  useEffect(() => {
    const scrollTimer = requestAnimationFrame(() => {
      scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
    return () => cancelAnimationFrame(scrollTimer);
  }, [messages.length, sessionId]);

  // Track the logged-in user. onAuthStateChange fires straight away with
  // the stored session (no network call, so a slow or failed request can't
  // log the user out), then again on sign-in, sign-out or token refresh.
  // Signed-out users are sent to log in and always brought back to the
  // plain AI page (no query string, so it matches the auth redirect allow-list).
  useEffect(() => {
    let lastUserId;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      if (!uid) {
        window.location.replace(`${window.location.origin}${getAuthUrl(AI_PAGE_PATH)}`);
        return;
      }
      setAuthLoading(false);
      if (uid === lastUserId) return;
      lastUserId = uid;
      setCurrentUserId(uid);
      fetchHistoryRecords(uid);
      fetchUserProfile(session.user).then(setUserProfile);
    });
    return () => subscription.unsubscribe();
  }, []);

  // ---------- Session & history ----------

  function switchToSession(id, sessionMessages) {
    activeSessionRef.current = id;
    setSessionId(id);
    setMessages(sessionMessages);
    setIsLoading(false);
  }

  function startNewChatSession() {
    switchToSession(generateSessionId(), []);
  }

  async function fetchHistoryRecords(uid) {
    if (!uid) return;
    setHistoryLoading(true);
    const records = await fetchChatHistory(uid);
    if (records) setSessionsList(records);
    setHistoryLoading(false);
  }

  const openHistory = () => {
    setIsHistoryOpen(true);
    if (currentUserId) fetchHistoryRecords(currentUserId);
  };

  const closeHistoryOnSmallScreens = () => {
    if (isSmallScreen()) setIsHistoryOpen(false);
  };

  const handleSelectConversation = (record) => {
    switchToSession(record.session_id, historyToMessages(record));
    setUserInput("");
    closeHistoryOnSmallScreens();
  };

  const handleNewChat = () => {
    startNewChatSession();
    setUserInput("");
    closeHistoryOnSmallScreens();
  };

  const openProfile = () => setIsProfileOpen(true);
  const closeProfile = useStableCallback(() => setIsProfileOpen(false));

  // Keep the sidebar's name and avatar in step with profile edits
  const handleProfileUpdated = ({ name, avatarUrl }) =>
    setUserProfile((prev) => ({ ...prev, name, avatarUrl }));

  // The auth listener above sends the user to the login page once signed out
  const logout = () => supabase.auth.signOut();

  const closeTutorial = useStableCallback(() => setIsTutorialOpen(false));

  // Leave the AI and go back to the page it was opened from
  const closeAiPage = () => window.location.assign(returnPath);

  const addAssistantMessage = (content) =>
    setMessages((prev) => [...prev, { role: "assistant", content }]);

  // The roadmap lives on its own page and returns here when submitted
  const openRoadmapPage = () => {
    window.location.href = `${window.location.origin}${getRoadmapUrl()}`;
  };

  // ---------- Chat ----------

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? userInput).trim();
    if (!text || isLoading || authLoading) return;

    setUserInput("");

    if (ROADMAP_TRIGGER_PHRASES.includes(text)) {
      openRoadmapPage();
      return;
    }

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setIsLoading(true);
    const requestSessionId = sessionId;

    try {
      const data = await postChatMessage({
        message: text,
        sessionId: requestSessionId,
        userId: currentUserId,
      });
      if (activeSessionRef.current !== requestSessionId) {
        // The user switched chats while waiting; it's saved in history
        if (currentUserId) fetchHistoryRecords(currentUserId);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer ?? "Sorry, I couldn't get a response.",
          cta: data.cta ?? null,
          responseId: data.response_id ?? null,
        },
      ]);

      if (currentUserId) fetchHistoryRecords(currentUserId);
    } catch (error) {
      console.error("Error:", error);
      if (activeSessionRef.current === requestSessionId) {
        addAssistantMessage("Something went wrong.");
      }
    } finally {
      if (activeSessionRef.current === requestSessionId) setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ---------- Message handlers (stable so ChatMessage stays memoized) ----------

  const onLinkCtaClick = useStableCallback((index, label, url) => {
    setMessages((prev) => [
      ...withActiveCta(prev, index, label),
      createUserMessage(label),
    ]);
    window.open(url, "_blank", "noopener,noreferrer");
  });

  const onRoadmapCtaClick = useStableCallback(openRoadmapPage);

  // ---------- Render ----------

  // Nothing to show until we know the user is signed in
  if (!currentUserId) return null;

  const hasConversation = messages.length > 0;

  const renderMainContent = () => {
    if (!hasConversation) {
      return (
        <motion.div
          key="welcome"
          initial={{ opacity: 0, transform: "translateY(-16px)" }}
          animate={{ opacity: 1, transform: "translateY(0px)" }}
          exit={{ opacity: 0, transform: "translateY(-16px)" }}
          transition={VIEW_TRANSITION}
          className="mt-auto shrink-0"
        >
          <WelcomeScreen />
        </motion.div>
      );
    }

    return (
      <motion.main
        key="chat"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, delay: 0.1 }}
        style={{ WebkitMaskImage: CHAT_FADE_MASK, maskImage: CHAT_FADE_MASK }}
        className="flex-1 @min-[700px]:w-150 overflow-y-auto flex flex-col gap-6 max-w-2xl w-full mx-auto px-3.5 pt-6 pb-4 mainBox will-change-transform transform-gpu"
      >
        {messages.map((msg, index) => (
          <ChatMessage
            key={`${sessionId}-${index}`}
            msg={msg}
            index={index}
            sessionId={sessionId}
            onLinkCtaClick={onLinkCtaClick}
            onRoadmapCtaClick={onRoadmapCtaClick}
          />
        ))}

        {isLoading && (
          <motion.div
            initial={{ opacity: 0, transform: "translateY(10px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col items-start gap-2 max-w-[85%]"
          >
            <img src={ai} alt="Manasi" className="w-6 h-6 animate-pulse" />
            <p className="text-white/80 text-[14px] italic">Thinking...</p>
          </motion.div>
        )}
        <div ref={scrollRef} />
      </motion.main>
    );
  };

  return (
    <div className="flex h-dvh w-full text-white select-none manrope overflow-hidden relative isolate">
      <PageBackground />

      <HistoryPanel
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        conversations={sessionsList}
        isLoading={authLoading || historyLoading}
        isSignedIn={!!currentUserId}
        activeSessionId={sessionId}
        onSelect={handleSelectConversation}
        onNewChat={handleNewChat}
        user={userProfile}
        onOpenProfile={openProfile}
        onLogout={logout}
      />

      {/* Header sizes are in px so Webflow's 14px/16px <html> font-size
          doesn't rescale them the way it rescales Tailwind's rem values */}
      <div className="@container flex-1 min-w-0 flex flex-col pt-[24px] md:pt-[40px]">
        <div className="flex-1 flex flex-col min-h-0 relative">
          {/* Floats over the greeting so it stays centred, but takes up space
              once a chat starts so messages begin below the header */}
          <div
            className={`pl-[20px] @min-[700px]:pl-[44px] pb-[8px] z-10 ${
              hasConversation ? "" : "@min-[700px]:absolute"
            }`}
          >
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
                className="w-[146px] @min-[700px]:w-[150px] lg:w-[150px] xl:w-[170px] short-landscape:w-[146px] h-auto"
                alt="Manascience"
              />
            </a>
          </div>

          {/* Offset so the buttons (30px mobile, 40px desktop) are centred on
              the logo's height (logo is 204x29, so height = width * 29/204) */}
          <div className="absolute -top-[5px] min-[390px]:-top-[4px] @min-[700px]:-top-[6px] right-[20px] @min-[700px]:right-[44px] z-20 flex items-center gap-[8px]">
            <button
              onClick={() => setIsTutorialOpen(true)}
              aria-label="How to use Manasi AI"
              title="How to use"
              className={HEADER_BUTTON_CLASS}
            >
              {/* Nudged right so the triangle looks optically centred */}
              <FiPlay className="w-[12px] h-[12px] @min-[700px]:w-[16px] @min-[700px]:h-[16px] translate-x-px" />
            </button>
            <button
              onClick={isHistoryOpen ? () => setIsHistoryOpen(false) : openHistory}
              aria-label="Chat history"
              title="History"
              className={HEADER_BUTTON_CLASS}
            >
              <FiClock className="w-[13px] h-[13px] @min-[700px]:w-[17px] @min-[700px]:h-[17px]" />
            </button>
            <button
              onClick={closeAiPage}
              aria-label="Close Manasi AI"
              title="Close"
              className={HEADER_BUTTON_CLASS}
            >
              <FiX className="w-[14px] h-[14px] @min-[700px]:w-[18px] @min-[700px]:h-[18px]" />
            </button>
          </div>

          {/* popLayout takes the outgoing view out of the flow straight away,
              so the input can glide to its new spot while it fades */}
          <AnimatePresence mode="popLayout" initial={false}>
            {renderMainContent()}
          </AnimatePresence>

          <motion.div layout="position" transition={VIEW_TRANSITION} className="shrink-0">
            <ChatComposer
              showInput
              userInput={userInput}
              onInputChange={setUserInput}
              onKeyDown={handleKeyDown}
              onSend={sendMessage}
              inputDisabled={false}
              sendDisabled={isLoading || !userInput.trim()}
            />
          </motion.div>

          {/* Pairs with the greeting's mt-auto so the greeting and input are
              centred together */}
          {!hasConversation && <div className="mb-auto" />}
        </div>
      </div>

      <TutorialVideoModal
        isOpen={isTutorialOpen}
        onClose={closeTutorial}
      />

      {isProfileOpen && (
        <ProfileInfoModal
          onClose={closeProfile}
          onLogout={logout}
          onProfileUpdated={handleProfileUpdated}
        />
      )}
    </div>
  );
};

export default ManasiAi;
