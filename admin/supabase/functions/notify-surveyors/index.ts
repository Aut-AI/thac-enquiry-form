// ============================================================
// THAC — notify-surveyors
// Trigger: pg_cron every 5 minutes (migration 20261116006)
// Sends:   1. "New job available" to surveyors whose coverage includes the
//             job. First-pick surveyors get it first; everyone else once the
//             First Pick Window (pricing_settings.first_pick_hours) is over.
//          2. "Job allocated to you" to the surveyor Trevor allocated it to.
// ============================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { serviceKeyHeaders } from '../_shared/service-key.ts';
import { sendEmail, emailWrapper, detailBlock, detailRow, SURVEY_LABELS } from '../_shared/email-templates.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SB_THAC_SERVICE_ROLE_KEY')!;
const headers = { ...serviceKeyHeaders(SERVICE_ROLE_KEY), 'Content-Type': 'application/json' };

function miles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function get(path: string) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers });
  if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  return await r.json();
}
async function patch(path: string, body: unknown) {
  await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'PATCH', headers, body: JSON.stringify(body) });
}

// Expo push (free). Best effort: never let a push failure stop the emails.
async function push(token: string | null | undefined, title: string, body: string, data: Record<string, unknown>) {
  if (!token || !/^Expo(nent)?PushToken\[/.test(token)) return;
  try {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ to: token, title, body, data, sound: 'default', channelId: 'default', priority: 'high' }),
    });
    if (!r.ok) console.error('push failed', await r.text());
  } catch (e) { console.error('push error', e); }
}

// Pay shown in the emails (Trevor, 21 Dec 2026: "can it also say the £value
// to them and show the tree number banding?"). Same maths as claim_job, the
// app (surveyor-new/src/lib/pay.ts) and the CRM (admin/js/thac.js):
// (1 + on-site hours x tree band) x the surveyor's own hourly rate, plus their
// share of the urgency fee. A pay figure set on the job by the office wins.
const BAND_INDEX: Record<string, number> = { '1-20': 1, '21-40': 2, '41-60': 3, '61-80': 4, '81-100': 5 };

interface PayCtx {
  types: Record<string, { perBand: number | null; onSite: number | null }>;
  sharePct: number;
  surchargeByTier: Record<string, number>;
}

async function loadPayCtx(): Promise<PayCtx> {
  const [types, ps, tiers] = await Promise.all([
    get('survey_types?select=survey_type,hours_per_band,hours_on_site').catch(() => []),
    get('pricing_settings?select=surveyor_urgency_share_pct&limit=1').catch(() => []),
    get('deadline_surcharges?select=tier,surcharge').catch(() => []),
  ]);
  const share = ps?.[0]?.surveyor_urgency_share_pct;
  return {
    types: Object.fromEntries((types || []).map((t: any) => [t.survey_type, {
      perBand: t.hours_per_band == null ? null : Number(t.hours_per_band),
      onSite: t.hours_on_site == null ? null : Number(t.hours_on_site),
    }])),
    sharePct: share == null ? 25 : Number(share),
    surchargeByTier: Object.fromEntries((tiers || []).map((t: any) => [t.tier, Number(t.surcharge) || 0])),
  };
}

function bandOf(j: any): string | null {
  return j.tree_count_band || j.enquiries?.tree_count_band || null;
}

function payFor(j: any, rate: unknown, ctx: PayCtx): number | null {
  if (j.surveyor_pay_amount) return Number(j.surveyor_pay_amount);
  const r = Number(rate);
  const t = ctx.types[j.survey_type];
  if (!t || !(r > 0)) return null;
  const idx = BAND_INDEX[bandOf(j) || ''];
  const hours = (t.perBand != null && idx) ? t.perBand * idx : (t.onSite ?? 1);
  const fee = j.urgency_surcharge != null
    ? Number(j.urgency_surcharge)
    : (j.deadline_tier ? ctx.surchargeByTier[j.deadline_tier] || 0 : 0);
  return Math.round(((1 + hours) * r + fee * ctx.sharePct / 100) * 100) / 100;
}

