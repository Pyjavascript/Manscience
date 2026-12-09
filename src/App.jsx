import { useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { supabase } from "./supabase";
import { linkGuestRoadmaps } from "./components/ManasiAi/linkGuestRoadmaps";

import Auth from "./pages/Auth";
import Subscription from "./pages/Subscription";
import Success from "./pages/Success";
import Cancel from "./pages/Cancel";
import Dashboard from "./pages/Dashboard";
import PractitionerForm from "./pages/PractitionerForm";
import ChatbotQuiz from "./pages/ChatbotQuiz";
import Chatbot from "./pages/Chatbot";
import Community from "./pages/Community";
import SmoothExpertSlider from './pages/SmoothExpertSlider'
import ManasiAi from "./pages/ManasiAi";
import ManasiRoadmap from "./pages/ManasiRoadmap";
import FAQSection from "./pages/FAQSection";
import SubscriptionInput from "./components/SubscriptionInput";
import TermsAndConditions from "./components/TermsAndConditions";
import PractitionerDashboard from "./pages/PractitionerDashboard";
import ResetPassword from "./pages/ResetPassword";
import CircleTimeline from "./components/CircleTimeline";
import ContactUs from "./pages/ContactUs";
import Profile from "./pages/Profile";
import ProfilePopup from "./components/ProfilePopup";

export default function App() {
  // Whenever someone is signed in, attach any roadmaps they saved as a guest
  // under the same (verified) email to their account
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session?.user || !["INITIAL_SESSION", "SIGNED_IN"].includes(event)) return;
      // Deferred: awaiting Supabase calls inside this callback can deadlock
      setTimeout(() => {
        linkGuestRoadmaps(session.user).catch((err) =>
          console.error("Failed to add roadmaps to account:", err),
        );
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SubscriptionInput />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/subscription" element={<Subscription />} />
        <Route
          path="*"
          element={<h1 className="text-center mt-20">404 Not Found</h1>}
        />
        <Route path="/success" element={<Success />} />
        <Route path="/cancel" element={<Cancel />} />
        <Route path="/admin" element={<Dashboard/>}/>
        <Route path="/practitioner-form" element={<PractitionerForm/>}/>
        <Route path="/chatbot-quiz" element={<ChatbotQuiz/>}/>
        <Route path="/chatbot" element={<Chatbot/>}/>
        <Route path="/community-hub" element={<Community/>}/>
        <Route path="/slider" element={<SmoothExpertSlider/>}/>
        <Route path="/ai" element={<ManasiAi/>}/>
        <Route path="/roadmap" element={<ManasiRoadmap/>}/>
        <Route path="/post/mnri" element={<FAQSection/>}/>
        <Route path="/legals" element={<TermsAndConditions/>}/>
        <Route path="/practitioner-dashboard" element={<PractitionerDashboard/>}/>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/timeline" element={<CircleTimeline />} />
        <Route path="/contact-us" element={<ContactUs />} />
        <Route path="/profile" element={<Profile />} />
        {/* Test page for the Webflow profile pop-up: the button mimics the navbar icon */}
        <Route
          path="/profile-popup"
          element={
            <div className="min-h-[200vh] p-[40px] bg-[#FAF4EB]">
              <button
                type="button"
                data-open-profile
                className="h-[44px] px-[20px] rounded-full bg-[#B77145] text-white font-semibold cursor-pointer"
              >
                Open profile/ai
              </button>
              <ProfilePopup />
            </div>
          }
        />

      </Routes>
    </BrowserRouter>
  );
}
