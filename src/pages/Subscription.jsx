import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import PlanPicker from "../components/PlanPicker";
import { fetchRoadmapSession } from "../components/ManasiAi/api";
import { linkGuestRoadmaps } from "../components/ManasiAi/linkGuestRoadmaps";
import {
  getCompletedRoadmapSessionId,
  getCompletedRoadmapEmail,
} from "../components/ManasiAi/roadmapSession";

// Session id of the roadmap just submitted: ?roadmap= from the redirect,
// else the one this browser last completed
const getRoadmapSessionId = () =>
  new URLSearchParams(window.location.search).get("roadmap") ||
  getCompletedRoadmapSessionId();

export default function Subscription() {
  const [subscription, setSubscription] = useState(null);
  // The user's completed roadmap session, when they arrive from the roadmap
  const [roadmapSession, setRoadmapSession] = useState(null);
  // Not signed in, just finished a roadmap: the email it was saved to
  const [guestRoadmapEmail, setGuestRoadmapEmail] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSubscription() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setGuestRoadmapEmail(getRoadmapSessionId() ? getCompletedRoadmapEmail() : null);
        setLoading(false);
        return;
      }

      // Attach guest roadmaps saved under this account's email first, so the
      // one just submitted is readable below. Only the quick attach step is
      // waited for; copying into the account carries on in the background.
      await linkGuestRoadmaps(user).catch((err) =>
        console.error("Failed to add roadmaps to account:", err),
      );

      const roadmapSessionId = getRoadmapSessionId();
      const [{ data }, roadmap] = await Promise.all([
        supabase
          .from("subscriptions")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle(),
        // Only the user's own sessions are readable, so a wrong id finds nothing
        roadmapSessionId
          ? fetchRoadmapSession(roadmapSessionId).catch((err) => {
              console.error("Roadmap session lookup failure:", err);
              return null;
            })
          : null,
      ]);

      setSubscription(data);
      setRoadmapSession(roadmap?.status === "completed" ? roadmap : null);
      setLoading(false);
    }

    loadSubscription();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center font-mono bg-[#FAF4E8] text-[#B77145]">
        Loading options...
      </div>
    );
  }

  return (
    <main className="min-h-screen py-10 px-4 flex flex-col items-center justify-start text-[#B77145] font-sans selection:bg-[#B77145]/20 manrope">
      {/* Title */}
      <div className="flex justify-center items-center">
        <h1 className="text-[32px] md:text-[54px] font-normal leading-[1.2] tracking-[-4%] text-center mb-7.5 max-w-[60%]">
          Find Your Perfect Plan
        </h1>
      </div>

    

     

      <PlanPicker activePlanId={subscription?.plan} />
    </main>
  );
}
