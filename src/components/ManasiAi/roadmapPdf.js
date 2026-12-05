import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logoUrl from "../../assets/logo-cropped.png";

// Builds the branded roadmap report PDF used by the admin and practitioner
// dashboards: a cover page, then the profiled person's details, their domain
// scores, the recommended therapies and (optionally) practitioner notes.

// A4 portrait, in millimetres
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 20;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_TOP = 30;
const CONTENT_BOTTOM = PAGE_H - 24;

// ManaScience theme (see the @theme block in src/index.css)
const COLORS = {
  brand: [183, 113, 69], // brand #b77145
  cocoa: [104, 39, 11], // brand-800 #68270b
  ink: [60, 32, 21], // brand-900 #3c2015
  muted: [138, 115, 102], // brand-muted #8a7366
  cream: [250, 244, 232], // cream #faf4e8
  paper: [253, 249, 243], // paper #fdf9f3
  tint: [245, 230, 218], // brand-100 #f5e6da
  tintStrong: [235, 205, 182], // brand-200 #ebcdb6
  white: [255, 255, 255],
};

// logo-cropped.png is 2168 x 404
const LOGO_RATIO = 404 / 2168;

// ---------- Logo ----------

let logoPromise;

// The logo as a PNG data URL, loaded once; null if it can't be loaded, in
// which case the report shows the name as text instead.
// Whatever the server returns is decoded and re-encoded through a canvas, so
// jsPDF always gets a genuine PNG: on the published site the asset URL can
// serve another format (or an HTML page), which made addImage throw
// "wrong PNG signature" and abort the whole PDF.
const loadLogo = () => {
  logoPromise ??= fetch(logoUrl)
    .then((res) => {
      if (!res.ok) throw new Error(`Logo request failed: ${res.status}`);
      return res.blob();
    })
    .then((blob) => createImageBitmap(blob))
    .then((bitmap) => {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close?.();
      return canvas.toDataURL("image/png");
    })
    .catch((err) => {
      console.error("Couldn't load the logo for the roadmap PDF:", err);
      logoPromise = undefined; // try again next time
      return null;
    });
  return logoPromise;
};

// ---------- Data helpers ----------

export const classificationLabel = (code) => {
  const clean = (code || "").toString().trim().toUpperCase();
  if (clean === "ND" || clean === "NEURODIVERGENT") return "Neurodivergent";
  if (clean === "NT" || clean === "NEUROTYPICAL") return "Neurotypical";
  return code || "Not classified";
};

const severityColor = (severity) => {
  const value = (severity || "").toString().toLowerCase();
  if (/severe|high|significant/.test(value)) return [168, 52, 38];
  if (/moderate|medium/.test(value)) return [196, 104, 32];
  if (/mild/.test(value)) return [170, 124, 22];
  if (/low|minimal|none|typical/.test(value)) return [58, 120, 78];
  return COLORS.ink;
};

const formatDate = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const present = (value) =>
  value !== null && value !== undefined && `${value}`.trim() !== "" && value !== "N/A";

export const roadmapPdfFileName = (profile) => {
  const name = (profile?.name || "User").trim().replace(/[^\w-]+/g, "_");
  return `Roadmap_Report_${name || "User"}.pdf`;
};

// The PDF as a bare base64 string, as the send-roadmap-email function expects
export const roadmapPdfBase64 = (doc) =>
  doc.output("datauristring").split(",")[1];

// ---------- Drawing helpers ----------

// Text with extra letter spacing, centred on the page
const spacedCentered = (doc, text, y, spacing) => {
  const width = doc.getTextWidth(text) + spacing * (text.length - 1);
  doc.text(text, (PAGE_W - width) / 2, y, { charSpace: spacing });
};

