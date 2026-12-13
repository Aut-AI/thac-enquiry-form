import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail, emailWrapper, detailBlock, detailRow, quoteWordingHtml, SURVEY_LABELS, DECAY_LABELS } from "../_shared/email-templates.ts";

// Emails a customer their quote link (Trevor, 28 Nov 2026: "send a link to
// the quote form with the price worked out"). Called from admin/quotes.html
// with the CRM user's session. The link opens the public quote form with the
// survey, postcode and held prices filled in. Travel is never shown.
//
// POST { quote_link_id, to }

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SB_THAC_SERVICE_ROLE_KEY")!;
const QUOTE_FORM_URL = "https://thac-enquiry-form-production.up.railway.app/enquiry-form/";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const gbp = (n: number) => "£" + Number(n).toLocaleString("en-GB", { maximumFractionDigits: 2 });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("OK", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user }, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !user) return json({ error: "Please sign in again" }, 401);
  const { data: me } = await admin.from("users").select("role,is_active").eq("id", user.id).maybeSingle();
  if (!me || !me.is_active || !["admin", "user"].includes(me.role)) return json({ error: "Not allowed" }, 403);

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const to = String(body.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ error: "Enter a valid email address" }, 400);

  const { data: q, error } = await admin.from("quote_links").select("*").eq("id", body.quote_link_id).maybeSingle();
  if (error || !q) return json({ error: "Quote link not found" }, 404);
  if (q.cancelled_at) return json({ error: "This link was cancelled" }, 400);
  if (q.submitted_at) return json({ error: "The customer has already used this link" }, 400);
  if (new Date(q.expires_at) < new Date()) return json({ error: "This link has expired: make a new one" }, 400);

  // The price at the standard turnaround, for the email. Faster turnarounds
  // are on the form.
  const pr = q.prices || {};
  const std = Number(pr.surcharges?.["15days"] ?? 0);
  let base: number | null = null;
  if (pr.fixed != null) base = Number(pr.fixed);
  else if (q.survey_type === "decay_detection") base = pr.decay?.[q.decay_option || "testing"]?.[(q.decay_tree_count || 1) - 1] ?? null;
  else base = pr.bands?.[q.tree_count_band] ?? null;

  const link = `${QUOTE_FORM_URL}?quote=${q.id}`;
  const until = new Date(q.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const what = q.survey_type === "decay_detection"
    ? `${q.decay_tree_count || 1} tree${q.decay_tree_count == 1 ? "" : "s"} · ${DECAY_LABELS[q.decay_option] || DECAY_LABELS.testing}`
    : q.tree_count_band ? `${q.tree_count_band} trees` : "";

  // Trevor's standard wording for this survey type (Settings > Quote wording)
  const wording = await quoteWordingHtml(q.survey_type);
  const where = [q.site_address, q.site_postcode].filter(Boolean).join(", ");

  const html = emailWrapper(`
    <h2>Your Tree Survey Quote</h2>
    <p>Dear ${esc(q.customer_name || "there")},</p>
    <p>Thank you for getting in touch. Your quote is ready: click the button below to see your prices, choose how quickly you need it, and book it in.</p>
    ${q.note ? `<p style="white-space:pre-line;">${esc(q.note)}</p>` : ""}
    ${detailBlock([
      detailRow("Survey", esc(SURVEY_LABELS[q.survey_type] || q.survey_type)),
      what ? detailRow(q.survey_type === "decay_detection" ? "Trees to test" : "Trees", esc(what)) : "",
      q.site_address ? detailRow("Site address", esc(q.site_address)) : "",
      detailRow("Site postcode", esc(q.site_postcode)),
      base != null ? detailRow("Price", `<span style="color:#1a3a2a; font-size:16px; font-weight:700;">${gbp(base + std)} + VAT</span><br><span style="font-size:12px;color:#6b756f;">Standard turnaround. Faster options are shown on the form.</span>`) : "",
    ].join(""))}
    <div style="margin: 24px 0 8px;">
      <a href="${link}" style="display:inline-block; background:#1a3a2a; color:#ffffff !important; padding:13px 28px; text-decoration:none; border-radius:8px; font-weight:600; font-size:14.5px;">View and accept your quote</a>
    </div>
    ${wording}
    <p style="color:#6b756f; font-size:13px; margin-top:22px;">
      These prices are held until ${until}. Payment is due 30 days from invoice date.<br/>
      If you have any questions, just reply to this email.
    </p>
    <p style="color:#6b756f; font-size:13px;">Kind regards,<br/>Trevor Heaps<br/>Heaps Arboriculture</p>
  `);

  try {
    await sendEmail(to, `Your Tree Survey Quote | ${where}`, html);
  } catch (e) {
    console.error("send-quote-link email failed", e);
    return json({ error: "The email could not be sent" }, 502);
  }
  await admin.from("quote_links").update({ sent_at: new Date().toISOString(), sent_to: to }).eq("id", q.id);
  return json({ ok: true });
});
