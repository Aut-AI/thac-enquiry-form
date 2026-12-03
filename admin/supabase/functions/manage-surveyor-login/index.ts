import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Lets a CRM admin sort out surveyor app logins without a developer
// (Trevor, 2 Dec 2026: two surveyors each ended up with two records under
// two emails; he also wants to set up "retired technophobe" surveyors
// himself and have his own test login). Logins live in Supabase Auth, which
// only the service role key can change, so this runs server-side, like
// admin-users and delete-surveyor-account.
//
// POST { action, ... } with the admin's session token:
//   get_login        { surveyor_id }                  -> { email, last_sign_in_at } or { email: null }
//   create_login     { surveyor_id, email, password } -> makes (or reuses) the login and links it
//   set_password     { surveyor_id, password }
//   change_email     { surveyor_id, email }           -> login email and the record's email
//   profile_complete { surveyor_id }                  -> no "submit your profile" screen in the app
//   merge            { from_id, into_id }             -> jobs, history and (if needed) the login
//                                                        move to into_id; from_id is deleted

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SB_THAC_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function findLoginByEmail(email: string) {
  const want = email.trim().toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data?.users?.find((u) => (u.email || "").toLowerCase() === want);
    if (hit) return hit;
    if (!data?.users?.length || data.users.length < 200) break;
  }
  return null;
}

async function getSurveyor(id: string) {
  const { data, error } = await admin.from("surveyors")
    .select("id,user_id,email,full_name,status,profile_submitted_at").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

function checkPassword(pw: unknown): string | null {
  if (typeof pw !== "string" || pw.length < 8) return "The password needs at least 8 characters.";
  return null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("OK", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Missing Authorization header" }, 401);
  const { data: { user: caller }, error: authError } = await admin.auth.getUser(token);
  if (authError || !caller) return json({ error: "Invalid or expired session" }, 401);

  const { data: me } = await admin.from("users").select("role,is_active").eq("id", caller.id).maybeSingle();
  if (!me || me.role !== "admin" || !me.is_active) return json({ error: "Only admins can manage surveyor logins" }, 403);

  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const { action } = body;

  try {
    if (action === "merge") {
      const { from_id, into_id } = body;
      if (!from_id || !into_id || from_id === into_id) return json({ error: "Pick two different records" }, 400);
      const { data, error } = await admin.rpc("merge_surveyors", { p_from: from_id, p_into: into_id });
      if (error) throw error;
      // Both records had a login: the merged-away one is left with no record.
      // Remove it so that email can be used again (never a CRM user's login).
      const orphan = data as string | null;
      if (orphan) {
        const { data: crm } = await admin.from("users").select("id").eq("id", orphan).maybeSingle();
        if (!crm) {
          const { error: delErr } = await admin.auth.admin.deleteUser(orphan);
          if (delErr) console.error("merge: could not delete old login", delErr);
        }
      }
      return json({ ok: true, removed_login: !!orphan });
    }

    const s = body.surveyor_id ? await getSurveyor(body.surveyor_id) : null;
    if (!s) return json({ error: "Surveyor not found" }, 404);

    if (action === "get_login") {
      if (!s.user_id) return json({ email: null });
      const { data, error } = await admin.auth.admin.getUserById(s.user_id);
      if (error || !data?.user) return json({ email: null, broken_link: true });
      return json({ email: data.user.email, last_sign_in_at: data.user.last_sign_in_at });
    }

    if (action === "create_login") {
      if (s.user_id) return json({ error: "This surveyor already has a login. Use Set password or Change email." }, 409);
      const email = String(body.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "Enter a valid email address." }, 400);
      const pwErr = checkPassword(body.password);
      if (pwErr) return json({ error: pwErr }, 400);

      let login = await findLoginByEmail(email);
      if (login) {
        // An existing login with this email: reuse it only if no other
        // surveyor record has it and it isn't a CRM user's.
        const { data: other } = await admin.from("surveyors").select("id,full_name").eq("user_id", login.id).maybeSingle();
        if (other) return json({ error: `That email already logs in as ${other.full_name || "another surveyor"}. Open that record and use Merge instead.` }, 409);
        const { data: crm } = await admin.from("users").select("id").eq("id", login.id).maybeSingle();
        if (crm) return json({ error: "That email is a CRM login. Use a different email for the app." }, 409);
        const { error } = await admin.auth.admin.updateUserById(login.id, { password: body.password, email_confirm: true });
        if (error) throw error;
      } else {
        const { data, error } = await admin.auth.admin.createUser({
          email, password: body.password, email_confirm: true,
          user_metadata: s.full_name ? { full_name: s.full_name } : undefined,
        });
        if (error) throw error;
        login = data.user;
      }
      const { error: upErr } = await admin.from("surveyors").update({ user_id: login!.id, email }).eq("id", s.id);
      if (upErr) throw upErr;
      return json({ ok: true, email });
    }

    if (action === "set_password") {
      if (!s.user_id) return json({ error: "No login yet. Use Create login." }, 400);
      const pwErr = checkPassword(body.password);
      if (pwErr) return json({ error: pwErr }, 400);
      const { error } = await admin.auth.admin.updateUserById(s.user_id, { password: body.password });
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === "change_email") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "Enter a valid email address." }, 400);
      if (s.user_id) {
        const taken = await findLoginByEmail(email);
        if (taken && taken.id !== s.user_id) {
          return json({ error: "Another login already uses that email. If it is the same person, use Merge." }, 409);
        }
        const { error } = await admin.auth.admin.updateUserById(s.user_id, { email, email_confirm: true });
        if (error) throw error;
      }
      const { error: upErr } = await admin.from("surveyors").update({ email }).eq("id", s.id);
      if (upErr) throw upErr;
      return json({ ok: true, email });
    }

    if (action === "profile_complete") {
      const { error } = await admin.from("surveyors")
        .update({ profile_submitted_at: s.profile_submitted_at || new Date().toISOString() }).eq("id", s.id);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("manage-surveyor-login", action, e);
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