const drawLogo = (doc, logo, x, y, width, { center = false } = {}) => {
  const height = width * LOGO_RATIO;
  const left = center ? (PAGE_W - width) / 2 : x;
  if (logo) {
    try {
      doc.addImage(logo, "PNG", left, y, width, height);
      return;
    } catch (err) {
      // Never let a bad logo stop the report; fall back to the text mark
      console.error("Couldn't draw the logo in the roadmap PDF:", err);
    }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(height * 2.2);
  doc.setTextColor(...COLORS.brand);
  doc.text("MANASCIENCE", center ? PAGE_W / 2 : x, y + height * 0.8, {
    align: center ? "center" : "left",
  });
};

const drawCover = (doc, { logo, name, date, classification }) => {
  doc.setFillColor(...COLORS.cream);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // Soft overlapping circles along the bottom edge
  doc.saveGraphicsState();
  doc.setGState(new doc.GState({ opacity: 0.55 }));
  [
    [18, 300, 58, COLORS.tintStrong],
    [92, 322, 80, COLORS.tint],
    [168, 296, 62, COLORS.tintStrong],
    [212, 262, 34, COLORS.tint],
    [60, 262, 22, COLORS.tint],
  ].forEach(([x, y, r, color]) => {
    doc.setFillColor(...color);
    doc.circle(x, y, r, "F");
  });
  doc.setGState(new doc.GState({ opacity: 0.18 }));
  doc.setFillColor(...COLORS.brand);
  doc.circle(140, 312, 46, "F");
  doc.circle(-6, 270, 26, "F");
  doc.setGState(new doc.GState({ opacity: 0.5 }));
  doc.setDrawColor(...COLORS.brand);
  doc.setLineWidth(0.3);
  doc.circle(118, 300, 58, "S");
  doc.circle(40, 286, 30, "S");
  doc.restoreGraphicsState();

  drawLogo(doc, logo, 0, 52, 96, { center: true });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(28);
  doc.setTextColor(...COLORS.cocoa);
  doc.text("Cognitive Profile Roadmap", PAGE_W / 2, 108, { align: "center" });

  doc.setFontSize(13);
  doc.setTextColor(...COLORS.brand);
  doc.text("Personalised Assessment Report", PAGE_W / 2, 119, {
    align: "center",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.cocoa);
  spacedCentered(doc, "STRICTLY CONFIDENTIAL", 129, 1.2);

  // Divider band
  doc.setFillColor(...COLORS.brand);
  doc.rect(MARGIN + 12, 138, CONTENT_W - 24, 1.4, "F");
  doc.setFillColor(...COLORS.tintStrong);
  doc.rect(MARGIN + 12, 141.2, CONTENT_W - 24, 0.7, "F");

  // Who and when
  let y = 165;
  [
    ["NAME", name],
    ["ASSESSMENT DATE", date],
    ["CLASSIFICATION", classification],
  ].forEach(([label, value]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.brand);
    spacedCentered(doc, label, y, 0.8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(13);
    doc.setTextColor(...COLORS.ink);
    doc.text(value, PAGE_W / 2, y + 6.5, { align: "center" });
    y += 17;
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.cocoa);
  doc.text(
    `© ${new Date().getFullYear()} ManaScience · All rights reserved`,
    PAGE_W / 2,
    PAGE_H - 10,
    { align: "center" },
  );
};

// Header and footer on every page after the cover. Drawn last, once the
// page count is known.
const drawPageChrome = (doc, { logo, name }) => {
  const total = doc.getNumberOfPages();
  for (let page = 2; page <= total; page += 1) {
    doc.setPage(page);

    drawLogo(doc, logo, MARGIN, 11, 30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(`Cognitive Profile Roadmap  |  ${name}`, PAGE_W - MARGIN, 16, {
      align: "right",
    });
    doc.setDrawColor(...COLORS.tintStrong);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, 21, PAGE_W - MARGIN, 21);

    doc.line(MARGIN, PAGE_H - 16, PAGE_W - MARGIN, PAGE_H - 16);
    doc.setFontSize(7.5);
    doc.text("Confidential · ManaScience", MARGIN, PAGE_H - 10);
    doc.text(`Page ${page - 1} of ${total - 1}`, PAGE_W - MARGIN, PAGE_H - 10, {
      align: "right",
    });
  }
};

// Flowing content below the header, with a cursor and page breaks
const createWriter = (doc) => {
  let y = CONTENT_TOP;

  const newPage = () => {
    doc.addPage();
    y = CONTENT_TOP;
  };

  const ensureSpace = (height) => {
    if (y + height > CONTENT_BOTTOM) newPage();
  };

  const section = (number, title) => {
    ensureSpace(60);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.brand);
    doc.text(`SECTION ${number}`, MARGIN, y, { charSpace: 0.8 });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(20);
    doc.setTextColor(...COLORS.cocoa);
    doc.text(title, MARGIN, y + 9);
    doc.setFillColor(...COLORS.brand);
    doc.rect(MARGIN, y + 13, 18, 0.9, "F");
    y += 23;
  };

  const heading = (text) => {
    ensureSpace(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...COLORS.cocoa);
    doc.text(text, MARGIN, y);
    y += 7;
  };

  const paragraph = (text, { size = 10, color = COLORS.ink } = {}) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lineHeight = size * 0.5;
    doc.splitTextToSize(text, CONTENT_W).forEach((line) => {
      ensureSpace(lineHeight);
      doc.text(line, MARGIN, y);
      y += lineHeight;
    });
    y += 3;
  };

  const bullets = (items) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    items.forEach((item) => {
      const lines = doc.splitTextToSize(item, CONTENT_W - 7);
      ensureSpace(lines.length * 5 + 1);
      doc.setFillColor(...COLORS.brand);
      doc.circle(MARGIN + 1.6, y - 1.2, 0.9, "F");
      doc.setTextColor(...COLORS.ink);
      doc.text(lines, MARGIN + 6, y);
      y += lines.length * 5 + 1;
    });
    y += 3;
  };

  // A note in a cream box; very long notes flow as plain text instead
  const note = (text) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(text, CONTENT_W - 12);
    const height = lines.length * 5 + 9;
    if (height > CONTENT_BOTTOM - CONTENT_TOP) {
      paragraph(text);
      return;
    }
    ensureSpace(height);
    doc.setFillColor(...COLORS.cream);
    doc.roundedRect(MARGIN, y - 4, CONTENT_W, height, 3, 3, "F");
    doc.setFillColor(...COLORS.brand);
    doc.rect(MARGIN, y - 4, 1.2, height, "F");
    doc.setTextColor(...COLORS.ink);
    doc.text(lines, MARGIN + 6, y + 2);
    y += height + 4;
  };

  const table = (options) => {
    autoTable(doc, {
      startY: y,
      theme: "plain",
      margin: {
        left: MARGIN,
        right: MARGIN,
        top: CONTENT_TOP,
        bottom: PAGE_H - CONTENT_BOTTOM,
      },
      styles: {
        font: "helvetica",
        fontSize: 10,
        textColor: COLORS.ink,
        cellPadding: { top: 3, bottom: 3, left: 4, right: 4 },
      },
      headStyles: {
        fillColor: COLORS.brand,
        textColor: COLORS.white,
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: COLORS.cream },
      ...options,
    });
    y = doc.lastAutoTable.finalY + 10;
  };

  return { section, heading, paragraph, bullets, note, table, ensureSpace };
};