function gbp(n: number): string {
  return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

function jobBlock(j: any, pay: number | null): string {
  const deadline = j.sla_deadline
    ? new Date(j.sla_deadline).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    : 'Not set';
  const band = bandOf(j);
  return detailBlock([
    detailRow('Survey Type', SURVEY_LABELS[j.survey_type] || j.survey_type || '—'),
    detailRow('Site Postcode', j.site_postcode || '—'),
    detailRow('Trees', band ? `${band} trees` : 'Not given'),
    detailRow('Your Pay', pay != null ? gbp(pay) : 'See the app'),
    detailRow('Report Due', deadline),
  ].join(''));
}

serve(async () => {
  let availableSent = 0, allocatedSent = 0;
  try {
    const nowIso = new Date().toISOString();

    // ---- 1. New jobs available ----
    const settings = (await get('pricing_settings?select=first_pick_hours,not_before_reveal_days&limit=1'))[0];
    const revealDays = Number(settings?.not_before_reveal_days ?? 14);
    const windowHours = Number(settings?.first_pick_hours ?? 0);
    const payCtx = await loadPayCtx();
    const surveyors: any[] = await get(
      'surveyors?select=id,full_name,email,hourly_rate,first_pick,does_decay_detection,expo_push_token,home_lat,home_lng,radius_miles&is_active=eq.true&is_paused=eq.false&email=not.is.null');
    const jobs: any[] = await get(
      'jobs?select=id,reference,survey_type,site_postcode,site_lat,site_lng,sla_deadline,deadline_tier,red_at,first_pick_alerted_at,surveyors_alerted_at,not_before,' +
      'tree_count_band,urgency_surcharge,surveyor_pay_amount,enquiries(tree_count_band)' +
      '&dispatch_state=eq.red&surveyor_id=is.null&allocated_surveyor_id=is.null&is_archived=not.eq.true' +
      '&surveyors_alerted_at=is.null&site_lat=not.is.null&site_lng=not.is.null');

    for (const j of jobs) {
      // "Not before" jobs stay hidden until revealDays before the date (Trevor,
      // 1 Dec 2026); alert when they appear, not before.
      if (j.not_before && new Date(j.not_before).getTime() - revealDays * 86400000 > Date.now()) continue;
      const covering = surveyors.filter(s =>
        // Decay detection jobs only go to surveyors who do it (Trevor, 30 Nov 2026).
        (j.survey_type !== 'decay_detection' || s.does_decay_detection) &&
        s.home_lat != null && s.home_lng != null && s.radius_miles != null &&
        miles(Number(s.home_lat), Number(s.home_lng), Number(j.site_lat), Number(j.site_lng)) <= Number(s.radius_miles));
      const firstPickers = covering.filter(s => s.first_pick);
      const inWindow = windowHours > 0 && j.deadline_tier !== '1day' && firstPickers.length > 0 && j.red_at &&
        new Date(j.red_at).getTime() + windowHours * 3600000 > Date.now();

      let recipients: any[];
      if (inWindow) {
        if (j.first_pick_alerted_at) continue;
        recipients = firstPickers;
      } else {
        recipients = j.first_pick_alerted_at ? covering.filter(s => !s.first_pick) : covering;
      }

      const early = inWindow;
      for (const s of recipients) {
        const html = emailWrapper(`
          <h2>New job available near you</h2>
          <p>Hi ${(s.full_name || '').split(' ')[0] || 'there'}, a new job is available in your area${early ? ', and you have first pick of it for the next ' + windowHours + (windowHours === 1 ? ' hour' : ' hours') + '.' : '.'}</p>
          ${jobBlock(j, payFor(j, s.hourly_rate, payCtx))}
          <p>Open the Heaps Arboriculture app and look under Available Jobs to see the full details. It is first come, first served.</p>
        `);
        try { await sendEmail(s.email, `New job available — ${SURVEY_LABELS[j.survey_type] || j.survey_type || 'Survey'}, ${j.site_postcode || ''}`.trim(), html); availableSent++; } catch (e) { console.error('email failed', s.email, e); }
        await push(s.expo_push_token,
          early ? 'First pick: new job near you' : 'New job near you',
          `${SURVEY_LABELS[j.survey_type] || j.survey_type || 'Survey'} · ${j.site_postcode || ''}`.trim(),
          { jobId: j.id });
      }
      await patch(`jobs?id=eq.${j.id}`, inWindow ? { first_pick_alerted_at: nowIso } : { surveyors_alerted_at: nowIso });
    }

    // ---- 2. Allocated to a surveyor ----
    const allocated: any[] = await get(
      'jobs?select=id,reference,survey_type,site_postcode,sla_deadline,allocated_surveyor_id,allocated_at,allocation_alerted_at,allocation_timeout_hours,' +
      'deadline_tier,tree_count_band,urgency_surcharge,surveyor_pay_amount,enquiries(tree_count_band)' +
      '&allocated_surveyor_id=not.is.null&surveyor_id=is.null&allocation_rejected_at=is.null&is_archived=not.eq.true');
    for (const j of allocated) {
      if (j.allocation_alerted_at && j.allocated_at && new Date(j.allocation_alerted_at) >= new Date(j.allocated_at + 'Z')) continue;
      if (j.allocation_alerted_at && !j.allocated_at) continue;
      const s = surveyors.find(x => x.id === j.allocated_surveyor_id);
      if (!s) continue;
      const hrs = j.allocation_timeout_hours || 48;
      const html = emailWrapper(`
        <h2>A job has been allocated to you</h2>
        <p>Hi ${(s.full_name || '').split(' ')[0] || 'there'}, Trevor has allocated you this job.</p>
        ${jobBlock(j, payFor(j, s.hourly_rate, payCtx))}
        <p>Please open the Heaps Arboriculture app and accept it within ${hrs} hours, or hand it back if you can't take it.</p>
      `);
      try { await sendEmail(s.email, `Job allocated to you — ${j.site_postcode || SURVEY_LABELS[j.survey_type] || ''}`.trim(), html); allocatedSent++; } catch (e) { console.error('email failed', s.email, e); continue; }
      await push(s.expo_push_token, 'Job allocated to you',
        `${SURVEY_LABELS[j.survey_type] || j.survey_type || 'Survey'} · ${j.site_postcode || ''} — please accept in the app`.trim(),
        { jobId: j.id });
      await patch(`jobs?id=eq.${j.id}`, { allocation_alerted_at: nowIso });
    }

    return new Response(JSON.stringify({ availableSent, allocatedSent }), { status: 200 });
  } catch (err) {
    console.error('notify-surveyors error:', err);
    return new Response(JSON.stringify({ error: (err as Error).message, availableSent, allocatedSent }), { status: 500 });
  }
});
