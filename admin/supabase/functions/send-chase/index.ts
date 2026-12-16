import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail, emailWrapper, detailBlock, detailRow, SURVEY_LABELS } from "../_shared/email-templates.ts";

// Chasing emails sent from the CRM by Trevor (15 Dec 2026). Called with the
// CRM user's session.
//
// POST { kind: "quotes", items: [{ type: "job" | "link", id }], message }
//   "Just checking you received the quote" to customers with a Pending job
//   (quote not accepted yet) or an unused quote link. Each gets the message,
//   the quote details and its Accept button (or the link). Records
//   jobs.quote_chased_at / quote_links.chased_at.
// POST { kind: "surveyor", job_id, message }
//   Asks the allocated surveyor to update the app (survey date or stage).
//   Records jobs.surveyor_chased_at.
//
// Returns { sent: n, failed: [{ id, error }] }.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SB_THAC_SERVICE_ROLE_KEY")!;
const QUOTE_FORM_URL = "https://thac-enquiry-form-production.up.railway.app/enquiry-form/";
const ACCEPT_URL = "https://aut-ai.github.io/thac-enquiry-form/accept-quote.html";
const MAX_QUOTES = 50;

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
// The typed message as paragraphs; blank lines split them.
const paras = (text: string) => text.trim().split(/\n\s*\n/).map(p => `<p style="white-space:pre-line;">${esc(p.trim())}</p>`).join("");
const firstName = (name: string | null | undefined) => (String(name || "").trim().split(/\s+/)[0] || "");
const button = (href: string, label: string) =>
  `<div style="margin: 22px 0 8px;"><a href="${href}" style="display:inline-block; background:#1a3a2a; color:#ffffff !important; padding:13px 28px; text-decoration:none; border-radius:8px; font-weight:600; font-size:14.5px;">${label}</a></div>`;
const signOff = `<p style="color: #6b756f; font-size: 13px; margin-top: 22px;">Kind regards,<br/>Trevor Heaps<br/>Heaps Arboriculture</p>`;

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
  const message = String(body.message || "").trim();
  if (!message) return json({ error: "Write a message first" }, 400);
  if (message.length > 4000) return json({ error: "The message is too long" }, 400);

  if (body.kind === "surveyor") return chaseSurveyor(String(body.job_id || ""), message);
  if (body.kind === "quotes") return chaseQuotes(Array.isArray(body.items) ? body.items : [], message);
  return json({ error: "Unknown kind" }, 400);
});

async function chaseSurveyor(jobId: string, message: string) {
  const { data: job } = await admin.from("jobs")
    .select("id,reference,survey_type,site_street,site_postcode,surveyor_id,allocated_surveyor_id,allocation_rejected_at")
    .eq("id", jobId).maybeSingle();
  if (!job) return json({ error: "Job not found" }, 404);
  const svId = job.surveyor_id || (job.allocation_rejected_at ? null : job.allocated_surveyor_id);
  if (!svId) return json({ error: "No surveyor on this job" }, 400);
  const { data: sv } = await admin.from("surveyors").select("full_name,email").eq("id", svId).maybeSingle();
  if (!sv?.email) return json({ error: "The surveyor has no email address" }, 400);

  const ref = job.reference || "your job";
  const html = emailWrapper(`
    <h2>Update needed: ${esc(ref)}</h2>
    ${paras(message)}
    ${detailBlock([
      detailRow("Job", esc(ref)),
      detailRow("Survey", esc(SURVEY_LABELS[job.survey_type] || job.survey_type || "—")),
      detailRow("Site", esc([job.site_street, job.site_postcode].filter(Boolean).join(", ") || "—")),
    ].join(""))}
    <p style="color: #6b756f; font-size: 13px;">Open the Heaps Arboriculture app, then My Jobs, to update it.</p>
  `);
  try {
    await sendEmail(sv.email, `Please update the app: ${ref}`, html);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502);
  }
  await admin.from("jobs").update({ surveyor_chased_at: new Date().toISOString() }).eq("id", job.id);
  return json({ sent: 1, failed: [], to: sv.full_name });
}

async function chaseQuotes(items: { type: string; id: string }[], message: string) {
  if (!items.length) return json({ error: "Tick at least one quote" }, 400);
  if (items.length > MAX_QUOTES) return json({ error: `At most ${MAX_QUOTES} at a time` }, 400);
  let sent = 0;
  const failed: { id: string; error: string }[] = [];
  for (const it of items) {
    try {
      if (it.type === "link") await chaseLink(it.id, message);
      else await chaseJob(it.id, message);
      sent++;
    } catch (e) {
      failed.push({ id: it.id, error: String((e as Error).message || e) });
    }
  }
  return json({ sent, failed });
}

