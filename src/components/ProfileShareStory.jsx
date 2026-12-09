import { useState } from "react";
import { supabase } from "../supabase";
import users from "../assets/share.svg";
import upload from "../assets/profile/upload.svg";
import uploadBg from "../assets/profile/uploadBg.svg";

// "Share Your Story" steps for the profile pop-up. Same submissions as the
// profile page: a text review or a video, saved to community_hub as pending
// so they go to the dashboard for approval.

export const ShareChoice = ({ onReview, onVideo }) => (
  <div className="bg-white rounded-[24px] md:rounded-[30px] p-[20px] md:p-[28px] flex flex-col items-center text-center gap-[20px] md:gap-[24px]">
    <img
      src={users}
      alt="Community Members"
      className="w-[112px] md:w-[160px] h-auto object-contain"
    />
    <p className="text-[13px] md:text-[15px] leading-[140%] text-[#B77145] max-w-[360px]">
      Your story can help other individuals and families feel informed,
      supported, and hopeful throughout their own journey.
    </p>
    <div className="w-full flex flex-col gap-[12px] text-[14px] md:text-[15px]">
      <button
        type="button"
        onClick={onReview}
        className="w-full h-[48px] md:h-[52px] rounded-full bg-[#FAF4E8] text-[#B77145] font-semibold hover:bg-[#F3E7D3] transition-colors cursor-pointer"
      >
        Write a review
      </button>
      <button
        type="button"
        onClick={onVideo}
        className="w-full h-[48px] md:h-[52px] rounded-full bg-[#B77145] text-white font-semibold hover:opacity-90 transition cursor-pointer"
      >
        Record a video
      </button>
    </div>
  </div>
);

export const ShareReview = ({ user, displayName, onDone }) => {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError("");
    setSending(true);
    try {
      const { error: dbError } = await supabase.from("community_hub").insert([
        {
          user_id: user?.id || null,
          username: displayName,
          content: text.trim(),
          header: "Member Story",
          status: "pending",
        },
      ]);
      if (dbError) throw dbError;
      alert("Your review has been submitted for approval!");
      onDone();
    } catch (err) {
      setError(`Submission failed: ${err.message}`);
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-[24px] md:rounded-[30px] p-[20px] md:p-[28px] flex flex-col gap-[20px]"
    >
      <p className="text-[13px] md:text-[14px] leading-[140%] text-[#B77145]">
        Tell us about your ManaScience experience and how it has supported your
        journey.
      </p>
      <textarea
        rows={6}
        required
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Write your feedback here..."
        className="w-full min-h-[140px] bg-[#FAF4E8] rounded-[20px] p-[16px] md:p-[20px] text-[14px] md:text-[15px] text-[#5F2305] placeholder:text-[#B77145]/50 border border-transparent focus:border-[#B77145] focus:outline-none resize-none"
      />
      {error && <p className="text-[13px] text-red-600 font-medium">{error}</p>}
      <button
        type="submit"
        disabled={sending || !text.trim()}
        className="w-full h-[48px] md:h-[52px] rounded-full bg-[#B77145] text-white text-[14px] md:text-[15px] font-semibold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
      >
        {sending ? "Sharing..." : "Share"}
      </button>
    </form>
  );
};

export const ShareVideo = ({ user, displayName, onDone }) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const filePath = `community_videos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("community_videos")
        .upload(filePath, file, { cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;

      const videoUrl = supabase.storage
        .from("community_videos")
        .getPublicUrl(filePath).data.publicUrl;

      const { error: dbError } = await supabase.from("community_hub").insert([
        {
          user_id: user?.id || null,
          username: displayName,
          video_url: videoUrl,
          content: "",
          header: "Video Story",
          status: "pending",
        },
      ]);
      if (dbError) throw dbError;

      alert("Your video story has been submitted for approval!");
      onDone();
    } catch (err) {
      setError(`Video submission failed: ${err.message}`);
      e.target.value = "";
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-white rounded-[24px] md:rounded-[30px] p-[20px] md:p-[28px] flex flex-col gap-[20px]">
      <p className="text-[13px] md:text-[14px] leading-[140%] text-[#B77145]">
        Record a short video sharing your ManaScience experience and how it has
        supported your journey.
      </p>
      <div
        className="relative w-full h-[240px] md:h-[260px] rounded-[24px] overflow-hidden flex flex-col justify-between p-[20px] bg-cover bg-center"
        style={{ backgroundImage: `url(${uploadBg})` }}
      >
        <span className="self-start flex items-center px-[16px] h-[36px] md:h-[44px] rounded-full text-[13px] md:text-[14px] font-semibold text-[#B77145] bg-white shadow-sm">
          {uploading ? "Uploading..." : "Not Recording"}
        </span>
        <label
          aria-label="Upload a video"
          className={`self-end cursor-pointer bg-white w-[44px] h-[44px] md:w-[48px] md:h-[48px] rounded-full flex items-center justify-center hover:scale-105 transition-transform ${uploading ? "pointer-events-none opacity-50" : ""}`}
        >
          <input
            type="file"
            accept="video/*"
            capture="environment"
            disabled={uploading}
            onChange={handleFile}
            className="hidden"
          />
          <img src={upload} alt="" className="w-[20px] h-[20px]" />
        </label>
      </div>
      {error && <p className="text-[13px] text-red-600 font-medium">{error}</p>}
    </div>
  );
};
