import { useState, useEffect, useMemo } from "react";
import {
  FaKey,
  FaUserMd,
  FaCheck,
  FaTimes,
  FaGlobe,
  FaBlog,
  FaUsers,
  FaEye,
  FaEyeSlash,
  FaSync,
  FaBrain,
  FaBookMedical,
  FaHandHoldingMedical,
  FaBookOpen,
  FaRegNewspaper,
  FaCrown,
  FaUserMinus,
  FaTrash,
  FaComments,
  FaPlus,
  FaEdit,
  FaDownload,
} from "react-icons/fa";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { supabase } from "../supabase";
import {
  ROADMAP_RESULTS_TABLE,
  normalizeRoadmapResult,
} from "../components/ManasiAi/helpers";
import logo from "../assets/form/LogoBrown.svg";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { FaFilePdf, FaClipboardList } from "react-icons/fa";

import CmsItemFormModal from "../components/cms/CmsItemFormModal";
import CmsItemViewModal from "../components/cms/CmsItemViewModal";
import BlogFiltersPanel from "../components/cms/BlogFiltersPanel";
import CelebritiesPanel, {
  celebritiesForCondition,
} from "../components/cms/CelebritiesPanel";
import {
  BLOG_COLLECTION_ID,
  BLOG_FILTER_COLLECTION_ID,
  BLOG_FILTER_FALLBACK_FIELDS,
  BLOG_GRADIENT_FIELD,
  BLOG_SECTIONS,
  BLOG_STYLE_COLLECTION_ID,
  BLOG_VIEW_HEADER,
  CELEBRITY_COLLECTION_ID,
  CONDITION_COLLECTION_ID,
  CONDITION_SECTIONS,
  CONDITION_VIEW_HEADER,
  THERAPY_CATEGORY_COLLECTION_ID,
  THERAPY_COLLECTION_ID,
  THERAPY_SECTIONS,
  THERAPY_VIEW_HEADER,
} from "../components/cms/cmsCollections";
import {
  BulkActionBar,
  SelectAllCheckbox,
  SelectCheckbox,
  SelectModeButton,
} from "../components/BulkSelect";
import { useSelection } from "../components/useSelection";
import {
  deleteCmsItem,
  deleteCmsItems,
  describeBulkDelete,
  describeUnpublish,
  fetchCmsItems,
  fetchCmsItemsWithLiveStatus,
  fetchCmsSchema,
  publishCmsItems,
  saveCmsItem,
  unpublishCmsItems,
} from "../components/cms/cmsApi";
import {
  fieldsFromSchema,
  hasUnpublishedChanges,
  isFieldEdited,
  isItemLive,
  referenceCollections,
  toFormState,
  uniqueSlug,
} from "../components/cms/cmsFields";

const CONDITION_FIELDS = CONDITION_SECTIONS.flatMap((section) => section.fields);
const THERAPY_FIELDS = THERAPY_SECTIONS.flatMap((section) => section.fields);
const BLOG_FIELDS = BLOG_SECTIONS.flatMap((section) => section.fields);
const BLOG_STYLE_FIELD = BLOG_FIELDS.find((field) => field.key === "cta-image");

// Item id -> trimmed name, for showing Reference field values
const labelsById = (items) =>
  new Map(items.map((item) => [item.id, String(item.fieldData?.name ?? "").trim() || item.id]));