async function chaseJob(jobId: string, message: string) {
  const { data: job } = await admin.from("jobs")
    .select("id,reference,dispatch_state,enquiry_id,agreed_amount,quoted_amount,site_street,site_postcode,survey_type")
    .eq("id", jobId).maybeSingle();
  if (!job) throw new Error("Job not found");
  if (job.dispatch_state !== "pending_approval") throw new Error(`${job.reference || "Job"} is no longer pending`);
  if (!job.enquiry_id) throw new Error(`${job.reference || "Job"} has no quote to chase`);
  const { data: e } = await admin.from("enquiries")
    .select("id,status,contact_name,contact_email,introducer_email,quoted_price,survey_type,site_street,site_postcode")
    .eq("id", job.enquiry_id).maybeSingle();
  if (!e?.contact_email) throw new Error(`${job.reference || "Job"} has no customer email`);
  if (e.status === "accepted" || e.status === "declined") throw new Error(`${job.reference || "Job"}: quote already ${e.status}`);

  const price = e.quoted_price ?? job.agreed_amount ?? job.quoted_amount;
  const where = [e.site_street || job.site_street, e.site_postcode || job.site_postcode].filter(Boolean).join(", ");
  const html = emailWrapper(`
    <h2>Your Tree Survey Quote</h2>
    <p>Dear ${esc(firstName(e.contact_name) || "there")},</p>
    ${paras(message)}
    ${detailBlock([
      detailRow("Reference", esc(job.reference || "—")),
      detailRow("Survey", esc(SURVEY_LABELS[e.survey_type || job.survey_type] || e.survey_type || job.survey_type || "—")),
      where ? detailRow("Site", esc(where)) : "",
      price != null ? detailRow("Quote", `<span style="color:#1a3a2a; font-size:16px; font-weight:700;">${gbp(Number(price))} + VAT</span>`) : "",
    ].join(""))}
    ${button(`${ACCEPT_URL}?id=${e.id}`, "Accept Quote")}
    <p style="font-size:13px;"><a href="${ACCEPT_URL}?id=${e.id}&action=decline" style="color:#c0392b;">No longer needed? Let us know</a></p>
    ${signOff}
  `);
  await sendEmail([e.contact_email, e.introducer_email].filter(Boolean) as string[],
    `Your tree survey quote${job.reference ? ` — ${job.reference}` : ""}${where ? ` | ${where}` : ""}`, html);
  await admin.from("jobs").update({ quote_chased_at: new Date().toISOString() }).eq("id", job.id);
}

async function chaseLink(linkId: string, message: string) {
  const { data: q } = await admin.from("quote_links")
    .select("id,customer_name,customer_email,sent_to,survey_type,site_address,site_postcode,expires_at,submitted_at,cancelled_at")
    .eq("id", linkId).maybeSingle();
  if (!q) throw new Error("Quote link not found");
  const who = q.customer_name || q.customer_email || "Quote link";
  if (q.submitted_at || q.cancelled_at) throw new Error(`${who}: link already used or cancelled`);
  if (new Date(q.expires_at) < new Date()) throw new Error(`${who}: link has expired`);
  const to = q.customer_email || q.sent_to;
  if (!to) throw new Error(`${who}: no email address on the link`);

  const where = [q.site_address, q.site_postcode].filter(Boolean).join(", ");
  const until = new Date(q.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const html = emailWrapper(`
    <h2>Your Tree Survey Quote</h2>
    <p>Dear ${esc(firstName(q.customer_name) || "there")},</p>
    ${paras(message)}
    ${detailBlock([
      detailRow("Survey", esc(SURVEY_LABELS[q.survey_type] || q.survey_type || "—")),
      where ? detailRow("Site", esc(where)) : "",
      detailRow("Prices held until", esc(until)),
    ].join(""))}
    ${button(`${QUOTE_FORM_URL}?quote=${q.id}`, "View your quote")}
    ${signOff}
  `);
  await sendEmail(to, `Your tree survey quote${where ? ` | ${where}` : ""}`, html);
  await admin.from("quote_links").update({ chased_at: new Date().toISOString() }).eq("id", q.id);
}
