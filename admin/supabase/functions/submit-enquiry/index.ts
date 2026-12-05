// ============================================================
// THAC — submit-enquiry
// Public HTTP endpoint, called directly from enquiry-form/index.html
// (the browser, with the public anon key).
//
// Why this exists: the public form used to INSERT straight into
// `enquiries` and `jobs` with the anon key. `jobs` has never had an
// anon INSERT policy at all -- that call always failed, silently
// (wrapped in its own try/catch, "non-blocking" by design). The
// `enquiries` insert had a permissive `with check (true)` policy, but
// the client also sent `Prefer: return=representation` to get the new
// row's id/job_number back -- and anon has no SELECT policy on
// enquiries, so Postgres refused to satisfy the RETURNING clause and
// rejected the whole insert. Net effect: every real customer
// submission silently failed with "Submission failed. Please try
// again," and nothing ever reached Trevor.
//
// This function does both inserts server-side with the service role
// key (bypassing RLS, safely -- it only ever inserts the caller's own
// submission and returns just id/job_number, never arbitrary rows), so
// the public anon key never needs write access to `jobs` at all, and
// never needs to read back its own enquiries insert either. The
// existing on_enquiry_insert DB trigger (-> notify-new-enquiry) still
// fires automatically on this insert, same as before, regardless of
// which role performs it.
// ============================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { serviceKeyHeaders } from "../_shared/service-key.ts";
import { addWorkingDays, daysForTier, urgencyFromTier } from "../_shared/urgency.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SB_THAC_SERVICE_ROLE_KEY")!;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

async function sbFetch(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...serviceKeyHeaders(SERVICE_ROLE_KEY),
      ...(init.headers || {}),
    },
  });
}