// ---------- Report ----------

// profile: the profiled person's users row (name, email, gender, age, city,
// state, country, phone; missing fields are skipped).
// roadmap: a normalizeRoadmapResult() row.
export const buildRoadmapPdf = async (
  profile,
  roadmap,
  { includePractitionerNotes = false } = {},
) => {
  const logo = await loadLogo();
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const name = profile?.name?.trim() || "Anonymous Guest";
  const date = formatDate(roadmap?.updated_at || roadmap?.created_at);
  const classification = classificationLabel(roadmap?.classification);
  const domains = roadmap?.mapped_domains || [];
  const therapies = roadmap?.aggregated_therapies || [];
  const notes = includePractitionerNotes
    ? (roadmap?.practitioner_summary || "").trim()
    : "";

  drawCover(doc, {
    logo,
    name,
    date,
    classification,
  });

  doc.addPage();
  const w = createWriter(doc);

  // 1. Introduction
  w.section(1, "Introduction");
  w.heading("About this report");
  w.paragraph(
    `This report summarises the cognitive profile of ${name}, based on the answers given in the ManaScience roadmap questionnaire. It sets out the areas the assessment looked at, how strongly each one showed up, and the therapies recommended as next steps.`,
  );
  w.heading("What this report covers");
  w.bullets([
    "Profile information",
    "Assessment domains and severity",
    "Recommended therapies",
    ...(notes ? ["Practitioner notes"] : []),
  ]);

  w.heading("Profile information");
  const location = [profile?.city, profile?.state, profile?.country]
    .filter(present)
    .join(", ");
  const details = [
    ["Full name", name],
    ["Gender", profile?.gender],
    ["Age", profile?.age],
    ["Location", location],
    ["Email", profile?.email],
    ["Phone", profile?.phone],
    ["Assessment date", date],
    ["Classification", classification],
  ].filter(([, value]) => present(value));
  w.table({
    body: details.map(([label, value]) => [label, `${value}`]),
    columnStyles: {
      0: { cellWidth: 52, fontStyle: "bold", textColor: COLORS.muted },
    },
  });

  // 2. Profile summary
  w.section(2, "Profile Summary");
  w.paragraph(
    "Each domain below was scored from the questionnaire answers. Severity shows how strongly that area showed up in this profile.",
    { color: COLORS.muted },
  );
  if (domains.length) {
    w.table({
      head: [["Assessment domain", "Severity"]],
      body: domains.map((d) => [d.domain || "General", d.severity || "Low"]),
      columnStyles: { 1: { cellWidth: 45, fontStyle: "bold" } },
      didParseCell: ({ section, column, cell }) => {
        if (section === "body" && column.index === 1) {
          cell.styles.textColor = severityColor(cell.raw);
        }
      },
    });
  } else {
    w.paragraph("No domain scores were recorded for this profile.");
  }

  // 3. Recommendations
  w.section(3, "Recommendations");
  w.paragraph(
    "The therapies below are suggested starting points, matched to the domains in this profile.",
    { color: COLORS.muted },
  );
  if (therapies.length) {
    w.table({
      head: [["#", "Recommended therapy"]],
      body: therapies.map((t, i) => [`${i + 1}`, t.therapy || "—"]),
      columnStyles: {
        0: {
          cellWidth: 14,
          halign: "center",
          fontStyle: "bold",
          textColor: COLORS.brand,
        },
      },
      didParseCell: ({ section, column, cell }) => {
        if (section === "head" && column.index === 0) {
          cell.styles.halign = "center";
        }
      },
    });
  } else {
    w.paragraph("No recommendations are listed yet.");
  }

  // 4. Practitioner notes
  if (notes) {
    w.section(4, "Practitioner Notes");
    w.note(notes);
  }

  w.ensureSpace(24);
  w.heading("Please note");
  w.paragraph(
    "This roadmap is based on questionnaire answers. It is meant to guide conversations with a qualified practitioner and is not a medical diagnosis.",
    { size: 9, color: COLORS.muted },
  );

  drawPageChrome(doc, { logo, name });
  return doc;
};