const Dashboard = () => {
  // System Metrics & Global States
  const [totalUsers, setTotalUsers] = useState("...");
  const [therapyCount, setTherapyCount] = useState(0);
  const [blogCount, setBlogCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Subscriptions Table States (Overview Tab)
  const [subscriptions, setSubscriptions] = useState([]);

  // User Management Main States
  const [allUsersList, setAllUsersList] = useState([]);
  const [userManagementLoading, setUserManagementLoading] = useState(false);
  const [userFilter, setUserFilter] = useState("all"); // "all" | "subscribed" | "unsubscribed"
  const [selectedUser, setSelectedUser] = useState(null);

  // Practitioners Sub-tab States
  const [practitioners, setPractitioners] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [liveCount, setLiveCount] = useState(0);
  const [practitionersLoading, setPractitionersLoading] = useState(false);
  const [actionProcessingId, setActionProcessingId] = useState(null);

  const [communityPosts, setCommunityPosts] = useState([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityFilter, setCommunityFilter] = useState("pending"); // "pending" | "approved"
  const [editingPost, setEditingPost] = useState(null); // Tracks post metadata details during updates
  const [isTestimonialModalOpen, setIsTestimonialModalOpen] = useState(false);
  // const [newTestimonialForm, setNewTestimonialForm] = useState({
  //   username: "",
  //   header: "",
  //   content: "",
  //   tag: "",
  // });
  const [newTestimonialForm, setNewTestimonialForm] = useState({
    post_type: "text",
    username: "",
    header: "",
    content: "",
    tag_id: "",
    video_url: "",
    thumbnail_url: "",
  });

  const uploadVideoToSupabase = async (file) => {
    if (!file) return null;
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const filePath = `community_videos/${fileName}`;

      const { error } = await supabase.storage
        .from("community_videos")
        .upload(filePath, file, { cacheControl: "3600", upsert: false });

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from("community_videos")
        .getPublicUrl(filePath);

      return publicUrlData.publicUrl;
    } catch (err) {
      console.error("Video upload error:", err.message);
      alert(`Video upload failed: ${err.message}`);
      return null;
    }
  };

  const uploadThumbnailToSupabase = async (file) => {
    if (!file) return null;
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
      const filePath = `community_thumbnails/${fileName}`;

      const { error } = await supabase.storage
        .from("community_videos")
        .upload(filePath, file, { cacheControl: "3600", upsert: false });

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from("community_videos")
        .getPublicUrl(filePath);

      return publicUrlData.publicUrl;
    } catch (err) {
      console.error("Thumbnail upload error:", err.message);
      alert(`Thumbnail upload failed: ${err.message}`);
      return null;
    }
  };

  // --- AI ROADMAP STORAGE STATES ---
  const [roadmapsList, setRoadmapsList] = useState([]);
  const [roadmapModalUser, setRoadmapModalUser] = useState(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [roadmapLoading, setRoadmapLoading] = useState(false);

  const [allLivePractitioners, setAllLivePractitioners] = useState([]);
  const [isAssigningId, setIsAssigningId] = useState(null);

  const fetchLivePractitionersList = async () => {
    try {
      const { data, error } = await supabase
        .from("practitioners")
        .select("id, name, specialization")
        .eq("status", "live")
        .order("name", { ascending: true });
      if (!error && data) setAllLivePractitioners(data);
    } catch (err) {
      console.error("Error reading live practitioners index:", err);
    }
  };

  const handleSendToPractitioner = async (
    roadmapId,
    userId,
    practitionerId,
  ) => {
    if (!practitionerId) {
      alert("Please select a practitioner target agent node first.");
      return;
    }
    try {
      setIsAssigningId(roadmapId);
      const { error } = await supabase
        .from("practitioner_roadmap_assignments")
        .insert([
          {
            practitioner_id: practitionerId,
            user_id: userId,
            roadmap_id: roadmapId,
          },
        ]);

      if (error) {
        if (error.message.includes("duplicate key")) {
          throw new Error(
            "This evaluation roadmap data has already been shared with this specific practitioner profile mapping.",
          );
        }
        throw error;
      }
      alert(
        "User roadmap metrics shared successfully with the selected practitioner's workspace portal ledger panel!",
      );
    } catch (err) {
      alert(`Transfer Rejected: ${err.message}`);
    } finally {
      setIsAssigningId(null);
    }
  };

  const getClassificationText = (code) => {
    if (code === "ND") return "Neurodivergent";
    if (code === "NT") return "Neurotypical";
    return code || "Neurotypical";
  };

  const generateRoadmapPdf = (user, roadmapData) => {
    const doc = new jsPDF();

    // Header Accent Banner Configuration
    doc.setFillColor(183, 113, 69); // #B77145 ManaScience brand
    doc.rect(0, 0, 210, 40, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(255, 255, 255);
    doc.text("COGNITIVE PROFILE ROADMAP", 15, 26);

    // User Details Block Area
    doc.setFontSize(12);
    doc.setTextColor(34, 34, 34);
    doc.text("USER DETAILS", 15, 52);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Full Account Name :  ${user?.name || "Anonymous Guest"}`, 15, 62);
    doc.text(`Registered Email   :  ${user?.email || "N/A"}`, 15, 70);

    const classificationLabel = getClassificationText(
      roadmapData?.classification,
    );
    doc.setFont("helvetica", "bold");
    doc.text(`Classification    :  ${classificationLabel}`, 15, 78);

    doc.setDrawColor(226, 232, 240);
    doc.line(15, 84, 195, 84);

    // Profile Summary Table (Domain & Severity only)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Profile Summary", 15, 94);

    const mappedDomainsArray = roadmapData?.mapped_domains || [];
    const tableRows = mappedDomainsArray.map((item) => [
      item.domain || "General Domain",
      item.severity || "Low",
    ]);

    autoTable(doc, {
      startY: 100,
      head: [["Assessment Domain", "Severity"]],
      body: tableRows,
      headStyles: { fillColor: [89, 50, 234], fontStyle: "bold" },
      bodyStyles: { font: "helvetica", fontSize: 10 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 15, right: 15 },
      theme: "striped",
    });

    // Recommendations Section (Clean List Format)
    let currentY = doc.lastAutoTable.finalY || 160;
    currentY += 14;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(34, 34, 34);
    doc.text("Recommendations:", 15, currentY);
    currentY += 8;

    const aggregatedTherapies = roadmapData?.aggregated_therapies || [];

    if (aggregatedTherapies.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(120, 120, 120);
      doc.text("• No recommendations listed", 18, currentY);
    } else {
      aggregatedTherapies.forEach((item) => {
        // Check for page overflow
        if (currentY > 270) {
          doc.addPage();
          currentY = 20;
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(34, 34, 34);
        doc.text(`• ${item.therapy || "N/A"}`, 18, currentY);
        currentY += 6;

        const domainsStr = Array.isArray(item.domains)
          ? item.domains.join(", ")
          : "N/A";
        const relevanceStr = Array.isArray(item.relevance)
          ? item.relevance.join(", ")
          : "N/A";

        // doc.setFont("helvetica", "normal");
        // doc.setFontSize(9);
        // doc.setTextColor(80, 80, 80);
        // doc.text(`   Target Domains: ${domainsStr}`, 22, currentY);
        // currentY += 5;
        // doc.text(`   Relevance: ${relevanceStr}`, 22, currentY);
        // currentY += 8;
      });
    }

    doc.save(`Roadmap_Report_${user?.name || "User"}.pdf`);
  };

  const emailRoadmapPdf = async (user, roadmapData) => {
    if (!user?.email) {
      alert("This profile lacks a valid destination email target.");
      return;
    }

    try {
      setIsSendingEmail(true);

      const doc = new jsPDF();

      doc.setFillColor(89, 50, 234);
      doc.rect(0, 0, 210, 40, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.setTextColor(255, 255, 255);
      doc.text("COGNITIVE PROFILE ROADMAP", 15, 26);

      doc.setFontSize(12);
      doc.setTextColor(34, 34, 34);
      doc.text("USER DETAILS", 15, 52);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(
        `Full Account Name :  ${user?.name || "Anonymous Guest"}`,
        15,
        62,
      );
      doc.text(`Registered Email   :  ${user?.email || "N/A"}`, 15, 70);

      const classificationLabel = getClassificationText(
        roadmapData?.classification,
      );
      doc.setFont("helvetica", "bold");
      doc.text(`Classification    :  ${classificationLabel}`, 15, 78);

      doc.setDrawColor(226, 232, 240);
      doc.line(15, 84, 195, 84);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Profile Summary", 15, 94);

      const mappedDomainsArray = roadmapData?.mapped_domains || [];
      const tableRows = mappedDomainsArray.map((item) => [
        item.domain || "General Domain",
        item.severity || "Low",
      ]);

      autoTable(doc, {
        startY: 100,
        head: [["Assessment Domain", "Severity"]],
        body: tableRows,
        headStyles: { fillColor: [89, 50, 234], fontStyle: "bold" },
        bodyStyles: { font: "helvetica", fontSize: 10 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 15, right: 15 },
        theme: "striped",
      });

      let currentY = doc.lastAutoTable.finalY || 160;
      currentY += 14;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(34, 34, 34);
      doc.text("Recommendations:", 15, currentY);
      currentY += 8;

      const aggregatedTherapies = roadmapData?.aggregated_therapies || [];

      if (aggregatedTherapies.length === 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(120, 120, 120);
        doc.text("• No recommendations listed", 18, currentY);
      } else {
        aggregatedTherapies.forEach((item) => {
          if (currentY > 270) {
            doc.addPage();
            currentY = 20;
          }

          doc.setFont("helvetica", "bold");
          doc.setFontSize(10);
          doc.setTextColor(34, 34, 34);
          doc.text(`• ${item.therapy || "N/A"}`, 18, currentY);
          currentY += 6;

          const domainsStr = Array.isArray(item.domains)
            ? item.domains.join(", ")
            : "N/A";
          const relevanceStr = Array.isArray(item.relevance)
            ? item.relevance.join(", ")
            : "N/A";

          // doc.setFont("helvetica", "normal");
          // doc.setFontSize(9);
          // doc.setTextColor(80, 80, 80);
          // doc.text(`   Target Domains: ${domainsStr}`, 22, currentY);
          // currentY += 5;
          // doc.text(`   Relevance: ${relevanceStr}`, 22, currentY);
          // currentY += 8;
        });
      }

      const pdfBase64Raw = doc.output("datauristring");
      const base64Content = pdfBase64Raw.split(",")[1];

      const { data, error } = await supabase.functions.invoke(
        "send-roadmap-email",
        {
          method: "POST",
          body: {
            recipientEmail: user.email,
            recipientName: user.name || "Valued Member",
            pdfAttachment: base64Content,
            fileName: `Roadmap_Report_${user.name || "User"}.pdf`,
          },
        },
      );

      if (error) throw error;

      if (data?.success) {
        alert(`Roadmap layout successfully dispatched to ${user.email}!`);
      } else {
        throw new Error(
          data?.error || "Pipeline processed with unknown validation errors.",
        );
      }
    } catch (err) {
      console.error("Email workflow tracking error:", err);
      alert(`Failed mailing metrics sheet document: ${err.message}`);
    } finally {
      setIsSendingEmail(false);
    }
  };

  const fetchRoadmapsFromDb = async () => {
    try {
      setRoadmapLoading(true);
      const { data, error } = await supabase
        .from(ROADMAP_RESULTS_TABLE)
        .select("*")
        .order("updated_at", { ascending: false });

      if (error) throw error;
      setRoadmapsList((data || []).map(normalizeRoadmapResult));
    } catch (err) {
      console.error("Error gathering system roadmap parameters:", err.message);
    } finally {
      setRoadmapLoading(false);
    }
  };

  const [tagsList, setTagsList] = useState([]);
  const [newTagColor, setNewTagColor] = useState("#B77145");
  const [tagsLoading, setTagsLoading] = useState(false);
  const [newTagName, setNewConditionTagName] = useState("");
  // Id of the tag loaded into the tag form; null means the form creates a new tag
  const [editingTagId, setEditingTagId] = useState(null);
  const [tagSaving, setTagSaving] = useState(false);
  const [communitySubView, setCommunitySubTabFilter] = useState("posts"); // "posts" | "tags"
  // Which list a bulk delete is running on ("posts", "tags", "therapies", ...), or null
  const [bulkDeleting, setBulkDeleting] = useState(null);
  const fetchCommunityPosts = async () => {
    try {
      setCommunityLoading(true);
      const { data, error } = await supabase
        .from("community_hub")
        .select(
          `
        *,
        community_tags ( name, color )
      `,
        )
        .order("created_at", { ascending: false });

      if (error) throw error;
      setCommunityPosts(data || []);
    } catch (err) {
      console.error("Error collecting community node assets:", err.message);
    } finally {
      setCommunityLoading(false);
    }
  };

  const fetchCommunityTags = async () => {
    try {
      setTagsLoading(true);
      const { data, error } = await supabase
        .from("community_tags")
        .select("*")
        .order("name", { ascending: true });

      if (error) throw error;
      setTagsList(data || []);
    } catch (err) {
      console.error("Dynamic sync caught exception:", err.message);
    } finally {
      setTagsLoading(false);
    }
  };

  const resetTagForm = () => {
    setEditingTagId(null);
    setNewConditionTagName("");
    setNewTagColor("#B77145");
  };

  const openEditTag = (tag) => {
    setEditingTagId(tag.id);
    setNewConditionTagName(tag.name || "");
    setNewTagColor(tag.color || "#B77145");
    // On narrow screens the form sits above the table, possibly off screen
    document
      .getElementById("community-tag-form")
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // Creates a tag, or saves the one loaded by openEditTag
  const handleSubmitTag = async (e) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    const values = { name: newTagName.trim(), color: newTagColor };
    try {
      setTagSaving(true);
      const { error } = editingTagId
        ? await supabase
            .from("community_tags")
            .update(values)
            .eq("id", editingTagId)
        : await supabase.from("community_tags").insert([values]);

      if (error) throw error;
      alert(editingTagId ? "Tag updated." : "New tag added successfully!");
      resetTagForm();
      fetchCommunityTags();
      // Posts show the tag's name and colour, so reload them too
      if (editingTagId) fetchCommunityPosts();
    } catch (err) {
      alert(`Saving tag failed: ${err.message}`);
    } finally {
      setTagSaving(false);
    }
  };

  const handleDeleteTag = async (id) => {
    if (
      !window.confirm(
        "Permanently purge this item from layout dropdown configuration? Affected posts will default to unassigned.",
      )
    )
      return;
    try {
      const { error } = await supabase
        .from("community_tags")
        .delete()
        .eq("id", id);

      if (error) throw error;
      alert("Tag purged.");
      if (editingTagId === id) resetTagForm();
      fetchCommunityTags();
      fetchCommunityPosts();
    } catch (err) {
      alert(`Action rejected: ${err.message}`);
    }
  };
  const handleUpdatePostStatus = async (id, status) => {
    try {
      const { error } = await supabase
        .from("community_hub")
        .update({ status })
        .eq("id", id);

      if (error) throw error;
      alert(`Post marked as ${status}!`);
      fetchCommunityPosts();
    } catch (err) {
      alert(`Failed changing index configurations: ${err.message}`);
    }
  };

  const handleDeletePost = async (id) => {
    if (
      !window.confirm(
        "Permanently purge this item from community layout registries?",
      )
    )
      return;
    try {
      const { error } = await supabase
        .from("community_hub")
        .delete()
        .eq("id", id);

      if (error) throw error;
      alert("Post purged successfully.");
      fetchCommunityPosts();
    } catch (err) {
      alert(`Action rejected: ${err.message}`);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const { error } = await supabase
        .from("community_hub")
        .update({
          username: editingPost.username,
          header: editingPost.header || null,
          tag_id: editingPost.tag_id || null,
          content: editingPost.content,
        })
        .eq("id", editingPost.id);

      if (error) throw error;
      alert("Post details updated successfully.");
      setEditingPost(null);
      fetchCommunityPosts();
    } catch (err) {
      alert(`Update failed: ${err.message}`);
    }
  };

  // const handleCreateTestimonial = async (e) => {
  //   e.preventDefault();
  //   try {
  //     const { error } = await supabase.from("community_hub").insert([
  //       {
  //         username: newTestimonialForm.username,
  //         header: newTestimonialForm.header || null,
  //         tag_id: newTestimonialForm.tag_id || null,
  //         content: newTestimonialForm.content,
  //         status: "approved",
  //       },
  //     ]);

  //     if (error) throw error;
  //     alert("Testimonial registered successfully.");
  //     setIsTestimonialModalOpen(false);
  //     setNewTestimonialForm({ username: "", header: "", content: "", tag: "" });
  //     fetchCommunityPosts();
  //   } catch (err) {
  //     alert(`Creation error: ${err.message}`);
  //   }
  // };
  // Modal State

  const handleCreateTestimonial = async (e) => {
    e.preventDefault();

    if (
      newTestimonialForm.post_type === "video" &&
      (newTestimonialForm.video_url === "Uploading..." ||
        newTestimonialForm.thumbnail_url === "Uploading...")
    ) {
      alert("Please wait for video and thumbnail uploads to finish!");
      return;
    }

    try {
      const isVideo = newTestimonialForm.post_type === "video";

      const { error } = await supabase.from("community_hub").insert([
        {
          username: newTestimonialForm.username,
          header: newTestimonialForm.header || null,
          tag_id: newTestimonialForm.tag_id || null,
          content: isVideo ? "" : newTestimonialForm.content,
          video_url: isVideo ? newTestimonialForm.video_url || null : null,
          thumbnail_url: isVideo
            ? newTestimonialForm.thumbnail_url || null
            : null,
          status: "approved",
        },
      ]);

      if (error) throw error;
      alert("Post/Testimonial created successfully!");
      setIsTestimonialModalOpen(false);
      setNewTestimonialForm({
        post_type: "text",
        username: "",
        header: "",
        content: "",
        tag_id: "",
        video_url: "",
        thumbnail_url: "",
      });
      fetchCommunityPosts();
    } catch (err) {
      alert(`Creation error: ${err.message}`);
    }
  };

  const [selectedPractitioner, setSelectedPractitioner] = useState(null);

  // Navigation Tabs States
  const [activeTab, setActiveTab] = useState("overview");
  const [practitionerSubTab, setPractitionerSubTab] = useState("pending");

  // --- THERAPIES MANAGEMENT EXTRA HOOKS ---
  const [therapiesList, setTherapiesList] = useState([]);
  const [therapiesLoading, setTherapiesLoading] = useState(false);
  const [selectedTherapyDetail, setSelectedTherapyDetail] = useState(null);
  const [therapyForm, setTherapyForm] = useState({});
  const [isTherapyFormOpen, setIsTherapyFormOpen] = useState(false);
  // Item being edited in the therapy form; null means the form creates a new item
  const [editingTherapy, setEditingTherapy] = useState(null);
  const [therapySaving, setTherapySaving] = useState(false);
  // Options for the therapy "main-categories" Reference field
  const [therapyCategoryOptions, setTherapyCategoryOptions] = useState([]);

  // Shared by the condition and therapy editors
  const [publishOnSave, setPublishOnSave] = useState(true);

  // --- CONDITION MANAGEMENT TAB STATES ---
  const [conditionsList, setConditionsList] = useState([]);
  const [conditionsLoading, setConditionsLoading] = useState(false);
  const [newConditionForm, setNewConditionForm] = useState({});
  const [selectedConditionDetail, setSelectedConditionDetail] = useState(null);
  const [isCreateConditionModalOpen, setIsCreateConditionModalOpen] =
    useState(false);
  // Item being edited in the condition form; null means the form creates a new item
  const [editingCondition, setEditingCondition] = useState(null);
  // Every celebrity; the condition editor shows the ones tagged with that condition
  const [celebritiesList, setCelebritiesList] = useState([]);
  const [celebritiesLoading, setCelebritiesLoading] = useState(false);

  // --- RESEARCH DIGEST (BLOGS) MANAGEMENT STATES ---
  const [blogsList, setBlogsList] = useState([]);
  const [blogsLoading, setBlogsLoading] = useState(false);
  const [blogSaving, setBlogSaving] = useState(false);
  const [blogsUnpublishing, setBlogsUnpublishing] = useState(false);
  const [selectedBlogDetail, setSelectedBlogDetail] = useState(null);
  const [blogForm, setBlogForm] = useState({});
  const [isBlogFormOpen, setIsBlogFormOpen] = useState(false);
  // Item being edited in the blog form; null means the form creates a new item
  const [editingBlog, setEditingBlog] = useState(null);
  // Filter tags and card styles, from the collections the blog schema says they live in
  const [blogFilters, setBlogFilters] = useState([]);
  const [blogFilterFields, setBlogFilterFields] = useState(BLOG_FILTER_FALLBACK_FIELDS);
  const [blogFilterCollectionId, setBlogFilterCollectionId] = useState(BLOG_FILTER_COLLECTION_ID);
  const [blogStyles, setBlogStyles] = useState([]);
  const [blogOptionsLoading, setBlogOptionsLoading] = useState(false);
  // "all", "unlinked" (tag missing from the filter list) or a filter item id
  const [blogFilterView, setBlogFilterView] = useState("all");
  const [blogSearch, setBlogSearch] = useState("");

  const fetchBlogsFromCms = async () => {
    try {
      setBlogsLoading(true);
      const data = await fetchCmsItemsWithLiveStatus(BLOG_COLLECTION_ID);
      setBlogsList(data?.items || []);
    } catch (err) {
      console.error("Error loading blogs:", err);
    } finally {
      setBlogsLoading(false);
    }
  };

  const fetchBlogOptionsFromCms = async () => {
    try {
      setBlogOptionsLoading(true);
      const refs = referenceCollections(await fetchCmsSchema(BLOG_COLLECTION_ID));
      const filterCollectionId = refs["filter-tag"] || BLOG_FILTER_COLLECTION_ID;
      const styleCollectionId = refs["cta-image"] || BLOG_STYLE_COLLECTION_ID;
      const [filterSchema, filterData, styleData] = await Promise.all([
        fetchCmsSchema(filterCollectionId),
        fetchCmsItemsWithLiveStatus(filterCollectionId),
        fetchCmsItems(styleCollectionId),
      ]);
      setBlogFilterCollectionId(filterCollectionId);
      setBlogFilterFields(fieldsFromSchema(filterSchema) || BLOG_FILTER_FALLBACK_FIELDS);
      setBlogFilters(filterData?.items || []);
      setBlogStyles(styleData?.items || []);
    } catch (err) {
      console.error("Error loading blog filters:", err);
    } finally {
      setBlogOptionsLoading(false);
    }
  };

  const blogFilterLabels = useMemo(() => labelsById(blogFilters), [blogFilters]);
  const blogStyleLabels = useMemo(() => labelsById(blogStyles), [blogStyles]);
  const blogFilterColorKey = blogFilterFields.find((f) => f.type === "color")?.key;

  const blogFilterCounts = useMemo(() => {
    const counts = new Map();
    blogsList.forEach((blog) => {
      const tag = blog.fieldData?.["filter-tag"];
      if (tag) counts.set(tag, (counts.get(tag) || 0) + 1);
    });
    return counts;
  }, [blogsList]);

  const unlinkedBlogCount = blogsList.filter(
    (blog) => !blogFilterLabels.has(blog.fieldData?.["filter-tag"]),
  ).length;

  const visibleBlogs = useMemo(() => {
    const query = blogSearch.trim().toLowerCase();
    return blogsList.filter((blog) => {
      const data = blog.fieldData || {};
      const tag = data["filter-tag"];
      if (blogFilterView === "unlinked" && blogFilterLabels.has(tag)) return false;
      if (!["all", "unlinked"].includes(blogFilterView) && tag !== blogFilterView) return false;
      return (
        !query ||
        [data.name, data["authors-name"], data["therapy-name"]].some((v) =>
          String(v ?? "").toLowerCase().includes(query),
        )
      );
    });
  }, [blogsList, blogFilterView, blogSearch, blogFilterLabels]);

  // --- BLOG EDITOR ---
  const openCreateBlog = () => {
    // Keep an unsaved create draft, but don't carry over values from an edit
    if (editingBlog || Object.keys(blogForm).length === 0) {
      const articleStyle = blogStyles.find((s) => s.fieldData?.slug === "blogs");
      setBlogForm({ "cta-image": articleStyle?.id || "" });
    }
    setEditingBlog(null);
    setIsBlogFormOpen(true);
  };

  const openEditBlog = (item) => {
    setBlogForm(toFormState(item.fieldData || {}, BLOG_FIELDS));
    setEditingBlog(item);
    setSelectedBlogDetail(null);
    setIsBlogFormOpen(true);
  };

  const handlePublishBlog = async (item) => {
    try {
      setBlogSaving(true);
      await publishCmsItems(BLOG_COLLECTION_ID, [item.id]);
      alert("Blog published to the live website.");
      setSelectedBlogDetail((prev) =>
        prev?.id === item.id
          ? { ...prev, lastPublished: new Date().toISOString(), isLive: true, isDraft: false }
          : prev,
      );
      fetchBlogsFromCms();
    } catch (err) {
      alert(`Failed publishing blog: ${err.message}`);
    } finally {
      setBlogSaving(false);
    }
  };

  // Takes blogs off the live site but keeps them as drafts. Returns false if cancelled.
  const unpublishBlogs = async (blogs) => {
    const noun = blogs.length === 1 ? "blog" : "blogs";
    const target =
      blogs.length === 1
        ? `"${String(blogs[0].fieldData?.name ?? "").trim() || "Untitled"}"`
        : `${blogs.length} blogs`;
    if (
      blogs.length === 0 ||
      !window.confirm(
        `Unpublish ${target} from the website?\n\nNothing is deleted, and you can publish again at any time.`,
      )
    )
      return false;

    try {
      setBlogsUnpublishing(true);
      const result = await unpublishCmsItems(
        BLOG_COLLECTION_ID,
        blogs.map((blog) => blog.id),
      );
      alert(describeUnpublish(result, noun));
      fetchBlogsFromCms();
      return true;
    } finally {
      setBlogsUnpublishing(false);
    }
  };

  const handleSaveBlog = async () => {
    // Publish on save is on by default, so don't put an unpublished blog back live by accident
    if (
      editingBlog &&
      publishOnSave &&
      !isItemLive(editingBlog) &&
      !window.confirm(
        'This blog is not on the live website. Saving now will publish it.\n\nTo keep it unpublished, press Cancel and turn off "Publish to website on save".',
      )
    )
      return;

    // The card's gradient follows its style, so save it whenever the style is set or changed
    const styleChanged =
      !editingBlog ||
      isFieldEdited(blogForm, editingBlog.fieldData || {}, BLOG_STYLE_FIELD);
    try {
      setBlogSaving(true);
      const result = await saveCmsItem({
        collectionId: BLOG_COLLECTION_ID,
        fields: styleChanged ? [...BLOG_FIELDS, BLOG_GRADIENT_FIELD] : BLOG_FIELDS,
        form: { ...blogForm, "gradient-image": blogForm["cta-image"] },
        editingItem: editingBlog,
        publish: publishOnSave,
        slug: editingBlog ? undefined : uniqueSlug(blogForm.name, blogsList, "blog"),
      });
      if (result.unchanged) {
        alert("No changes to save.");
        return;
      }
      alert(result.message);
      setBlogForm({});
      setEditingBlog(null);
      setIsBlogFormOpen(false);
      fetchBlogsFromCms();
    } catch (err) {
      alert(`Failed saving blog: ${err.message}`);
    } finally {
      setBlogSaving(false);
    }
  };

  const handleDeleteBlog = async (item) => {
    if (
      !window.confirm(
        `Delete "${String(item.fieldData?.name ?? "").trim()}"? It will also be removed from the website. This operation is permanent.`,
      )
    )
      return;

    try {
      setBlogsList((prev) => prev.filter((blog) => blog.id !== item.id));
      await deleteCmsItem(BLOG_COLLECTION_ID, item.id);
      alert("Blog deleted and removed from the website.");
    } catch (err) {
      console.error("Delete handler error details:", err);
      alert(`Error deleting blog: ${err.message}`);
    } finally {
      fetchBlogsFromCms();
    }
  };

  // Category id -> name, for showing the therapy "main-categories" reference
  const therapyCategoryLabels = useMemo(
    () =>
      new Map(
        therapyCategoryOptions.map((item) => [
          item.id,
          item.fieldData?.name || item.id,
        ]),
      ),
    [therapyCategoryOptions],
  );
  const uploadImageToSupabase = async (file) => {
    if (!file) return null;

    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}.${fileExt}`;
      const filePath = `therapies/${fileName}`;

      const { data, error } = await supabase.storage
        .from("therapy-images")
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false,
        });

      if (error) throw error;

      const { data: publicUrlData } = supabase.storage
        .from("therapy-images")
        .getPublicUrl(filePath);

      return publicUrlData.publicUrl;
    } catch (error) {
      console.error("Storage uploading caught error:", error.message);
      alert(`File upload failed: ${error.message}`);
      return null;
    }
  };

  const fetchTherapyCategoryOptions = async () => {
    try {
      const data = await fetchCmsItems(THERAPY_CATEGORY_COLLECTION_ID);
      setTherapyCategoryOptions(data?.items || []);
    } catch (err) {
      console.error("Error loading therapy categories:", err);
    }
  };

  const fetchTherapiesFromCms = async () => {
    try {
      setTherapiesLoading(true);
      const data = await fetchCmsItems(THERAPY_COLLECTION_ID);
      setTherapiesList(data?.items || []);
      if (data?.pagination?.total !== undefined) {
        setTherapyCount(data.pagination.total);
      }
    } catch (err) {
      console.error("Critical error reading therapies data:", err);
    } finally {
      setTherapiesLoading(false);
    }
  };

  const fetchConditionsTabCms = async () => {
    try {
      setConditionsLoading(true);
      const data = await fetchCmsItems(CONDITION_COLLECTION_ID);
      setConditionsList(data?.items || []);
    } catch (err) {
      console.error("Error parsing clinical condition records:", err);
    } finally {
      setConditionsLoading(false);
    }
  };

  const fetchCelebritiesFromCms = async () => {
    try {
      setCelebritiesLoading(true);
      const data = await fetchCmsItems(CELEBRITY_COLLECTION_ID);
      setCelebritiesList(data?.items || []);
    } catch (err) {
      console.error("Error loading celebrities:", err);
    } finally {
      setCelebritiesLoading(false);
    }
  };

  // --- CONDITION EDITOR ---
  const openCreateCondition = () => {
    // Keep an unsaved create draft, but don't carry over values from an edit
    if (editingCondition) setNewConditionForm({});
    setEditingCondition(null);
    setIsCreateConditionModalOpen(true);
  };

  const openEditCondition = (item) => {
    setNewConditionForm(toFormState(item.fieldData || {}, CONDITION_FIELDS));
    setEditingCondition(item);
    setSelectedConditionDetail(null);
    setIsCreateConditionModalOpen(true);
    fetchCelebritiesFromCms();
  };

  const handlePublishCondition = async (item) => {
    try {
      setConditionsLoading(true);
      await publishCmsItems(CONDITION_COLLECTION_ID, [item.id]);
      alert("Condition published to the live website.");
      setSelectedConditionDetail((prev) =>
        prev?.id === item.id
          ? { ...prev, lastPublished: new Date().toISOString() }
          : prev,
      );
      fetchConditionsTabCms();
    } catch (err) {
      alert(`Failed publishing condition: ${err.message}`);
    } finally {
      setConditionsLoading(false);
    }
  };

  const handleSaveCondition = async () => {
    try {
      setConditionsLoading(true);
      const result = await saveCmsItem({
        collectionId: CONDITION_COLLECTION_ID,
        fields: CONDITION_FIELDS,
        form: newConditionForm,
        editingItem: editingCondition,
        publish: publishOnSave,
      });
      if (result.unchanged) {
        alert("No changes to save.");
        return;
      }
      alert(result.message);
      setNewConditionForm({});
      setEditingCondition(null);
      setIsCreateConditionModalOpen(false);
      fetchConditionsTabCms();
    } catch (err) {
      alert(`Failed saving condition: ${err.message}`);
    } finally {
      setConditionsLoading(false);
    }
  };

  const handleDeleteCondition = async (id) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this condition? It will also be removed from the website. This operation is permanent.",
      )
    )
      return;

    try {
      setConditionsLoading(true);
      setConditionsList((prev) => prev.filter((item) => item.id !== id));
      await deleteCmsItem(CONDITION_COLLECTION_ID, id);
      alert("Condition deleted and removed from the website.");
    } catch (err) {
      console.error("Delete handler error details:", err);
      alert(`Error deleting condition: ${err.message}`);
    } finally {
      setConditionsLoading(false);
      fetchConditionsTabCms();
    }
  };

  // --- THERAPY EDITOR ---
  const openCreateTherapy = () => {
    // Keep an unsaved create draft, but don't carry over values from an edit
    if (editingTherapy) setTherapyForm({});
    setEditingTherapy(null);
    setIsTherapyFormOpen(true);
  };

  const openEditTherapy = (item) => {
    setTherapyForm(toFormState(item.fieldData || {}, THERAPY_FIELDS));
    setEditingTherapy(item);
    setSelectedTherapyDetail(null);
    setIsTherapyFormOpen(true);
  };

  const handlePublishTherapy = async (item) => {
    try {
      setTherapySaving(true);
      await publishCmsItems(THERAPY_COLLECTION_ID, [item.id]);
      alert("Therapy published to the live website.");
      setSelectedTherapyDetail((prev) =>
        prev?.id === item.id
          ? { ...prev, lastPublished: new Date().toISOString() }
          : prev,
      );
      fetchTherapiesFromCms();
    } catch (err) {
      alert(`Failed publishing therapy: ${err.message}`);
    } finally {
      setTherapySaving(false);
    }
  };

  const handleSaveTherapy = async () => {
    try {
      setTherapySaving(true);
      const result = await saveCmsItem({
        collectionId: THERAPY_COLLECTION_ID,
        fields: THERAPY_FIELDS,
        form: therapyForm,
        editingItem: editingTherapy,
        publish: publishOnSave,
      });
      if (result.unchanged) {
        alert("No changes to save.");
        return;
      }
      alert(result.message);
      setTherapyForm({});
      setEditingTherapy(null);
      setIsTherapyFormOpen(false);
      fetchTherapiesFromCms();
    } catch (err) {
      alert(`Failed saving therapy: ${err.message}`);
    } finally {
      setTherapySaving(false);
    }
  };

  const handleDeleteTherapy = async (id) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this therapy? It will also be removed from the website. This operation is permanent.",
      )
    )
      return;

    try {
      setTherapiesList((prev) => prev.filter((item) => item.id !== id));
      setTherapyCount((prev) => Math.max(0, prev - 1));
      await deleteCmsItem(THERAPY_COLLECTION_ID, id);
      alert("Therapy deleted and removed from the website.");
    } catch (err) {
      console.error("Delete handler error details:", err);
      alert(`Error deleting therapy: ${err.message}`);
    } finally {
      fetchTherapiesFromCms();
    }
  };

  const fetchUserManagementData = async () => {
    try {
      setUserManagementLoading(true);

      const usersResponse = await fetch(
        "https://obzogpozgoolhededqkb.supabase.co/functions/v1/admin-users",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "users" }),
        },
      );
      const usersData = await usersResponse.json();
      const profiles = usersData.users || [];

      const subsResponse = await fetch(
        "https://obzogpozgoolhededqkb.supabase.co/functions/v1/subscriptions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "users" }),
        },
      );
      const subsData = await subsResponse.json();
      const activeSubs = subsData.users || [];

      const subMap = new Map(activeSubs.map((s) => [s.userid, s]));

      const blendedUsers = profiles.map((user) => {
        const userSub = subMap.get(user.id);
        const isSubscribed =
          userSub &&
          (userSub.status === "active" || userSub.status === "trialing");

        return {
          ...user,
          subscription: userSub
            ? {
                plan: userSub.plan,
                status: userSub.status,
                current_period_end: userSub.current_period_end || null,
              }
            : null,
          isSubscribed: !!isSubscribed,
        };
      });

      setAllUsersList(blendedUsers);
    } catch (err) {
      console.error("Error aggregating User Management directories:", err);
    } finally {
      setUserManagementLoading(false);
    }
  };

  const computedTotalUsersCount = allUsersList.length;
  const computedSubscribedCount = allUsersList.filter(
    (u) => u.isSubscribed,
  ).length;
  const computedUnsubscribedCount =
    computedTotalUsersCount - computedSubscribedCount;

  const monthlyGrowthData = useMemo(() => {
    const monthlyMap = {};

    allUsersList.forEach((user) => {
      if (!user.created_at) return;
      const date = new Date(user.created_at);
      const monthLabel = date.toLocaleString("en-US", {
        month: "short",
        year: "2-digit",
      });
      const sortKey = date.getFullYear() * 100 + date.getMonth();

      if (!monthlyMap[monthLabel]) {
        monthlyMap[monthLabel] = { name: monthLabel, Users: 0, sortKey };
      }
      monthlyMap[monthLabel].Users += 1;
    });

    return Object.values(monthlyMap).sort((a, b) => a.sortKey - b.sortKey);
  }, [allUsersList]);

  const filteredUsersDisplayList = allUsersList.filter((u) => {
    if (userFilter === "subscribed") return u.isSubscribed;
    if (userFilter === "unsubscribed") return !u.isSubscribed;
    return true;
  });

  const fetchPractitioners = async (type) => {
    try {
      setPractitionersLoading(true);
      const { data, error } = await supabase.functions.invoke(
        `get-practitioners?status=${type}`,
        {
          method: "GET",
        },
      );
      if (error) throw error;
      if (data) {
        const mappedData = (data.practitioners || []).map((p) => {
          const fields = p.rawFieldData || p.fieldData || p;
          const education = p.education || fields.education || "N/A";
          const experience = p.experience || fields.experience || "N/A";
          const specialization =
            p.specialization ||
            fields.specialization ||
            fields["specialization"] ||
            "General Practitioner";
          const therapies =
            p.therapiesOffered ||
            fields["therapies-offered"] ||
            fields.therapies ||
            "N/A";
          const approach =
            p.approachToCare ||
            fields["approach-to-care"] ||
            fields.approach_to_care ||
            "N/A";
          const research =
            p["research-papers"] || fields["research-papers"] || "N/A";

          const imageObj = p.image || fields.image || fields["image-2"] || null;

          let certsArray = [];
          if (Array.isArray(fields["certificate-images"])) {
            certsArray = fields["certificate-images"];
          } else if (Array.isArray(fields["certificate-image"])) {
            certsArray = fields["certificate-image"];
          } else if (Array.isArray(p.certificateImages)) {
            certsArray = p.certificateImages.map((url) =>
              typeof url === "string" ? { url } : url,
            );
          }

          return {
            ...p,
            id: p.id,
            name: p.name || fields.name || "Unknown",
            email:
              p.email ||
              fields.email ||
              p.rawFieldData?.email ||
              `${p.slug || "practitioner"}@domain.com`,
            specialization: specialization,
            education: education,
            experience: experience,
            image: imageObj,
            "therapies-offered": therapies,
            "approach-to-care": approach,
            "research-papers": research,
            "certificate-images": certsArray,
            therapiesOffered: therapies,
            approachToCare: approach,
            certificateImages: certsArray,
            rawFieldData: fields,
          };
        });

        setPractitioners(mappedData);
        if (type === "pending") setPendingCount(data.total || 0);
        if (type === "live") setLiveCount(data.total || 0);
      }
    } catch (err) {
      console.error(`Error loading ${type} practitioners:`, err);
    } finally {
      setPractitionersLoading(false);
    }
  };

  const handleReviewAction = async (itemId, action) => {
    try {
      setActionProcessingId(itemId);
      const { data, error } = await supabase.functions.invoke(
        "review-practitioner",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: { action, itemId },
        },
      );

      if (error) throw error;

      if (data?.success) {
        setPractitioners((prev) => prev.filter((p) => p.id !== itemId));
        if (action === "approve") {
          setPendingCount((prev) => Math.max(0, prev - 1));
          setLiveCount((prev) => prev + 1);
        } else {
          setPendingCount((prev) => Math.max(0, prev - 1));
        }
        setSelectedPractitioner(null);
      }
    } catch (err) {
      alert(`Action execution failed: ${err.message}`);
    } finally {
      setActionProcessingId(null);
    }
  };

  const fetchBlogLength = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("blogs-count", {
        method: "GET",
      });
      if (error) throw error;
      if (data?.pagination?.total !== undefined)
        setBlogCount(data.pagination.total);
    } catch (err) {
      console.error("Error fetching blog lengths data:", err);
    }
  };

  const loadDashboard = async () => {
    try {
      const response = await fetch(
        "https://obzogpozgoolhededqkb.supabase.co/functions/v1/admin-users",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "users" }),
        },
      );
      const data = await response.json();
      setTotalUsers(data.totalUsers);
    } catch (err) {
      console.error("Error fetching total system registrations:", err);
      setTotalUsers("Error");
    }
  };

  const fetchSubscriptions = async () => {
    try {
      const response = await fetch(
        "https://obzogpozgoolhededqkb.supabase.co/functions/v1/subscriptions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "users" }),
        },
      );
      if (!response.ok)
        throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();
      if (data.success) {
        setSubscriptions(data.users || []);
      } else {
        throw new Error(data.error || "Failed to fetch subscriptions data.");
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const refreshOverviewData = async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([
        fetchTherapiesFromCms(),
        fetchTherapyCategoryOptions(),
        fetchBlogLength(),
        loadDashboard(),
        fetchSubscriptions(),
        fetchPractitioners("pending"),
        fetchPractitioners("live"),
        fetchUserManagementData(),
        fetchCommunityPosts(),
        fetchCommunityTags(),
      ]);
    } catch (err) {
      console.error("Error running dashboard lifecycle:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isCurrentlyRefreshing = useMemo(() => {
    if (activeTab === "overview") return loading;
    if (activeTab === "Usermanagement") return userManagementLoading;
    if (activeTab === "practitioners") return practitionersLoading;
    if (activeTab === "TherapiesManagement") return therapiesLoading;
    if (activeTab === "CommunityHub") return communityLoading || tagsLoading;
    if (activeTab === "ConditionManagement") return conditionsLoading;
    if (activeTab === "ResearchDigest") return blogsLoading || blogOptionsLoading;
    if (activeTab === "AiRoadmap")
      return roadmapLoading || userManagementLoading;
    return false;
  }, [
    activeTab,
    loading,
    userManagementLoading,
    practitionersLoading,
    therapiesLoading,
    communityLoading,
    tagsLoading,
    conditionsLoading,
    blogsLoading,
    blogOptionsLoading,
    roadmapLoading,
  ]);

  useEffect(() => {
    if (activeTab === "practitioners") {
      fetchPractitioners(practitionerSubTab);
    }
    if (activeTab === "Usermanagement") {
      fetchUserManagementData();
    }
    if (activeTab === "TherapiesManagement") {
      fetchTherapiesFromCms();
      fetchTherapyCategoryOptions();
    }
    if (activeTab === "ConditionManagement") {
      fetchConditionsTabCms();
    }
    if (activeTab === "CommunityHub") {
      fetchCommunityPosts();
      fetchCommunityTags();
    }
    if (activeTab === "ResearchDigest") {
      fetchBlogsFromCms();
      fetchBlogOptionsFromCms();
    }
    if (activeTab === "AiRoadmap") {
      fetchRoadmapsFromDb();
      fetchUserManagementData();
    }
  }, [practitionerSubTab, activeTab]);

  const filteredCommunityList = useMemo(() => {
    return communityPosts.filter((p) => p.status === communityFilter);
  }, [communityPosts, communityFilter]);

  // --- MULTI-SELECT & BULK DELETE ---
  const postSelection = useSelection(filteredCommunityList.map((p) => p.id));
  const tagSelection = useSelection(tagsList.map((t) => t.id));
  const therapySelection = useSelection(therapiesList.map((t) => t.id));
  const conditionSelection = useSelection(conditionsList.map((c) => c.id));
  const blogSelection = useSelection(visibleBlogs.map((b) => b.id));

  const selectedLiveBlogs = visibleBlogs.filter(
    (blog) => blogSelection.isSelected(blog.id) && isItemLive(blog),
  );

  const handleBulkUnpublishBlogs = async () => {
    if (await unpublishBlogs(selectedLiveBlogs)) blogSelection.stop();
  };

  const confirmBulkDelete = (count, noun, extra = "") =>
    window.confirm(
      [`Delete ${count} ${noun}?`, extra, "This operation is permanent."]
        .filter(Boolean)
        .join("\n\n"),
    );

  // Supabase rows go in one request
  const bulkDeleteRows = async ({ key, table, selection, noun, extra, after }) => {
    const ids = selection.selectedIds;
    if (ids.length === 0 || !confirmBulkDelete(ids.length, noun, extra)) return;
    try {
      setBulkDeleting(key);
      const { error } = await supabase.from(table).delete().in("id", ids);
      if (error) throw error;
      selection.stop();
      alert(`${ids.length} ${noun} deleted.`);
      after(ids);
    } catch (err) {
      alert(`Bulk delete failed: ${err.message}`);
    } finally {
      setBulkDeleting(null);
    }
  };

  // Webflow items go one at a time; the list is reloaded whatever happens
  const bulkDeleteCms = async ({ key, collectionId, selection, noun, after }) => {
    const ids = selection.selectedIds;
    if (
      ids.length === 0 ||
      !confirmBulkDelete(ids.length, noun, "They will also be removed from the website.")
    )
      return;
    try {
      setBulkDeleting(key);
      const result = await deleteCmsItems(collectionId, ids);
      selection.stop();
      alert(describeBulkDelete(result, noun));
      after(result.deleted);
    } finally {
      setBulkDeleting(null);
    }
  };

  const handleBulkDeletePosts = () =>
    bulkDeleteRows({
      key: "posts",
      table: "community_hub",
      selection: postSelection,
      noun: postSelection.count === 1 ? "post" : "posts",
      after: () => fetchCommunityPosts(),
    });

  const handleBulkDeleteTags = () =>
    bulkDeleteRows({
      key: "tags",
      table: "community_tags",
      selection: tagSelection,
      noun: tagSelection.count === 1 ? "tag" : "tags",
      extra: "Posts using these tags will default to unassigned.",
      after: (ids) => {
        if (ids.includes(editingTagId)) resetTagForm();
        fetchCommunityTags();
        fetchCommunityPosts();
      },
    });

  const handleBulkDeleteTherapies = () =>
    bulkDeleteCms({
      key: "therapies",
      collectionId: THERAPY_COLLECTION_ID,
      selection: therapySelection,
      noun: therapySelection.count === 1 ? "therapy" : "therapies",
      after: (deleted) => {
        setTherapyCount((prev) => Math.max(0, prev - deleted.length));
        fetchTherapiesFromCms();
      },
    });

  const handleBulkDeleteConditions = () =>
    bulkDeleteCms({
      key: "conditions",
      collectionId: CONDITION_COLLECTION_ID,
      selection: conditionSelection,
      noun: conditionSelection.count === 1 ? "condition" : "conditions",
      after: () => fetchConditionsTabCms(),
    });

  const handleBulkDeleteBlogs = () =>
    bulkDeleteCms({
      key: "blogs",
      collectionId: BLOG_COLLECTION_ID,
      selection: blogSelection,
      noun: blogSelection.count === 1 ? "blog" : "blogs",
      after: () => fetchBlogsFromCms(),
    });

  useEffect(() => {
    refreshOverviewData();
  }, []);

  return (
    <main className="h-screen manrope bg-cream flex font-sans text-gray-800 overflow-hidden">
      {/* SIDEBAR NAVIGATION */}
      <aside className="w-72 bg-white border-r border-brand-100 flex flex-col p-2 shrink-0 h-full">
        <div className="px-6 pt-7 pb-2">
          <img src={logo} alt="ManaScience" className="h-8 w-auto" />
        </div>
        <nav className="flex-1 flex flex-col gap-2 mt-4">
          <button
            onClick={() => setActiveTab("overview")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "overview" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaKey /> Overview
          </button>
          <button
            onClick={() => setActiveTab("Usermanagement")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "Usermanagement" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaUsers /> User Management
          </button>
          <button
            onClick={() => setActiveTab("practitioners")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "practitioners" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaUserMd /> Practitioners{" "}
            <span className="text-white bg-brand-800 p-2.5 py-1 rounded-full text-sm">
              {pendingCount}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("CommunityHub")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "CommunityHub" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaComments /> Community Hub
          </button>
          <button
            onClick={() => setActiveTab("AiRoadmap")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "AiRoadmap" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaBrain /> Ai Roadmap
          </button>
          <button
            onClick={() => setActiveTab("TherapiesManagement")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "TherapiesManagement" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaBookMedical /> Therapies Management
          </button>
          <button
            onClick={() => setActiveTab("ConditionManagement")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "ConditionManagement" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaHandHoldingMedical /> Condition Management
          </button>
          <button
            onClick={() => setActiveTab("LearningHub")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "LearningHub" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaBookOpen /> Learning Hub
          </button>
          <button
            onClick={() => setActiveTab("ResearchDigest")}
            className={`w-full font-medium text-left px-6 py-3 transition rounded-xl text-md flex items-center gap-3 ${activeTab === "ResearchDigest" ? "bg-brand text-white" : "text-brand-muted hover:bg-brand-50 hover:text-brand-700"}`}
          >
            <FaRegNewspaper /> Research Digest
          </button>
        </nav>
      </aside>

      {/* VIEWPORT LAYOUT WRAPPER */}
      <section className="flex-1 h-full p-8 overflow-y-auto min-w-0 relative">
        <header className="flex justify-between items-center mb-8">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-medium text-gray-800 capitalize">
              {activeTab === "overview" && "Overview Metrics Dashboard"}
              {activeTab === "CommunityHub" && "Community Hub & Testimonials"}
              {activeTab === "Usermanagement" && "User Directory Management"}
              {activeTab === "practitioners" &&
                "Practitioners Directory Management"}
              {activeTab === "TherapiesManagement" &&
                "Therapies CMS Repository"}
              {activeTab === "AiRoadmap" && "AI Assistant Roadmap"}
              {activeTab === "ConditionManagement" &&
                "Clinical Condition Filters"}
              {activeTab === "LearningHub" && "Learning Hub Articles"}
              {activeTab === "ResearchDigest" && "Medical Research Digest"}
            </h1>

            <button
              onClick={() => {
                if (activeTab === "overview") refreshOverviewData();
                if (activeTab === "Usermanagement") fetchUserManagementData();
                if (activeTab === "practitioners")
                  fetchPractitioners(practitionerSubTab);
                if (activeTab === "TherapiesManagement")
                  fetchTherapiesFromCms();
                if (activeTab === "CommunityHub") {
                  fetchCommunityPosts();
                  fetchCommunityTags();
                }
                if (activeTab === "ConditionManagement")
                  fetchConditionsTabCms();
                if (activeTab === "ResearchDigest") {
                  fetchBlogsFromCms();
                  fetchBlogOptionsFromCms();
                }
                if (activeTab === "AiRoadmap") {
                  fetchRoadmapsFromDb();
                  fetchUserManagementData();
                }
              }}
              className="p-2 text-gray-400 hover:text-brand hover:bg-white rounded-xl border border-transparent hover:border-gray-200 transition-all"
            >
              <FaSync
                className={
                  isCurrentlyRefreshing ? "animate-spin text-brand" : ""
                }
                size={16}
              />
            </button>
          </div>

          <div className="bg-white px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium">
            {new Date().toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </div>
        </header>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
            Error parsing application state: {error}
          </div>
        )}

        {/* OVERVIEW TAB RENDER */}
        {activeTab === "overview" && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white p-6 rounded-3xl border border-gray-200 flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                  <FaUsers size={28} />
                </div>
                <div>
                  <h3 className="text-gray-400 text-sm font-medium uppercase tracking-wider">
                    Total Users
                  </h3>
                  <p className="text-3xl font-bold mt-1 text-gray-900">
                    {totalUsers}
                  </p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-gray-200 flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-cocoa-100 flex items-center justify-center text-cocoa-600">
                  <FaBookMedical size={24} />
                </div>
                <div>
                  <h3 className="text-gray-400 text-sm font-medium uppercase tracking-wider">
                    Total Therapies
                  </h3>
                  <p className="text-3xl font-bold mt-1 text-gray-900">
                    {loading ? "..." : therapyCount}
                  </p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-gray-200 flex items-center gap-4">
                <div className="w-20 h-20 rounded-full bg-cocoa-100 flex items-center justify-center text-cocoa-600">
                  <FaBlog size={24} />
                </div>
                <div>
                  <h3 className="text-gray-400 text-sm font-medium uppercase tracking-wider">
                    Total Blogs
                  </h3>
                  <p className="text-3xl font-bold mt-1 text-gray-900">
                    {loading ? "..." : blogCount}
                  </p>
                </div>
              </div>

              <div className="bg-white p-6 rounded-3xl border border-gray-200 flex items-center gap-4 ">
                <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                  <FaGlobe size={28} />
                </div>
                <div>
                  <h3 className="text-gray-400 text-sm font-medium uppercase tracking-wider">
                    Live Experts
                  </h3>
                  <p className="text-3xl font-bold mt-1 text-gray-900">
                    {loading ? "..." : liveCount}
                  </p>
                </div>
              </div>
            </div>

            {/* OVERVIEW SUBSCRIBERS TABLE */}
            <div className="w-full bg-white border border-gray-200 rounded-3xl mt-4">
              <div className="p-6 border-b border-gray-100">
                <h2 className="text-xl font-medium text-gray-800">
                  Active Subscriptions Base
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                      <th className="py-4 px-6 font-medium">User ID</th>
                      <th className="py-4 px-6 font-medium">User Name</th>
                      <th className="py-4 px-6 font-medium">User Email</th>
                      <th className="py-4 px-6 font-medium">Plan tier</th>
                      <th className="py-4 px-6 text-center font-medium">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {subscriptions.length === 0 ? (
                      <tr>
                        <td
                          colSpan="5"
                          className="text-center text-gray-500 py-8 italic"
                        >
                          {loading
                            ? "Syncing subscriber indexes..."
                            : "No platform subscriptions registered."}
                        </td>
                      </tr>
                    ) : (
                      subscriptions.map((sub) => (
                        <tr
                          key={sub.userid}
                          className="hover:bg-slate-50 transition"
                        >
                          <td className="py-4 px-6 font-mono text-xs text-gray-400 select-all max-w-30 truncate">
                            {sub.userid}
                          </td>
                          <td className="py-4 px-6 font-medium text-gray-900">
                            {sub.username}
                          </td>
                          <td className="py-4 px-6 text-gray-600">
                            {sub.email}
                          </td>
                          <td className="py-4 px-6 font-medium text-gray-700 capitalize">
                            {sub.plan}
                          </td>
                          <td className="py-4 px-6 text-center">
                            <span className="inline-block text-green-700 bg-green-50 px-4 py-1.5 border border-green-200 font-semibold rounded-full text-xs uppercase tracking-wider">
                              {sub.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* USER MANAGEMENT TAB RENDER */}
        {activeTab === "Usermanagement" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-gray-200 rounded-3xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h2 className="text-xl font-medium text-gray-900 tracking-tight">
                        User Registration Growth
                      </h2>
                    </div>
                    <span className="text-xs font-semibold bg-brand-50 text-brand px-3 py-1 rounded-full border border-brand-100">
                      Monthly Total
                    </span>
                  </div>
                </div>

                <div className="w-full h-64 mt-2">
                  {userManagementLoading ? (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 italic text-sm">
                      Generating metrics chart metrics...
                    </div>
                  ) : monthlyGrowthData.length === 0 ? (
                    <div className="w-full h-full flex items-center justify-center text-gray-400 italic text-sm">
                      No user timeline data found.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={monthlyGrowthData}
                        margin={{ top: 20, right: 10, left: -20, bottom: 0 }}
                        barSize={40}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#F1F5F9"
                        />
                        <XAxis
                          dataKey="name"
                          stroke="#8a7366"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke="#8a7366"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          cursor={{ fill: "#F8FAFC", opacity: 0.4 }}
                          contentStyle={{
                            background: "#fff",
                            borderRadius: "12px",
                            border: "1px solid #E2E8F0",
                          }}
                        />
                        <Bar dataKey="Users" radius={[8, 8, 0, 0]}>
                          {monthlyGrowthData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill="#b77145" />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                {!userManagementLoading && monthlyGrowthData.length > 0 && (
                  <div className="border-t border-gray-100 mt-4 pt-4">
                    <div className="grid grid-flow-col auto-cols-fr gap-2 text-center text-xs">
                      <div className="text-gray-400 font-medium text-left">
                        Month of Month Change:
                      </div>
                      {monthlyGrowthData.map((data, idx) => {
                        if (idx === 0)
                          return (
                            <div
                              key={idx}
                              className="text-gray-400 font-medium"
                            >
                              -
                            </div>
                          );
                        const prevUsers = monthlyGrowthData[idx - 1].Users;
                        const currentUsers = data.Users;
                        let percentChange = 0;
                        if (prevUsers > 0)
                          percentChange =
                            ((currentUsers - prevUsers) / prevUsers) * 100;
                        else if (currentUsers > 0) percentChange = 100;
                        return (
                          <div
                            key={idx}
                            className={`font-semibold ${percentChange >= 0 ? "text-green-600" : "text-red-500"}`}
                          >
                            {percentChange >= 0
                              ? `+${percentChange.toFixed(1)}%`
                              : `${percentChange.toFixed(1)}%`}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4 justify-between">
                <div
                  onClick={() => setUserFilter("all")}
                  className={`p-5 flex-1 rounded-3xl border transition-all cursor-pointer flex flex-col justify-center ${userFilter === "all" ? "bg-brand text-white border-transparent" : "bg-white border-gray-200 hover:border-brand-300 text-gray-900"}`}
                >
                  <div className="flex justify-between items-center">
                    <h3
                      className={`text-xs font-medium uppercase tracking-wider ${userFilter === "all" ? "text-brand-100" : "text-gray-400"}`}
                    >
                      Total Registrations
                    </h3>
                    <FaUsers
                      size={20}
                      className={
                        userFilter === "all" ? "text-white" : "text-brand-500"
                      }
                    />
                  </div>
                  <p className="text-2xl font-bold mt-1">
                    {userManagementLoading ? "..." : computedTotalUsersCount}
                  </p>
                </div>

                <div
                  onClick={() => setUserFilter("subscribed")}
                  className={`p-5 flex-1 rounded-3xl border transition-all cursor-pointer flex flex-col justify-center ${userFilter === "subscribed" ? "bg-brand text-white border-transparent" : "bg-white border-gray-200 hover:border-brand-300 text-gray-900"}`}
                >
                  <div className="flex justify-between items-center">
                    <h3
                      className={`text-xs font-medium uppercase tracking-wider ${userFilter === "subscribed" ? "text-brand-100" : "text-gray-400"}`}
                    >
                      Subscribed Users
                    </h3>
                    <FaCrown
                      size={18}
                      className={
                        userFilter === "subscribed"
                          ? "text-white"
                          : "text-amber-500"
                      }
                    />
                  </div>
                  <p className="text-2xl font-bold mt-1">
                    {userManagementLoading ? "..." : computedSubscribedCount}
                  </p>
                </div>

                <div
                  onClick={() => setUserFilter("unsubscribed")}
                  className={`p-5 flex-1 rounded-3xl border transition-all cursor-pointer flex flex-col justify-center ${userFilter === "unsubscribed" ? "bg-brand text-white border-transparent" : "bg-white border-gray-200 hover:border-brand-300 text-gray-900"}`}
                >
                  <div className="flex justify-between items-center">
                    <h3
                      className={`text-xs font-medium uppercase tracking-wider ${userFilter === "unsubscribed" ? "text-brand-100" : "text-gray-400"}`}
                    >
                      Unsubscribed Users
                    </h3>
                    <FaUserMinus
                      size={18}
                      className={
                        userFilter === "unsubscribed"
                          ? "text-white"
                          : "text-red-400"
                      }
                    />
                  </div>
                  <p className="text-2xl font-bold mt-1">
                    {userManagementLoading ? "..." : computedUnsubscribedCount}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-3xl p-6">
              <div className="flex border-b border-gray-200 mb-6 gap-6">
                <button
                  onClick={() => setUserFilter("all")}
                  className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${userFilter === "all" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
                >
                  All Users ({computedTotalUsersCount})
                </button>
                <button
                  onClick={() => setUserFilter("subscribed")}
                  className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${userFilter === "subscribed" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
                >
                  Subscribed Accounts ({computedSubscribedCount})
                </button>
                <button
                  onClick={() => setUserFilter("unsubscribed")}
                  className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${userFilter === "unsubscribed" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
                >
                  Unsubscribed Accounts ({computedUnsubscribedCount})
                </button>
              </div>

              {userManagementLoading ? (
                <p className="text-gray-500 italic py-6 text-sm">
                  Querying database records...
                </p>
              ) : filteredUsersDisplayList.length === 0 ? (
                <p className="text-gray-500 italic py-6 text-sm">
                  No profiles found for this selection query view.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                        <th className="py-4 px-6">User ID</th>
                        <th className="py-4 px-6">Name</th>
                        <th className="py-4 px-6">Email Address</th>
                        <th className="py-4 px-6 text-center">
                          Premium Access
                        </th>
                        <th className="py-4 px-6 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {filteredUsersDisplayList.map((user) => (
                        <tr
                          key={user.id}
                          className="hover:bg-slate-50 transition"
                        >
                          <td className="py-4 px-6 font-mono text-xs text-gray-400 max-w-32 truncate select-all">
                            {user.id}
                          </td>
                          <td className="py-4 px-6 font-semibold text-gray-900">
                            {user.name}
                          </td>
                          <td className="py-4 px-6 text-gray-600">
                            {user.email}
                          </td>
                          <td className="py-4 px-6 text-center">
                            {user.isSubscribed ? (
                              <span className="inline-block text-green-700 bg-green-50 px-3 py-1 border border-green-200 font-semibold rounded-full text-xs uppercase">
                                Active ({user.subscription?.plan || "Premium"})
                              </span>
                            ) : (
                              <span className="inline-block text-gray-500 bg-gray-100 px-3 py-1 border border-gray-200 font-medium rounded-full text-xs uppercase">
                                Inactive / Free
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-center">
                            <button
                              onClick={() => setSelectedUser(user)}
                              className="bg-blue-100 text-blue-600 py-1.5 px-3 rounded-xl font-medium text-sm inline-flex items-center gap-1 hover:bg-blue-200 transition mx-auto"
                              title="view user"
                            >
                              <FaEye size={14} /> View Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "CommunityHub" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center bg-white p-4 rounded-3xl border border-gray-200 gap-4">
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setCommunitySubTabFilter("posts")}
                  className={`px-6 py-2 text-sm font-semibold rounded-xl transition ${communitySubView === "posts" ? "bg-brand text-white" : "text-gray-400 hover:text-gray-600 hover:bg-slate-50"}`}
                >
                  Manage Content & Reviews
                </button>
                <button
                  onClick={() => setCommunitySubTabFilter("tags")}
                  className={`px-6 py-2 text-sm font-semibold rounded-xl transition ${communitySubView === "tags" ? "bg-brand text-white" : "text-gray-400 hover:text-gray-600 hover:bg-slate-50"}`}
                >
                  Pre-defined Tags Pipeline
                </button>
              </div>
              {communitySubView === "posts" && (
                <button
                  onClick={() => setIsTestimonialModalOpen(true)}
                  className="bg-brand hover:bg-brand-600 text-white font-medium py-2.5 px-6 rounded-xl transition flex items-center justify-center gap-2 text-sm sm:w-auto w-full"
                >
                  <FaPlus size={12} /> Create Testimonial
                </button>
              )}
            </div>

            {communitySubView === "posts" && (
              <div className="bg-white border border-gray-200 rounded-3xl p-6">
                <div className="flex border-b border-gray-200 mb-6 gap-6">
                  <button
                    onClick={() => setCommunityFilter("pending")}
                    className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${communityFilter === "pending" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
                  >
                    Pending Approvals (
                    {
                      communityPosts.filter((p) => p.status === "pending")
                        .length
                    }
                    )
                  </button>
                  <button
                    onClick={() => setCommunityFilter("approved")}
                    className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${communityFilter === "approved" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
                  >
                    Live Directory (
                    {
                      communityPosts.filter((p) => p.status === "approved")
                        .length
                    }
                    )
                  </button>
                  <div className="ml-auto pb-2">
                    <SelectModeButton
                      selection={postSelection}
                      disabled={bulkDeleting === "posts"}
                    />
                  </div>
                </div>

                {communityLoading ? (
                  <p className="text-gray-500 italic py-6 text-sm">
                    Synchronizing table indexes...
                  </p>
                ) : filteredCommunityList.length === 0 ? (
                  <p className="text-gray-500 italic py-6 text-sm">
                    No items matching this scope.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <BulkActionBar
                      selection={postSelection}
                      noun={postSelection.count === 1 ? "post" : "posts"}
                      onDelete={handleBulkDeletePosts}
                      busy={bulkDeleting === "posts"}
                      className="mb-4"
                    />
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                          {postSelection.active && (
                            <th className="py-4 pl-6 pr-2 w-10">
                              <SelectAllCheckbox selection={postSelection} />
                            </th>
                          )}
                          <th className="py-4 px-6">Header / Tag</th>
                          <th className="py-4 px-6">Content Body</th>
                          <th className="py-4 px-6">Username Author</th>
                          <th className="py-4 px-6">Date Created</th>
                          <th className="py-4 px-6 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-sm">
                        {filteredCommunityList.map((post) => (
                          <tr
                            key={post.id}
                            className={`transition ${postSelection.isSelected(post.id) ? "bg-brand-50/50" : "hover:bg-slate-50"}`}
                          >
                            {postSelection.active && (
                              <td className="py-4 pl-6 pr-2">
                                <SelectCheckbox
                                  checked={postSelection.isSelected(post.id)}
                                  onChange={() => postSelection.toggle(post.id)}
                                  label="Select post"
                                />
                              </td>
                            )}
                            <td className="py-4 px-6">
                              <div className="font-semibold text-gray-900">
                                {post.header || (
                                  <span className="text-gray-300 italic">
                                    None
                                  </span>
                                )}
                              </div>
                              {post.community_tags?.name && (
                                <span className="inline-block bg-brand-50 border border-brand-100 px-2 py-0.5 rounded text-xs text-brand font-semibold mt-1">
                                  {post.community_tags.name}
                                </span>
                              )}
                            </td>
                            {/* <td className="py-4 px-6 max-w-sm truncate text-gray-600">
                              {post.content}
                            </td> */}
                            <td className="py-4 px-6 max-w-sm text-gray-600">
                              {post.video_url ? (
                                <div className="flex items-center gap-3">
                                  

                                  {/* Metadata / Direct Link Option */}
                                  <div className="flex flex-col text-xs">
                                    <span className="font-semibold text-cocoa-700 bg-cocoa-50 border border-cocoa-100 px-2 py-0.5 rounded w-fit mb-1">
                                      Video Post
                                    </span>
                                    <a
                                      href={post.video_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-600 hover:underline truncate max-w-[150px]"
                                      title={post.video_url}
                                    >
                                      View Full Video
                                    </a>
                                  </div>
                                </div>
                              ) : (
                                /* Standard Text Fallback */
                                <p className="truncate max-w-sm">
                                  {post.content || (
                                    <span className="text-gray-300 italic">
                                      No Content
                                    </span>
                                  )}
                                </p>
                              )}
                            </td>
                            <td className="py-4 px-6 font-medium text-gray-900">
                              {post.username}
                            </td>
                            <td className="py-4 px-6 text-gray-400 text-xs">
                              {new Date(post.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex justify-center gap-2">
                                <button
                                  onClick={() => setEditingPost(post)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 border border-gray-200 rounded-xl transition"
                                  title="Edit post content"
                                >
                                  <FaEdit size={14} />
                                </button>
                                {post.status === "pending" && (
                                  <button
                                    onClick={() =>
                                      handleUpdatePostStatus(
                                        post.id,
                                        "approved",
                                      )
                                    }
                                    className="p-2 text-green-600 hover:bg-green-50 border border-gray-200 rounded-xl transition"
                                    title="Approve post layout"
                                  >
                                    <FaCheck size={14} />
                                  </button>
                                )}
                                {post.status === "approved" && (
                                  <button
                                    onClick={() =>
                                      handleUpdatePostStatus(post.id, "pending")
                                    }
                                    className="p-2 text-amber-600 hover:bg-amber-50 border border-gray-200 rounded-xl transition"
                                    title="Revoke post to drafts"
                                  >
                                    <FaTimes size={14} />
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeletePost(post.id)}
                                  className="p-2 text-red-500 hover:bg-red-50 border border-gray-200 rounded-xl transition"
                                  title="Remove Post"
                                >
                                  <FaTrash size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {communitySubView === "tags" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div
                  id="community-tag-form"
                  className={`bg-white p-6 rounded-3xl border space-y-4 ${editingTagId ? "border-brand" : "border-gray-200"}`}
                >
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">
                      {editingTagId ? "Edit Tag" : "Add Pre-defined Tag"}
                    </h3>
                    <p className="text-gray-400 text-xs mt-0.5">
                      {editingTagId
                        ? "Changes apply to every post that uses this tag."
                        : "Define metadata criteria properties for categorization selection drop-down boxes."}
                    </p>
                  </div>
                  <form onSubmit={handleSubmitTag} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                        Tag Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTagName}
                        onChange={(e) => setNewConditionTagName(e.target.value)}
                        placeholder="e.g., Success Story, Feedback"
                        className="w-full bg-white border border-gray-200 px-4 py-2.5 rounded-xl text-sm focus:outline-none focus:border-brand"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                        Tag Theme Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={newTagColor}
                          onChange={(e) => setNewTagColor(e.target.value)}
                          className="w-10 h-10 p-1 bg-white border border-gray-200 rounded-xl cursor-pointer"
                          title="Choose tag color"
                        />
                        <input
                          type="text"
                          value={newTagColor}
                          onChange={(e) => setNewTagColor(e.target.value)}
                          placeholder="#B77145"
                          className="flex-1 bg-white border border-gray-200 px-4 py-2 rounded-xl text-sm font-mono focus:outline-none focus:border-brand"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {editingTagId && (
                        <button
                          type="button"
                          onClick={resetTagForm}
                          className="flex-1 font-medium py-2.5 rounded-xl transition text-sm text-gray-600 border border-gray-200 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={tagSaving}
                        className="flex-1 bg-brand text-white font-semibold py-2.5 rounded-xl transition text-sm hover:bg-brand-600 disabled:opacity-40"
                      >
                        {tagSaving
                          ? "Saving..."
                          : editingTagId
                            ? "Save Changes"
                            : "Add Tag"}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="lg:col-span-2 bg-white border border-gray-200 rounded-3xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">
                      Active System Dropdown Options Collection
                    </h3>
                    <SelectModeButton
                      selection={tagSelection}
                      disabled={bulkDeleting === "tags"}
                    />
                  </div>
                  {tagsLoading ? (
                    <p className="text-gray-400 italic text-sm">
                      Synchronizing schemas inventory models variables...
                    </p>
                  ) : tagsList.length === 0 ? (
                    <p className="text-gray-400 italic text-sm">
                      No lookups created yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <BulkActionBar
                        selection={tagSelection}
                        noun={tagSelection.count === 1 ? "tag" : "tags"}
                        onDelete={handleBulkDeleteTags}
                        busy={bulkDeleting === "tags"}
                        className="mb-4"
                      />
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-bold uppercase tracking-wider">
                            {tagSelection.active && (
                              <th className="py-3 pl-6 pr-2 w-10">
                                <SelectAllCheckbox selection={tagSelection} />
                              </th>
                            )}
                            <th className="py-3 px-6">Available Tags</th>
                            <th className="py-3 px-6 select-all font-mono">
                              Reference Record ID
                            </th>
                            <th className="py-3 px-6 text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-sm">
                          {tagsList.map((tag) => (
                            <tr
                              key={tag.id}
                              className={`transition ${
                                editingTagId === tag.id || tagSelection.isSelected(tag.id)
                                  ? "bg-brand-50/50"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              {tagSelection.active && (
                                <td className="py-3.5 pl-6 pr-2">
                                  <SelectCheckbox
                                    checked={tagSelection.isSelected(tag.id)}
                                    onChange={() => tagSelection.toggle(tag.id)}
                                    label={`Select ${tag.name}`}
                                  />
                                </td>
                              )}
                              <td className="py-3.5 px-6 font-semibold text-gray-800">
                                <span className="inline-flex items-center gap-2 bg-brand-50 border border-brand-100 text-brand px-3 py-1 rounded-lg font-bold text-xs uppercase tracking-wide">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0"
                                    style={{ backgroundColor: tag.color || "#C85527" }}
                                  />
                                  {tag.name}
                                </span>
                              </td>
                              <td className="py-3.5 px-6 text-xs text-gray-400 font-mono select-all truncate max-w-40">
                                {tag.id}
                              </td>
                              <td className="py-3.5 px-6 text-center">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    onClick={() => openEditTag(tag)}
                                    className="p-2 text-blue-600 hover:bg-blue-50 border border-gray-100 rounded-xl transition inline-flex"
                                    title="Edit tag"
                                  >
                                    <FaEdit size={12} />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTag(tag.id)}
                                    className="p-2 text-red-500 hover:bg-red-50 border border-gray-100 rounded-xl transition inline-flex"
                                    title="Delete tag"
                                  >
                                    <FaTrash size={12} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PRACTITIONERS MANAGEMENT TAB RENDER */}
        {activeTab === "practitioners" && (
          <div className="bg-white border border-gray-200 rounded-3xl p-6">
            <div className="flex border-b border-gray-200 mb-6 gap-6">
              <button
                onClick={() => setPractitionerSubTab("pending")}
                className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${practitionerSubTab === "pending" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
              >
                Pending Applications ({pendingCount})
              </button>
              <button
                onClick={() => setPractitionerSubTab("live")}
                className={`pb-3 font-semibold text-base transition-all border-b-2 px-2 ${practitionerSubTab === "live" ? "border-brand text-brand" : "border-transparent text-gray-400 hover:text-gray-600"}`}
              >
                Live Directory ({liveCount})
              </button>
            </div>

            {practitionersLoading ? (
              <p className="text-gray-500 italic py-6 text-sm">
                Querying active Webflow Collection fields...
              </p>
            ) : practitioners.length === 0 ? (
              <p className="text-gray-500 italic py-6 text-sm">
                No profiles found matching this sub-tab query.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                      <th className="py-4 px-6">Practitioner ID</th>
                      <th className="py-4 px-6">Name</th>
                      <th className="py-4 px-6">Email Address</th>
                      {practitionerSubTab === "pending" && (
                        <th className="py-4 px-6 text-center">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {practitioners.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50 transition">
                        <td className="py-4 px-6 font-mono text-xs text-gray-400 max-w-35 truncate select-all">
                          {p.id}
                        </td>
                        <td className="py-4 px-6 font-semibold text-gray-900 flex items-center gap-2">
                          {practitionerSubTab === "live" && (
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse inline-block" />
                          )}
                          {p.name}
                        </td>
                        <td className="py-4 px-6 text-gray-600">{p.email}</td>
                        {practitionerSubTab === "pending" && (
                          <td className="py-4 px-6 text-center">
                            <div className="flex justify-center items-center gap-3">
                              <button
                                onClick={() => setSelectedPractitioner(p)}
                                className="bg-blue-100 text-blue-600 py-1.5 px-3 rounded-xl font-medium text-sm flex items-center gap-1 hover:bg-blue-200 transition"
                                title="view practitioner"
                              >
                                <FaEye size={14} /> View
                              </button>
                              <button
                                disabled={actionProcessingId !== null}
                                onClick={() =>
                                  handleReviewAction(p.id, "approve")
                                }
                                className="bg-green-500 text-white py-1.5 px-3 rounded-xl font-medium text-sm flex items-center gap-1 hover:bg-green-600 disabled:opacity-50 transition"
                                title="Approve practitioner"
                              >
                                <FaCheck size={10} /> Approve
                              </button>
                              <button
                                disabled={actionProcessingId !== null}
                                onClick={() =>
                                  handleReviewAction(p.id, "reject")
                                }
                                className="bg-red-500 text-white py-1.5 px-3 rounded-xl font-medium text-sm flex items-center gap-1 hover:bg-red-600 disabled:opacity-50 transition"
                                title="Reject practitioner"
                              >
                                <FaTimes size={10} /> Reject
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* THERAPIES MANAGEMENT TAB CONTAINER VIEW */}
        {activeTab === "TherapiesManagement" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
                Therapies
              </h2>
              <button
                onClick={openCreateTherapy}
                className="bg-brand hover:bg-brand-600 text-white font-medium py-2.5 px-6 rounded-xl transition flex items-center gap-2 text-sm self-stretch sm:self-auto justify-center"
              >
                <FaPlus size={12} /> Create New Therapy
              </button>
            </div>

            <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Therapies ({therapiesList.length})
                </span>
                <div className="flex items-center gap-4">
                  <SelectModeButton
                    selection={therapySelection}
                    disabled={bulkDeleting === "therapies"}
                  />
                  <button
                    onClick={fetchTherapiesFromCms}
                    className="text-xs text-brand font-semibold hover:underline flex items-center gap-1"
                  >
                    <FaSync
                      size={10}
                      className={therapiesLoading ? "animate-spin" : ""}
                    />{" "}
                    Refresh
                  </button>
                </div>
              </div>

              {therapiesLoading && therapiesList.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm space-y-2">
                  <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <p>Loading therapies from Webflow...</p>
                </div>
              ) : therapiesList.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm">
                  No therapies found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <BulkActionBar
                    selection={therapySelection}
                    noun={therapySelection.count === 1 ? "therapy" : "therapies"}
                    onDelete={handleBulkDeleteTherapies}
                    busy={bulkDeleting === "therapies"}
                    className="m-4"
                  />
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50/70 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                        {therapySelection.active && (
                          <th className="py-4 pl-6 pr-2 w-10">
                            <SelectAllCheckbox selection={therapySelection} />
                          </th>
                        )}
                        <th className="py-4 px-6">Therapy</th>
                        <th className="py-4 px-6">Main Category</th>
                        <th className="py-4 px-6 text-center">Status</th>
                        <th className="py-4 px-6 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {therapiesList.map((item) => {
                        const data = item.fieldData || {};
                        const thumb =
                          data["hero-image"]?.url ||
                          data["image-hero-desktop"]?.url;
                        const unpublished = hasUnpublishedChanges(item);
                        return (
                          <tr
                            key={item.id}
                            className={`transition ${therapySelection.isSelected(item.id) ? "bg-brand-50/50" : "hover:bg-slate-50"}`}
                          >
                            {therapySelection.active && (
                              <td className="py-4 pl-6 pr-2">
                                <SelectCheckbox
                                  checked={therapySelection.isSelected(item.id)}
                                  onChange={() => therapySelection.toggle(item.id)}
                                  label={`Select ${data.name || "therapy"}`}
                                />
                              </td>
                            )}
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-3">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt=""
                                    className="w-12 h-12 object-cover rounded-lg border border-gray-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-gray-100 border border-gray-200 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p className="font-semibold text-gray-900 tracking-tight">
                                    {data.name || "Untitled"}
                                    {data.featured && (
                                      <span className="ml-2 align-middle px-2 py-0.5 text-[11px] font-medium rounded-full bg-brand-50 text-brand border border-brand-100">
                                        Featured
                                      </span>
                                    )}
                                  </p>
                                  {data["therapy-subtitle"] && (
                                    <p className="text-xs text-gray-400 truncate max-w-xs">
                                      {data["therapy-subtitle"]}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-6 font-medium text-gray-600">
                              {therapyCategoryLabels.get(
                                data["main-categories"],
                              ) || (
                                <span className="text-gray-300 italic">
                                  None
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-6 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 border font-medium rounded-full text-xs ${unpublished ? "text-amber-700 bg-amber-50 border-amber-200" : "text-green-700 bg-green-50 border-green-200"}`}
                              >
                                {!item.lastPublished
                                  ? "Not published"
                                  : unpublished
                                    ? "Unpublished changes"
                                    : "Live"}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => setSelectedTherapyDetail(item)}
                                  className="p-2 text-brand hover:bg-brand-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="View Therapy"
                                >
                                  <FaEye size={14} />
                                </button>
                                <button
                                  onClick={() => openEditTherapy(item)}
                                  className="p-2 text-gray-600 hover:bg-gray-100 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Edit Therapy"
                                >
                                  <FaEdit size={14} />
                                </button>
                                <button
                                  onClick={() => handleDeleteTherapy(item.id)}
                                  className="p-2 text-red-500 hover:bg-red-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Delete Therapy"
                                >
                                  <FaTrash size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONDITION MANAGEMENT TAB CONTAINER VIEW */}
        {activeTab === "ConditionManagement" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
                Clinical Conditions
              </h2>
              <button
                onClick={openCreateCondition}
                className="bg-brand hover:bg-brand-600 text-white font-medium py-2.5 px-6 rounded-xl transition flex items-center gap-2 text-sm"
              >
                <FaPlus size={12} /> Create New Condition
              </button>
            </div>

            <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Live Managed Target Conditions ({conditionsList.length})
                </span>
                <div className="flex items-center gap-4">
                  <SelectModeButton
                    selection={conditionSelection}
                    disabled={bulkDeleting === "conditions"}
                  />
                  <button
                    onClick={fetchConditionsTabCms}
                    className="text-xs text-brand font-semibold hover:underline flex items-center gap-1"
                  >
                    <FaSync
                      size={10}
                      className={conditionsLoading ? "animate-spin" : ""}
                    />{" "}
                    Force Sync Data
                  </button>
                </div>
              </div>

              {conditionsLoading && conditionsList.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm space-y-2">
                  <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <p>Parsing active Webflow schemas variables...</p>
                </div>
              ) : conditionsList.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm">
                  No registered medical diagnostics configurations found
                  matching index arrays keys.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <BulkActionBar
                    selection={conditionSelection}
                    noun={conditionSelection.count === 1 ? "condition" : "conditions"}
                    onDelete={handleBulkDeleteConditions}
                    busy={bulkDeleting === "conditions"}
                    className="m-4"
                  />
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50/70 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                        {conditionSelection.active && (
                          <th className="py-4 pl-6 pr-2 w-10">
                            <SelectAllCheckbox selection={conditionSelection} />
                          </th>
                        )}
                        <th className="py-4 px-6">Condition Name Key</th>
                        <th className="py-4 px-6">Generated Slug String</th>
                        <th className="py-4 px-6 select-none font-mono">
                          Webflow Database ID
                        </th>
                        <th className="py-4 px-6 text-center">
                          Actions Management
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {conditionsList.map((item) => {
                        const data = item.fieldData || {};
                        return (
                          <tr
                            key={item.id}
                            className={`transition ${conditionSelection.isSelected(item.id) ? "bg-brand-50/50" : "hover:bg-slate-50"}`}
                          >
                            {conditionSelection.active && (
                              <td className="py-4 pl-6 pr-2">
                                <SelectCheckbox
                                  checked={conditionSelection.isSelected(item.id)}
                                  onChange={() => conditionSelection.toggle(item.id)}
                                  label={`Select ${data.name || "condition"}`}
                                />
                              </td>
                            )}
                            <td className="py-4 px-6 font-semibold text-gray-900 tracking-tight">
                              <div className="flex items-center gap-3">
                                {data["hero-image-desktop"]?.url ? (
                                  <img
                                    src={data["hero-image-desktop"].url}
                                    alt={data.name || ""}
                                    className="w-12 h-12 rounded-lg object-cover border border-gray-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-gray-100 border border-gray-200 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p>{data.name || "Untitled Row Entry"}</p>
                                  {data["modal-1-badge"] && (
                                    <p className="text-xs font-normal text-gray-400 truncate max-w-xs">
                                      {data["modal-1-badge"]}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-6 text-gray-500 font-mono text-xs">
                              {data.slug || "-"}
                            </td>
                            <td className="py-4 px-6 text-gray-400 select-all font-mono text-xs">
                              {item.id}
                            </td>
                            <td className="py-4 px-6 text-center">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  onClick={() => setSelectedConditionDetail(item)}
                                  className="p-2 text-brand hover:bg-brand-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="View Condition"
                                >
                                  <FaEye size={14} />
                                </button>
                                <button
                                  onClick={() => openEditCondition(item)}
                                  className="p-2 text-gray-600 hover:bg-gray-100 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Edit Condition"
                                >
                                  <FaEdit size={14} />
                                </button>
                                <button
                                  onClick={() => handleDeleteCondition(item.id)}
                                  className="p-2 text-red-500 hover:bg-red-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Delete Condition Mapping Model"
                                >
                                  <FaTrash size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MEDICAL RESEARCH DIGEST */}
        {activeTab === "ResearchDigest" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl border border-gray-200">
              <div>
                <h2 className="text-xl font-semibold text-gray-900 tracking-tight">
                  Research Digest & Podcasts
                </h2>
                <p className="text-sm text-gray-500">
                  Blog and podcast cards on the Research Digest page.
                </p>
              </div>
              <button
                onClick={openCreateBlog}
                className="bg-brand hover:bg-brand-600 text-white font-medium py-2.5 px-6 rounded-xl transition flex items-center gap-2 text-sm self-stretch sm:self-auto justify-center"
              >
                <FaPlus size={12} /> Create New Blog
              </button>
            </div>

            <BlogFiltersPanel
              filters={blogFilters}
              fields={blogFilterFields}
              collectionId={blogFilterCollectionId}
              loading={blogOptionsLoading}
              countsByFilter={blogFilterCounts}
              totalCount={blogsList.length}
              unlinkedCount={blogsLoading ? 0 : unlinkedBlogCount}
              activeFilter={blogFilterView}
              onSelect={setBlogFilterView}
              sharedWithTherapies={
                blogFilterCollectionId === THERAPY_CATEGORY_COLLECTION_ID
              }
              uploadImage={uploadImageToSupabase}
              publishOnSave={publishOnSave}
              onChanged={fetchBlogOptionsFromCms}
            />

            <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-gray-100 flex flex-wrap gap-3 justify-between items-center bg-gray-50/50">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  {blogFilterView === "all"
                    ? `Blogs (${blogsList.length})`
                    : `Showing ${visibleBlogs.length} of ${blogsList.length}`}
                </span>
                <div className="flex flex-wrap items-center gap-4">
                  <SelectModeButton
                    selection={blogSelection}
                    disabled={bulkDeleting === "blogs" || blogsUnpublishing}
                  />
                  <input
                    type="search"
                    value={blogSearch}
                    onChange={(e) => setBlogSearch(e.target.value)}
                    placeholder="Search title, author or condition"
                    className="w-64 max-w-full bg-white border border-gray-200 px-4 py-2 rounded-xl text-sm focus:outline-none focus:border-brand"
                  />
                  <button
                    onClick={fetchBlogsFromCms}
                    className="text-xs text-brand font-semibold hover:underline flex items-center gap-1"
                  >
                    <FaSync
                      size={10}
                      className={blogsLoading ? "animate-spin" : ""}
                    />{" "}
                    Refresh
                  </button>
                </div>
              </div>

              {blogsLoading && blogsList.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm space-y-2">
                  <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <p>Loading blogs from Webflow...</p>
                </div>
              ) : visibleBlogs.length === 0 ? (
                <div className="text-center py-16 text-gray-400 italic text-sm">
                  {blogsList.length === 0
                    ? "No blogs found."
                    : "No blogs match this filter or search."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <BulkActionBar
                    selection={blogSelection}
                    noun={blogSelection.count === 1 ? "blog" : "blogs"}
                    onDelete={handleBulkDeleteBlogs}
                    busy={bulkDeleting === "blogs"}
                    onUnpublish={handleBulkUnpublishBlogs}
                    unpublishCount={selectedLiveBlogs.length}
                    unpublishing={blogsUnpublishing}
                    className="m-4"
                  />
                  {/* Fixed layout: the Blog column takes the leftover width so the table never scrolls sideways */}
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50/70 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                        {blogSelection.active && (
                          <th className="py-4 pl-6 pr-0 w-12">
                            <SelectAllCheckbox selection={blogSelection} />
                          </th>
                        )}
                        <th
                          className={`py-4 pr-0 ${blogSelection.active ? "pl-2 w-10" : "pl-6 w-14"}`}
                        >
                          #
                        </th>
                        <th className="py-4 px-3">Blog</th>
                        <th className="py-4 px-3 w-40">Filter</th>
                        <th className="py-4 px-3 w-44">Author & Date</th>
                        <th className="py-4 px-2 w-32 text-center">Status</th>
                        <th className="py-4 pl-2 pr-6 w-48 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm">
                      {visibleBlogs.map((blog, index) => {
                        const data = blog.fieldData || {};
                        const thumb =
                          data.image?.url ||
                          data["podcast-cta-main"]?.url ||
                          data["blogs-mobile"]?.url ||
                          data["image-thumbnail-mobile"]?.url;
                        const tag = data["filter-tag"];
                        const filterItem = blogFilters.find((f) => f.id === tag);
                        const style = blogStyleLabels.get(data["cta-image"]);
                        const live = isItemLive(blog);
                        const unpublished = hasUnpublishedChanges(blog);
                        return (
                          <tr
                            key={blog.id}
                            className={`transition ${blogSelection.isSelected(blog.id) ? "bg-brand-50/50" : "hover:bg-slate-50"}`}
                          >
                            {blogSelection.active && (
                              <td className="py-4 pl-6 pr-0">
                                <SelectCheckbox
                                  checked={blogSelection.isSelected(blog.id)}
                                  onChange={() => blogSelection.toggle(blog.id)}
                                  label={`Select ${String(data.name ?? "").trim() || "blog"}`}
                                />
                              </td>
                            )}
                            <td
                              className={`py-4 pr-0 text-gray-400 text-xs font-medium tabular-nums ${blogSelection.active ? "pl-2" : "pl-6"}`}
                            >
                              {index + 1}
                            </td>
                            <td className="py-4 px-3">
                              <div className="flex items-center gap-3 min-w-0">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt=""
                                    className="w-11 h-11 object-cover rounded-lg border border-gray-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-lg bg-brand-50 text-brand flex items-center justify-center shrink-0 border border-brand-100">
                                    <FaRegNewspaper size={16} />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p
                                    className="font-semibold text-gray-900 tracking-tight truncate"
                                    title={String(data.name ?? "").trim() || undefined}
                                  >
                                    {String(data.name ?? "").trim() || "Untitled"}
                                  </p>
                                  <p className="text-xs text-gray-400 truncate">
                                    {[data["therapy-name"], style]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-3">
                              {filterItem ? (
                                <span className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 text-xs font-medium bg-gray-50 border border-gray-200 rounded-full text-gray-700 whitespace-nowrap overflow-hidden">
                                  {blogFilterColorKey && (
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor:
                                          filterItem.fieldData?.[blogFilterColorKey] ||
                                          "transparent",
                                      }}
                                    />
                                  )}
                                  <span className="truncate">{blogFilterLabels.get(tag)}</span>
                                </span>
                              ) : (
                                <span
                                  className="text-gray-300 italic text-xs whitespace-nowrap"
                                  title={tag || undefined}
                                >
                                  {tag ? "Not in filter list" : "None"}
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-3 text-gray-600">
                              <p
                                className="font-medium truncate"
                                title={String(data["authors-name"] ?? "").trim() || undefined}
                              >
                                {String(data["authors-name"] ?? "").trim() || "—"}
                              </p>
                              <p className="text-xs text-gray-400 truncate">
                                {data["time-to-read-2"] || ""}
                              </p>
                            </td>
                            <td className="py-4 px-2 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 border font-medium rounded-full text-xs ${!live || unpublished ? "text-amber-700 bg-amber-50 border-amber-200" : "text-green-700 bg-green-50 border-green-200"}`}
                                title={live && unpublished ? "Live, but the latest changes aren't published yet" : undefined}
                              >
                                {!live ? "Not published" : unpublished ? "Live · edited" : "Live"}
                              </span>
                            </td>
                            <td className="py-4 pl-2 pr-6 text-center">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  onClick={() => setSelectedBlogDetail(blog)}
                                  className="p-1.5 text-brand hover:bg-brand-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="View Blog"
                                >
                                  <FaEye size={14} />
                                </button>
                                <button
                                  onClick={() => openEditBlog(blog)}
                                  className="p-1.5 text-gray-600 hover:bg-gray-100 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Edit Blog"
                                >
                                  <FaEdit size={14} />
                                </button>
                                {data["redireciton-links"] && (
                                  <a
                                    href={data["redireciton-links"]}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="p-1.5 text-gray-600 hover:bg-gray-100 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                    title="Open Link"
                                  >
                                    <FaGlobe size={14} />
                                  </a>
                                )}
                                {live && (
                                  <button
                                    onClick={() => unpublishBlogs([blog])}
                                    disabled={blogsUnpublishing || bulkDeleting === "blogs"}
                                    className="p-1.5 text-amber-600 hover:bg-amber-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center disabled:opacity-40"
                                    title="Unpublish Blog"
                                  >
                                    <FaEyeSlash size={14} />
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeleteBlog(blog)}
                                  className="p-1.5 text-red-500 hover:bg-red-50 border border-transparent hover:border-gray-200 rounded-xl transition inline-flex items-center"
                                  title="Delete Blog"
                                >
                                  <FaTrash size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI ROADMAP ASSESSMENT DIRECTORY SECTION */}
        {activeTab === "AiRoadmap" && (
          <div className="space-y-6">
            <div className="bg-white border border-gray-200 rounded-3xl p-6">
              <div className="border-b border-gray-100 pb-4 mb-6">
                <h2 className="text-xl font-medium text-gray-800">
                  Saved Cognitive Screening Records
                </h2>
                <p className="text-gray-400 text-xs mt-1">
                  Cross-reference clinical diagnostics assessment histories
                  across verified users profile models.
                </p>
              </div>

              {roadmapsList.length === 0 ? (
                <p className="text-gray-500 italic py-6 text-sm">
                  No clinical assessment roadmaps committed to database rows
                  registries.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                        <th className="py-4 px-6">User Name</th>
                        <th className="py-4 px-6">Email Address</th>
                        <th className="py-4 px-6 text-center">
                          Diagnostic Profile Target
                        </th>
                        <th className="py-4 px-6 text-center">
                          Action Controls
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-sm text-gray-800">
                      {roadmapsList.map((rm) => {
                        const matchUser = allUsersList.find(
                          (u) => u.id === rm.user_id,
                        );
                        const rawClassification = rm.classification || "ND";
                        return (
                          <tr
                            key={rm.user_id}
                            className="hover:bg-slate-50/80 transition"
                          >
                            <td className="py-4 px-6 font-semibold text-gray-900">
                              {matchUser?.name || "Anonymous Guest"}
                            </td>
                            <td className="py-4 px-6 text-gray-500 font-medium">
                              {matchUser?.email || "No Email Provided"}
                            </td>
                            <td className="py-4 px-6 text-center">
                              <span
                                className={`inline-block font-semibold px-3 py-1 rounded-full text-xs uppercase ${
                                  rawClassification === "NT"
                                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                                    : "bg-blue-50 text-blue-700 border border-blue-200"
                                }`}
                              >
                                {getClassificationText(rawClassification)}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-center">
                              <button
                                onClick={() =>
                                  setRoadmapModalUser({
                                    mapData: rm,
                                    profile: matchUser,
                                  })
                                }
                                className="bg-brand-50 border border-brand-100 text-brand py-1.5 px-4 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 hover:bg-brand-100 transition"
                              >
                                <FaClipboardList size={12} /> Recommendation
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* OVERLAY DRILLDOWN MODAL DIALOG */}
            {roadmapModalUser && (
              <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4 backdrop-blur-[1px]">
                <div className="bg-white w-full max-w-4xl rounded-3xl shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
                  {/* MODAL HEADER WITH ACTION BUTTONS */}
                  <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-800 tracking-tight">
                        Recommendation Overview Panel
                      </h3>
                      <p className="text-xs text-gray-400">
                        Cognitive profile assessment report and interventions
                        breakdown
                      </p>
                    </div>

                    {/* 🌟 ACTION BUTTONS TOOLBAR */}
                    <div className="flex items-center gap-2">
                      {/* Download PDF Button */}
                      <button
                        onClick={() =>
                          generateRoadmapPdf(
                            roadmapModalUser.profile,
                            roadmapModalUser.mapData,
                          )
                        }
                        className="bg-brand-50 hover:bg-brand-100 border border-brand-200 text-brand font-semibold text-xs py-2 px-3.5 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        title="Export Report to Local PDF File"
                      >
                        <FaDownload size={12} />
                        <span>Download PDF</span>
                      </button>

                      {/* Email PDF Button */}
                      <button
                        disabled={isSendingEmail}
                        onClick={() =>
                          emailRoadmapPdf(
                            roadmapModalUser.profile,
                            roadmapModalUser.mapData,
                          )
                        }
                        className="bg-brand hover:bg-brand-600 text-white font-semibold text-xs py-2 px-3.5 rounded-xl transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                        title="Send PDF Report directly to user via email"
                      >
                        <FaFilePdf size={12} />
                        <span>
                          {isSendingEmail ? "Dispatching..." : "Email PDF"}
                        </span>
                      </button>

                      {/* Close Modal Button */}
                      <button
                        onClick={() => setRoadmapModalUser(null)}
                        className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition ml-1"
                      >
                        <FaTimes size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="p-6 overflow-y-auto space-y-6 text-sm">
                    <div className="bg-slate-50 border border-gray-100 rounded-2xl p-4 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                        <div>
                          <h4 className="text-base font-bold text-gray-900">
                            {roadmapModalUser.profile?.name ||
                              "Anonymous Guest"}
                          </h4>
                          <p className="text-xs text-gray-500 font-medium font-sans mt-0.5">
                            {roadmapModalUser.profile?.email ||
                              "Unregistered Context Link"}
                          </p>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="text-xs font-bold text-gray-400 uppercase block tracking-wider">
                            Classification Profile
                          </span>
                          <span className="font-extrabold text-brand text-sm">
                            {getClassificationText(
                              roadmapModalUser.mapData?.classification,
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Assessment Domain Table */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block pl-1">
                        Metrics Domains Breakdown
                      </span>
                      <div className="border border-gray-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#E0F2FE]/40 border-b border-gray-200 text-gray-500 text-xs font-bold uppercase tracking-wider">
                              <th className="py-3 px-5 font-semibold">
                                Domain
                              </th>
                              <th className="py-3 px-5 text-center font-semibold">
                                Domain Type
                              </th>
                              <th className="py-3 px-5 text-center font-semibold">
                                Score
                              </th>
                              <th className="py-3 px-5 text-center font-semibold">
                                Severity
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 text-xs text-gray-700">
                            {(
                              roadmapModalUser.mapData?.mapped_domains || []
                            ).map((item, idx) => (
                              <tr
                                key={idx}
                                className="hover:bg-slate-50/50 transition"
                              >
                                <td className="py-4 px-5 font-semibold text-gray-800">
                                  {item.domain}
                                </td>
                                <td className="py-4 px-5 text-center">
                                  <span className="inline-block text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                                    {item.domain_type || "Spine"}
                                  </span>
                                </td>
                                <td className="py-4 px-5 text-center text-gray-600 font-semibold bg-slate-50/20">
                                  {item.score}%
                                </td>
                                <td className="py-4 px-5 text-center">
                                  <span
                                    className={`inline-block font-bold px-2.5 py-1 rounded-lg text-[10px] uppercase tracking-wide ${
                                      item.severity === "High"
                                        ? "bg-cocoa-100 text-cocoa-700 border border-cocoa-200"
                                        : item.severity === "Moderate"
                                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                                          : "bg-green-50 text-green-700 border border-green-100"
                                    }`}
                                  >
                                    {item.severity || "Low"}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Recommendations Section for aggregated_therapies */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
                        <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                          <FaBrain className="text-emerald-600" size={14} />
                          RECOMMENDATIONS
                        </h4>
                        <span className="text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
                          {
                            (
                              roadmapModalUser.mapData?.aggregated_therapies ||
                              []
                            ).length
                          }{" "}
                          Total Therapies
                        </span>
                      </div>

                      {roadmapModalUser.mapData?.aggregated_therapies &&
                      roadmapModalUser.mapData.aggregated_therapies.length >
                        0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {roadmapModalUser.mapData.aggregated_therapies.map(
                            (item, index) => (
                              <div
                                key={index}
                                className="bg-white border border-slate-200/80 rounded-xl p-3.5 space-y-2 shadow-xs hover:border-emerald-200 transition flex flex-col justify-between"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-sm text-slate-900">
                                    {item.therapy}
                                  </span>
                                  {item.relevance &&
                                    item.relevance.length > 0 && (
                                      <div className="flex gap-1 flex-wrap justify-end">
                                        {item.relevance.map((rel, rIdx) => (
                                          <span
                                            key={rIdx}
                                            className={`px-2 py-0.5 rounded font-bold text-[9px] uppercase tracking-wider ${
                                              rel === "Primary"
                                                ? "bg-brand-50 text-brand-700 border border-brand-200"
                                                : rel === "Secondary"
                                                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                                                  : "bg-cocoa-50 text-cocoa-700 border border-cocoa-200"
                                            }`}
                                          >
                                            {rel}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                </div>

                                <div className="pt-1 border-t border-slate-100">
                                  <span className="text-[10px] text-slate-400 font-medium block mb-1">
                                    Mapped Domains:
                                  </span>
                                  {Array.isArray(item.domains) &&
                                  item.domains.length > 0 ? (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {item.domains.map((dom, dIdx) => (
                                        <span
                                          key={dIdx}
                                          className="bg-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-md"
                                        >
                                          {dom}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[10px]">
                                      N/A
                                    </span>
                                  )}
                                </div>
                              </div>
                            ),
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic text-center py-3 bg-slate-50 border border-slate-200/60 rounded-xl">
                          No aggregated therapies provided for this profile.
                        </p>
                      )}
                    </div>

                    {/* Practitioner Assignment controls */}
                    <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-4 mt-2 text-left space-y-2 w-full">
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">
                        Assign & Route Profile to Expert Practitioner Node
                        Ledger
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          onFocus={fetchLivePractitionersList}
                          onChange={(e) =>
                            (roadmapModalUser.targetCtxPractitionerId =
                              e.target.value)
                          }
                          className="flex-1 bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs focus:outline-none focus:border-brand text-gray-700 font-medium h-10"
                        >
                          <option value="">
                            -- Select Active Practitioner Target to Share Data
                            --
                          </option>
                          {allLivePractitioners.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} —{" "}
                              {p.specialization || "General Care Specialist"}
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={isAssigningId !== null}
                          onClick={() =>
                            handleSendToPractitioner(
                              roadmapModalUser.mapData.user_id,
                              roadmapModalUser.mapData.user_id,
                              roadmapModalUser.targetCtxPractitionerId,
                            )
                          }
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs py-2 px-4 rounded-xl transition duration-150 h-10 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isAssigningId === roadmapModalUser.mapData.user_id
                            ? "Syncing..."
                            : "Send to Practitioner"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* REMAINDER SYSTEM MODALS */}
      {/* {editingPost && (
        <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4 backdrop-blur-[1px]">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-medium text-gray-800">
                Review Testimonial / Review
              </h2>
              <button
                onClick={() => setEditingPost(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <FaTimes size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Display Username
                </label>
                <input
                  type="text"
                  required
                  value={editingPost.username}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, username: e.target.value })
                  }
                  className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Header Label
                  </label>
                  <input
                    type="text"
                    value={editingPost.header || ""}
                    onChange={(e) =>
                      setEditingPost({ ...editingPost, header: e.target.value })
                    }
                    placeholder="Set descriptive header"
                    className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Tag Group Mapping
                  </label>
                  <select
                    value={editingPost.tag_id || ""}
                    onChange={(e) =>
                      setEditingPost({
                        ...editingPost,
                        tag_id: e.target.value || null,
                      })
                    }
                    className="w-full bg-white border border-gray-200 px-4 py-2.5 rounded-xl focus:border-brand focus:outline-none text-sm text-gray-800"
                  >
                    <option value="">-- No Tag (Clear) --</option>
                    {tagsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Content Body Post Text
                </label>
                <textarea
                  rows="4"
                  required
                  value={editingPost.content}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, content: e.target.value })
                  }
                  className="w-full bg-white border border-gray-200 p-4 rounded-xl focus:border-brand focus:outline-none"
                />
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingPost(null)}
                  className="px-5 py-2 border rounded-xl text-gray-500"
                >
                  Dismiss
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-brand text-white rounded-xl"
                >
                  Save & Sync
                </button>
              </div>
            </form>
          </div>
        </div>
      )} */}

      {editingPost && (
        <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4 backdrop-blur-[1px]">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-medium text-gray-800">
                Review Testimonial / Review
              </h2>
              <button
                onClick={() => setEditingPost(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <FaTimes size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Display Username
                </label>
                <input
                  type="text"
                  required
                  value={editingPost.username}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, username: e.target.value })
                  }
                  className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Header Label
                  </label>
                  <input
                    type="text"
                    value={editingPost.header || ""}
                    onChange={(e) =>
                      setEditingPost({ ...editingPost, header: e.target.value })
                    }
                    placeholder="Set descriptive header"
                    className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Tag Group Mapping
                  </label>
                  <select
                    value={editingPost.tag_id || ""}
                    onChange={(e) =>
                      setEditingPost({
                        ...editingPost,
                        tag_id: e.target.value || null,
                      })
                    }
                    className="w-full bg-white border border-gray-200 px-4 py-2.5 rounded-xl focus:border-brand focus:outline-none text-sm text-gray-800"
                  >
                    <option value="">-- No Tag (Clear) --</option>
                    {tagsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 🎬 CONDITIONAL RENDER: VIDEO PREVIEW OR TEXT BODY */}
              {editingPost.video_url ? (
                <div className="space-y-3 bg-cocoa-50/50 p-4 rounded-2xl border border-cocoa-100">
                  <div className="flex justify-between items-center">
                    <label className="block text-xs font-bold text-cocoa-900 uppercase tracking-wider">
                      Video Asset Preview
                    </label>
                    <span className="text-[10px] bg-cocoa-100 text-cocoa-700 px-2 py-0.5 rounded font-bold uppercase">
                      Video Post
                    </span>
                  </div>

                  {/* Video Player */}
                  <div className="relative w-full rounded-xl overflow-hidden bg-black max-h-64 border border-gray-200">
                    <video
                      src={editingPost.video_url}
                      poster={editingPost.thumbnail_url || undefined}
                      controls
                      className="w-full h-full max-h-64 object-contain"
                    />
                  </div>

                  {/* Direct Link */}
                  <div className="flex items-center justify-between text-xs">
                    <a
                      href={editingPost.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline truncate max-w-md"
                    >
                      🔗 {editingPost.video_url}
                    </a>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Content Body Post Text
                  </label>
                  <textarea
                    rows="4"
                    required
                    value={editingPost.content || ""}
                    onChange={(e) =>
                      setEditingPost({
                        ...editingPost,
                        content: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-gray-200 p-4 rounded-xl focus:border-brand focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingPost(null)}
                  className="px-5 py-2 border rounded-xl text-gray-500"
                >
                  Dismiss
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-brand text-white rounded-xl"
                >
                  Save & Sync
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isTestimonialModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4 backdrop-blur-[1px]">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-medium text-gray-800">
                Create Hub Post / Testimonial
              </h2>
              <button
                onClick={() => setIsTestimonialModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <FaTimes size={20} />
              </button>
            </div>

            {/* FIXED: Form tag added around inputs */}
            <form
              onSubmit={handleCreateTestimonial}
              className="p-6 overflow-y-auto space-y-4 text-sm"
            >
              {/* POST TYPE SELECTION TOGGLE */}
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  Select Post Format *
                </label>
                <div className="grid grid-cols-2 gap-3 bg-gray-100 p-1.5 rounded-xl">
                  <button
                    type="button"
                    onClick={() =>
                      setNewTestimonialForm({
                        ...newTestimonialForm,
                        post_type: "text",
                      })
                    }
                    className={`py-2 text-xs font-bold rounded-lg transition ${
                      newTestimonialForm.post_type === "text"
                        ? "bg-white text-brand shadow-xs"
                        : "text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Standard Text Card
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewTestimonialForm({
                        ...newTestimonialForm,
                        post_type: "video",
                      })
                    }
                    className={`py-2 text-xs font-bold rounded-lg transition ${
                      newTestimonialForm.post_type === "video"
                        ? "bg-white text-brand shadow-xs"
                        : "text-gray-500 hover:text-gray-700"
                    }`}
                  >
                    Video Experience Card
                  </button>
                </div>
              </div>

              {/* AUTHOR NAME */}
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                  Author Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Jane Doe"
                  value={newTestimonialForm.username}
                  onChange={(e) =>
                    setNewTestimonialForm({
                      ...newTestimonialForm,
                      username: e.target.value,
                    })
                  }
                  className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                />
              </div>

              {/* HEADER & TAG */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Header Text *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Amazing platform UI"
                    value={newTestimonialForm.header}
                    onChange={(e) =>
                      setNewTestimonialForm({
                        ...newTestimonialForm,
                        header: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-gray-200 px-4 py-2 rounded-xl focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Tag Value *
                  </label>
                  <select
                    value={newTestimonialForm.tag_id || ""}
                    onChange={(e) =>
                      setNewTestimonialForm({
                        ...newTestimonialForm,
                        tag_id: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-gray-200 px-4 py-2.5 rounded-xl focus:border-brand focus:outline-none text-sm text-gray-800"
                  >
                    <option value="">-- Choose Assigned Tag --</option>
                    {tagsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* TEXT POST TYPE: CONTENT REVIEW TEXT */}
              {newTestimonialForm.post_type === "text" && (
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                    Content Review Text *
                  </label>
                  <textarea
                    rows="5"
                    required
                    placeholder="Write comprehensive feedback review content..."
                    value={newTestimonialForm.content}
                    onChange={(e) =>
                      setNewTestimonialForm({
                        ...newTestimonialForm,
                        content: e.target.value,
                      })
                    }
                    className="w-full bg-white border border-gray-200 p-4 rounded-xl focus:border-brand focus:outline-none"
                  />
                </div>
              )}

              {/* VIDEO POST TYPE: VIDEO FILE & THUMBNAIL UPLOAD */}
              {newTestimonialForm.post_type === "video" && (
                <div className="space-y-4 bg-cocoa-50/50 p-4 rounded-2xl border border-cocoa-100">
                  <div>
                    <label className="block text-xs font-bold text-cocoa-900 uppercase tracking-wider mb-1">
                      Video Media Asset *
                    </label>
                    <input
                      type="file"
                      required={!newTestimonialForm.video_url}
                      accept="video/*"
                      onChange={async (e) => {
                        const file = e.target.files[0];
                        if (file) {
                          setNewTestimonialForm((prev) => ({
                            ...prev,
                            video_url: "Uploading...",
                          }));
                          const url = await uploadVideoToSupabase(file);
                          setNewTestimonialForm((prev) => ({
                            ...prev,
                            video_url: url || "",
                          }));
                        }
                      }}
                      className="w-full bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs"
                    />
                    {newTestimonialForm.video_url && (
                      <p className="text-xs text-brand-600 mt-1 truncate font-medium">
                        {newTestimonialForm.video_url === "Uploading..."
                          ? "Uploading video asset..."
                          : `✓ Uploaded: ${newTestimonialForm.video_url}`}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-cocoa-900 uppercase tracking-wider mb-1">
                      Thumbnail Cover Image (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files[0];
                        if (file) {
                          setNewTestimonialForm((prev) => ({
                            ...prev,
                            thumbnail_url: "Uploading...",
                          }));
                          const url = await uploadThumbnailToSupabase(file);
                          setNewTestimonialForm((prev) => ({
                            ...prev,
                            thumbnail_url: url || "",
                          }));
                        }
                      }}
                      className="w-full bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs"
                    />
                    {newTestimonialForm.thumbnail_url && (
                      <p className="text-xs text-green-600 mt-1 truncate font-medium">
                        {newTestimonialForm.thumbnail_url === "Uploading..."
                          ? "Uploading thumbnail asset..."
                          : `✓ Uploaded: ${newTestimonialForm.thumbnail_url}`}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* FIXED: Form Actions / Submit buttons restored */}
              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsTestimonialModalOpen(false)}
                  className="px-5 py-2 border rounded-xl text-gray-500 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    newTestimonialForm.video_url === "Uploading..." ||
                    newTestimonialForm.thumbnail_url === "Uploading..."
                  }
                  className="px-6 py-2 bg-brand text-white font-medium rounded-xl hover:bg-brand-600 transition disabled:opacity-50"
                >
                  Publish Live
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedUser && (
        <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4 backdrop-blur-[1px]">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-medium text-gray-800">
                User Profile Card Summary
              </h2>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <FaTimes size={20} />
              </button>
            </div>
            <div className="p-6 space-y-5 text-sm">
              <div className="flex items-center gap-4 border-b pb-4 border-gray-100">
                <div
                  className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold ${selectedUser.isSubscribed ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}
                >
                  {selectedUser.name
                    ? selectedUser.name.charAt(0).toUpperCase()
                    : "?"}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">
                    {selectedUser.name}
                  </h3>
                  <p className="text-gray-500">{selectedUser.email}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
                    Database Reference Account Key
                  </h4>
                  <p className="font-mono text-xs bg-gray-50 border p-2 rounded-md select-all truncate">
                    {selectedUser.id}
                  </p>
                </div>
                <div>
                  <h4 className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
                    Platform Registration Date
                  </h4>
                  <p className="text-gray-800 p-2 bg-gray-50 rounded-md border">
                    {selectedUser.created_at
                      ? new Date(selectedUser.created_at).toLocaleDateString(
                          "en-US",
                          { year: "numeric", month: "long", day: "numeric" },
                        )
                      : "N/A"}
                  </p>
                </div>
              </div>
              <div className="border-t pt-4 border-gray-100">
                <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
                  Subscription Status Overview Details
                </h3>
                {selectedUser.subscription ? (
                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 space-y-2.5">
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs font-medium uppercase tracking-wider">
                        Plan Name Tier:
                      </span>
                      <span className="font-bold text-brand-600 capitalize text-xs">
                        {selectedUser.subscription.plan}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs font-medium uppercase tracking-wider">
                        Stripe Status Field:
                      </span>
                      <span
                        className={`font-semibold text-xs px-2 py-0.5 rounded-full ${selectedUser.isSubscribed ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
                      >
                        {selectedUser.subscription.status}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs font-medium uppercase tracking-wider">
                        Access Period Expiration End Date:
                      </span>
                      <span className="font-medium text-gray-900 text-xs">
                        {selectedUser.subscription.current_period_end
                          ? new Date(
                              selectedUser.subscription.current_period_end,
                            ).toLocaleString("en-US", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : "Continuous Access / Lifelong Tier"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-red-50/50 rounded-xl border border-red-100 text-center">
                    <p className="text-sm text-gray-500 font-medium italic">
                      This user has not initiated premium checkouts or active
                      subscriptions on this platform profile record.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedPractitioner && (
        <div className="fixed inset-0 bg-black/60 z-50 flex justify-center items-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h2 className="text-xl font-bold text-gray-800">
                Practitioner Review
              </h2>
              <button
                onClick={() => setSelectedPractitioner(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <FaTimes size={20} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
              <div className="flex gap-6 items-center border-b pb-6 border-gray-100">
                {selectedPractitioner.image?.url ? (
                  <img
                    src={selectedPractitioner.image.url}
                    alt="Profile"
                    className="w-24 h-24 object-cover rounded-full border-2 border-brand-100 shadow-sm"
                  />
                ) : (
                  <div className="w-24 h-24 bg-gray-200 rounded-full flex items-center justify-center text-gray-400">
                    No Image
                  </div>
                )}
                <div>
                  <h3 className="text-2xl font-bold text-gray-900">
                    {selectedPractitioner.name}
                  </h3>
                  <p className="text-brand-600 font-medium">
                    {selectedPractitioner.specialization}
                  </p>
                  <p className="text-gray-500 text-xs mt-1 font-mono">
                    ID: {selectedPractitioner.id}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Education
                  </h4>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {selectedPractitioner.education || "N/A"}
                  </p>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Therapies Offered
                  </h4>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {selectedPractitioner["therapies-offered"] || "N/A"}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Experience
                  </h4>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {selectedPractitioner.experience || "N/A"}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Approach to Care
                  </h4>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {selectedPractitioner["approach-to-care"] || "N/A"}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Research Papers
                  </h4>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {selectedPractitioner["research-papers"] || "N/A"}
                  </p>
                </div>
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  Certificates
                </h4>
                {selectedPractitioner["certificate-images"] &&
                selectedPractitioner["certificate-images"].length > 0 ? (
                  <div className="flex gap-4 flex-wrap mt-2">
                    {selectedPractitioner["certificate-images"].map(
                      (cert, index) => (
                        <a
                          key={index}
                          href={cert.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative group h-32 block rounded-xl overflow-hidden shadow-sm hover:shadow-md transition bg-gray-50 cursor-pointer"
                        >
                          <img
                            src={cert.url}
                            alt={`Certificate ${index + 1}`}
                            className="h-full object-contain transition duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 backdrop-blur-[1px]">
                            <span className="text-white text-xs font-medium bg-black/60 px-2.5 py-1.5 rounded-lg border border-white/20 tracking-wide shadow-sm">
                              Open Certificate
                            </span>
                          </div>
                        </a>
                      ),
                    )}
                  </div>
                ) : (
                  <p className="text-gray-500 italic bg-gray-50 p-3 rounded-lg border border-gray-100">
                    No certificates uploaded.
                  </p>
                )}
              </div>
            </div>
            {practitionerSubTab === "pending" && (
              <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3">
                <button
                  disabled={actionProcessingId !== null}
                  onClick={() =>
                    handleReviewAction(selectedPractitioner.id, "reject")
                  }
                  className="bg-red-100 text-red-700 py-2 px-6 rounded-xl font-semibold hover:bg-red-200 transition disabled:opacity-50"
                >
                  Reject Application
                </button>
                <button
                  disabled={actionProcessingId !== null}
                  onClick={() =>
                    handleReviewAction(selectedPractitioner.id, "approve")
                  }
                  className="bg-green-500 text-white py-2 px-8 rounded-xl font-semibold hover:bg-green-600 transition disabled:opacity-50"
                >
                  {actionProcessingId === selectedPractitioner.id
                    ? "Processing..."
                    : "Approve Practitioner"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedTherapyDetail && (
        <CmsItemViewModal
          item={selectedTherapyDetail}
          sections={THERAPY_SECTIONS}
          header={THERAPY_VIEW_HEADER}
          itemLabel="therapy"
          selectLabels={{ "main-categories": therapyCategoryLabels }}
          publishing={therapySaving}
          onPublish={handlePublishTherapy}
          onEdit={openEditTherapy}
          onClose={() => setSelectedTherapyDetail(null)}
        />
      )}

      {isTherapyFormOpen && (
        <CmsItemFormModal
          sections={THERAPY_SECTIONS}
          form={therapyForm}
          setForm={setTherapyForm}
          editingItem={editingTherapy}
          itemLabel="therapy"
          thumbKey="image-hero-desktop"
          selectOptions={{
            "main-categories": therapyCategoryOptions.map((item) => ({
              value: item.id,
              label: item.fieldData?.name || item.id,
            })),
          }}
          uploadImage={uploadImageToSupabase}
          publishOnSave={publishOnSave}
          setPublishOnSave={setPublishOnSave}
          saving={therapySaving}
          onSave={handleSaveTherapy}
          onClose={() => setIsTherapyFormOpen(false)}
        />
      )}

      {selectedBlogDetail && (
        <CmsItemViewModal
          item={selectedBlogDetail}
          sections={BLOG_SECTIONS}
          header={BLOG_VIEW_HEADER}
          itemLabel="blog"
          selectLabels={{
            "filter-tag": blogFilterLabels,
            "cta-image": blogStyleLabels,
          }}
          publishing={blogSaving}
          onPublish={handlePublishBlog}
          onEdit={openEditBlog}
          onClose={() => setSelectedBlogDetail(null)}
        />
      )}

      {isBlogFormOpen && (
        <CmsItemFormModal
          sections={BLOG_SECTIONS}
          form={blogForm}
          setForm={setBlogForm}
          editingItem={editingBlog}
          itemLabel="blog"
          thumbKey="image"
          selectOptions={{
            "filter-tag": blogFilters.map((item) => ({
              value: item.id,
              label: blogFilterLabels.get(item.id),
            })),
            "cta-image": blogStyles.map((item) => ({
              value: item.id,
              label: blogStyleLabels.get(item.id),
            })),
          }}
          uploadImage={uploadImageToSupabase}
          publishOnSave={publishOnSave}
          setPublishOnSave={setPublishOnSave}
          saving={blogSaving}
          onSave={handleSaveBlog}
          onClose={() => setIsBlogFormOpen(false)}
        />
      )}

      {selectedConditionDetail && (
        <CmsItemViewModal
          item={selectedConditionDetail}
          sections={CONDITION_SECTIONS}
          header={CONDITION_VIEW_HEADER}
          itemLabel="condition"
          publishing={conditionsLoading}
          onPublish={handlePublishCondition}
          onEdit={openEditCondition}
          onClose={() => setSelectedConditionDetail(null)}
        />
      )}

      {isCreateConditionModalOpen && (
        <CmsItemFormModal
          sections={CONDITION_SECTIONS}
          extraPanels={[
            {
              key: "celebrities",
              title: "Celebrities",
              subtitle: editingCondition
                ? `${celebritiesForCondition(celebritiesList, editingCondition.fieldData?.name).length} in the carousel`
                : "Meet the Changemakers",
              content: (
                <CelebritiesPanel
                  conditionName={editingCondition?.fieldData?.name}
                  celebrities={celebritiesList}
                  loading={celebritiesLoading}
                  uploadImage={uploadImageToSupabase}
                  publishOnSave={publishOnSave}
                  onChanged={fetchCelebritiesFromCms}
                />
              ),
            },
          ]}
          form={newConditionForm}
          setForm={setNewConditionForm}
          editingItem={editingCondition}
          itemLabel="condition"
          thumbKey="hero-image-desktop"
          uploadImage={uploadImageToSupabase}
          publishOnSave={publishOnSave}
          setPublishOnSave={setPublishOnSave}
          saving={conditionsLoading}
          onSave={handleSaveCondition}
          onClose={() => setIsCreateConditionModalOpen(false)}
        />
      )}
    </main>
  );
};

export default Dashboard;