// Price for a quote link (Trevor, 28/30 Nov 2026): taken from the prices
// saved on the link when it was made, never from the browser, so the price
// is held for the link's life even if Settings change. Travel is already in
// these figures. Returns { price } (null = custom quote) or { error }.
function priceFromLink(link: any, p: any): { price?: number | null; error?: string } {
  const prices = link.prices || {};
  const surcharge = prices.surcharges?.[p.deadline_tier];
  if (surcharge === undefined || surcharge === null) return { error: "That turnaround isn't available on this quote." };
  let base: number | null = null;
  if (prices.fixed !== undefined && prices.fixed !== null) {
    base = Number(prices.fixed);
  } else if (link.survey_type === "decay_detection") {
    const n = parseInt(String(p.decay_tree_count), 10);
    const list = prices.decay?.[p.decay_option];
    base = Array.isArray(list) && n >= 1 && n <= list.length ? Number(list[n - 1]) : null;
  } else {
    const b = prices.bands?.[p.tree_count_band];
    base = b === undefined || b === null ? null : Number(b);
  }
  return { price: base === null || isNaN(base) ? null : Math.round((base + Number(surcharge)) * 100) / 100 };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("OK", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const payload = await req.json();

    if (!payload.contact_name || !payload.contact_email) {
      return jsonResponse({ error: "Missing required fields" }, 400);
    }

    // Came in through a quote link: the link fixes the survey, the site
    // postcode and the prices (and the tree count, if the office set its
    // own price). Recomputed here so the browser can't change the price.
    let quoteLink: any = null;
    if (payload.quote_link_id) {
      const qRes = await sbFetch(`quote_links?id=eq.${encodeURIComponent(String(payload.quote_link_id))}&select=*`);
      quoteLink = qRes.ok ? (await qRes.json())?.[0] : null;
      if (!quoteLink || quoteLink.cancelled_at) {
        return jsonResponse({ error: "This quote is no longer active. Please contact us at hello@heapsarboriculture.co.uk." }, 410);
      }
      if (new Date(quoteLink.expires_at) < new Date()) {
        return jsonResponse({ error: "This quote has expired. Please contact us at hello@heapsarboriculture.co.uk for a new one." }, 410);
      }
      if (quoteLink.submitted_at) {
        return jsonResponse({ error: "This quote has already been accepted. Please contact us at hello@heapsarboriculture.co.uk if anything has changed." }, 409);
      }
      const fixed = quoteLink.prices?.fixed !== undefined && quoteLink.prices?.fixed !== null;
      payload.survey_type = quoteLink.survey_type;
      payload.site_postcode = quoteLink.site_postcode;
      if (fixed || !payload.tree_count_band) payload.tree_count_band = quoteLink.tree_count_band || payload.tree_count_band || null;
      if (quoteLink.survey_type === "decay_detection" && fixed) {
        payload.decay_tree_count = quoteLink.decay_tree_count;
        payload.decay_option = quoteLink.decay_option;
      }
      const r = priceFromLink(quoteLink, payload);
      if (r.error) return jsonResponse({ error: r.error }, 400);
      payload.quoted_price = r.price ?? null;
      payload.status = r.price ? "quoted" : "new";
      // Travel is inside the link's prices: record it for the office only.
      payload.travel_cost = quoteLink.travel_cost ?? null;
      delete payload.travel_note;
    }
    if (payload.survey_type !== "decay_detection") {
      delete payload.decay_tree_count;
      delete payload.decay_option;
    }

    // 1. Insert the enquiry. The on_enquiry_insert DB trigger fires
    //    notify-new-enquiry automatically, same as always.
    let enqRes = await sbFetch("enquiries", {
      method: "POST",
      headers: { "Prefer": "return=representation" },
      body: JSON.stringify(payload),
    });
    // "How did you hear about us?" (27 Nov 2026) needs the lead_source
    // column; if the migration hasn't run yet, save the enquiry without it
    // rather than losing it.
    if (!enqRes.ok && payload.lead_source) {
      delete payload.lead_source;
      enqRes = await sbFetch("enquiries", {
        method: "POST",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify(payload),
      });
    }

    if (!enqRes.ok) {
      console.error("Enquiry insert failed:", await enqRes.text());
      return jsonResponse({ error: "Could not save enquiry" }, 500);
    }

    const [enquiry] = await enqRes.json();

    // 2. Create the linked job (mirrors the old client-side
    //    createJobForEnquiry() -- anon has never had INSERT on jobs, so
    //    this step previously always failed silently).
    let jobData: Record<string, unknown> = {};

    if (enquiry.enquiry_type === "new") {
      // Jobs need their own site_lat/site_lng -- the surveyor-facing RLS
      // marketplace policy on jobs (dispatch_state='red' + earth_distance
      // vs a surveyor's home location and radius) requires them, and
      // nothing was ever setting them here. The enquiry form geocodes the
      // postcode client-side into enquiries.home_lat/home_lng, but that's
      // unreliable (fails silently on API errors, and the value never
      // gets copied onto the job anyway) -- confirmed against live data
      // that every job created since (roughly) July has NULL site_lat/lng,
      // meaning surveyors could never see them in the marketplace at all
      // regardless of RLS being correct. Geocoding here, server-side, with
      // the same free postcodes.io API already used for surveyor home
      // postcodes (geocode-postcode function), makes this reliable and
      // independent of whether the client-side geocode succeeded.
      let siteLat: number | null = null;
      let siteLng: number | null = null;
      if (enquiry.site_postcode) {
        try {
          const geoRes = await fetch(
            `https://api.postcodes.io/postcodes/${encodeURIComponent(enquiry.site_postcode.trim())}`
          );
          const geoData = await geoRes.json();
          if (geoData.status === 200 && geoData.result) {
            siteLat = geoData.result.latitude;
            siteLng = geoData.result.longitude;
          }
        } catch (e) {
          console.error("Site postcode geocoding failed:", e);
        }
      }

      // Deadline option -> SLA (N working days out) and urgency, from the
      // shared table in _shared/urgency.ts (mirrored in admin/js/thac.js).
      const slaDeadline = addWorkingDays(new Date(), daysForTier(enquiry.deadline_tier));

      jobData = {
        enquiry_id: enquiry.id,
        job_type: "new",
        survey_type: enquiry.survey_type,
        site_postcode: enquiry.site_postcode,
        site_lat: siteLat,
        site_lng: siteLng,
        tree_count_band: enquiry.tree_count_band,
        dispatch_state: "pending_approval",
        urgency_state: urgencyFromTier(enquiry.deadline_tier),
        deadline_tier: enquiry.deadline_tier,
        sla_deadline: slaDeadline,
        quoted_amount: enquiry.quoted_price,
        agreed_amount: enquiry.quoted_price,
        billing_contact_name: enquiry.contact_name,
        billing_contact_email: enquiry.contact_email,
        ...(enquiry.survey_type === "decay_detection"
          ? { decay_tree_count: enquiry.decay_tree_count ?? null, decay_option: enquiry.decay_option ?? null }
          : {}),
        ...(quoteLink ? { quote_link_id: quoteLink.id } : {}),
      };
    } else if (enquiry.enquiry_type === "amendment") {
      jobData = {
        enquiry_id: enquiry.id,
        job_type: "amendment",
        // jobs.survey_type is NOT NULL -- amendment jobs aren't tied to a
        // new survey, but need some value here. 'amendment' is already a
        // recognised SURVEY_TYPE_LABELS entry in the admin CRM.
        survey_type: "amendment",
        dispatch_state: "pending_approval",
        // Amendments carry the same deadline choice (3/5/10/15 working days)
        urgency_state: urgencyFromTier(enquiry.deadline_tier),
        deadline_tier: enquiry.deadline_tier,
        sla_deadline: addWorkingDays(new Date(), daysForTier(enquiry.deadline_tier)),
        internal_notes: `Amendment request — customer-provided original job ref: "${enquiry.original_job_ref}". Scope: ${enquiry.amendment_scope}`,
      };
    }

    const jobRes = await sbFetch("jobs", {
      method: "POST",
      body: JSON.stringify(jobData),
    });
    if (!jobRes.ok) {
      // Non-blocking, matches previous behaviour: the enquiry itself is
      // already saved and admin is already notified. Unlike before,
      // this failure is now actually visible in the function logs.
      console.error("Job creation failed:", await jobRes.text());
    }

    // The quote link is used up: the Quotes page shows it as accepted.
    if (quoteLink) {
      const lRes = await sbFetch(`quote_links?id=eq.${quoteLink.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enquiry_id: enquiry.id, submitted_at: new Date().toISOString() }),
      });
      if (!lRes.ok) console.error("Quote link update failed:", await lRes.text());
    }

    // 3. Auto-send the quote email if a price was already computed.
    if (enquiry.quoted_price) {
      try {
        await fetch(`${SUPABASE_URL}/functions/v1/send-quote-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...serviceKeyHeaders(SERVICE_ROLE_KEY),
          },
          body: JSON.stringify({
            enquiry_id: enquiry.id,
            contact_email: enquiry.contact_email,
            contact_name: enquiry.contact_name,
            introducer_name: enquiry.introducer_name,
            introducer_email: enquiry.introducer_email,
            quoted_price: enquiry.quoted_price,
            deadline_tier: enquiry.deadline_tier,
            survey_type: enquiry.survey_type,
            job_number: enquiry.job_number,
            site_postcode: enquiry.site_postcode,
            site_street: enquiry.site_street,
            travel_cost: enquiry.travel_cost,
            travel_note: enquiry.travel_note,
            decay_tree_count: enquiry.decay_tree_count,
            decay_option: enquiry.decay_option,
          }),
        });
      } catch (e) {
        console.error("Auto quote email failed:", e);
      }
    }

    // quoted_price: the price as saved (travel included); the form passes it to
    // the website's GA4 as the lead value (Trevor, 4 Dec 2026).
    return jsonResponse({ id: enquiry.id, job_number: enquiry.job_number, quoted_price: enquiry.quoted_price ?? null });
  } catch (err) {
    console.error("submit-enquiry error:", err);
    return jsonResponse({ error: err.message }, 500);
  }
});
