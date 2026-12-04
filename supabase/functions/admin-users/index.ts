import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    const { action } = await req.json();

    // Roadmaps finished by guests who verified their email but haven't been
    // copied into an account yet (they have no user_roadmap_results row)
    if (action === "guest_roadmaps") {
      const { data: sessions, error } = await admin
        .from("roadmap_sessions")
        .select(
          "id, email, demographics, classification, screening_answers, domain_answers, completed_at, updated_at",
        )
        .eq("status", "completed")
        .not("email_verified_at", "is", null)
        .is("account_synced_at", null)
        .order("completed_at", { ascending: false });

      if (error) throw error;

      const guests = (sessions || []).map((s) => {
        const d = s.demographics || {};
        const name =
          d.name ||
          [d.firstName, d.lastName].filter(Boolean).join(" ").trim() ||
          null;
        return {
          id: s.id,
          classification: s.classification,
          screening_answers: s.screening_answers,
          domain_answers: s.domain_answers,
          completed_at: s.completed_at,
          updated_at: s.completed_at || s.updated_at,
          profile: {
            name,
            email: s.email || d.email || null,
            gender: d.gender || null,
            age: d.age || null,
            city: d.city || null,
            state: d.state || null,
            country: d.country || null,
            phone: d.phone || null,
          },
        };
      });

      return new Response(JSON.stringify({ success: true, guests }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action !== "users") {
      return new Response(
        JSON.stringify({ error: "Invalid action" }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    const { data: users, error } = await admin
      .from("users")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return new Response(
      JSON.stringify({
        success: true,
        totalUsers: users.length,
        users,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  }
});