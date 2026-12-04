// Emails a roadmap PDF (generated in the admin panel) through Resend.
// Body: { recipientEmail, recipientName, pdfAttachment (base64), fileName }.
// Needs the secrets RESEND_API_KEY and a sender on a Resend-verified domain:
// ROADMAP_FROM_EMAIL, falling back to OTP_FROM_EMAIL.
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const FROM = Deno.env.get("ROADMAP_FROM_EMAIL") ?? Deno.env.get("OTP_FROM_EMAIL");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { success: false, error: "Use POST" });

  if (!RESEND_API_KEY || !FROM) {
    console.error("send-roadmap-email: RESEND_API_KEY or ROADMAP_FROM_EMAIL/OTP_FROM_EMAIL is not set");
    return json(500, { success: false, error: "Email sending is not configured on the server." });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { success: false, error: "Invalid JSON body" });
  }

  const recipientEmail = typeof body.recipientEmail === "string" ? body.recipientEmail.trim() : "";
  const recipientName = typeof body.recipientName === "string" ? body.recipientName : "there";
  const pdfAttachment = typeof body.pdfAttachment === "string" ? body.pdfAttachment : "";
  const fileName = typeof body.fileName === "string" && body.fileName ? body.fileName : "Roadmap_Report.pdf";

  if (!recipientEmail) return json(400, { success: false, error: "Missing recipient email." });
  if (!pdfAttachment) return json(400, { success: false, error: "Missing PDF attachment." });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [recipientEmail],
        subject: "Your Cognitive Profile Roadmap",
        html: `<p>Hello <strong>${escapeHtml(recipientName)}</strong>,</p><p>Please find attached your personalised roadmap PDF.</p>`,
        text: `Hello ${recipientName},\n\nPlease find attached your personalised roadmap PDF.`,
        // Resend's REST API takes attachment content as a base64 string
        attachments: [{ filename: fileName, content: pdfAttachment }],
      }),
    });

    const resData = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("send-roadmap-email: Resend rejected the email", res.status, resData);
      return json(502, {
        success: false,
        error: resData?.message || `Resend rejected the email (status ${res.status}).`,
      });
    }

    return json(200, { success: true, id: resData?.id });
  } catch (err) {
    console.error("send-roadmap-email failed:", err);
    return json(500, { success: false, error: "Something went wrong sending the email." });
  }
});
