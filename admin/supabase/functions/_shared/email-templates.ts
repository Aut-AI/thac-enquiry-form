// ============================================================
// THAC — Email Templates
// Shared across all notification edge functions
// ============================================================

import { serviceKeyHeaders } from './service-key.ts';

// Fallback only: who gets alerts is set in CRM Settings (see sendAlert below).
export const ADMIN_EMAIL = 'trevor@heapsarboriculture.co.uk';
export const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!;
// heapsarboriculture.co.uk is verified in Trevor's own Resend account
// (as of 2026-09-08) -- sending from his real mailbox, not an alias.
export const FROM_ADDRESS = 'Heaps Arboriculture <trevor@heapsarboriculture.co.uk>';
// Replies (e.g. a client sending plans back on their confirmation email) go
// to Trevor's mailbox. Was Nick's inbox while testing; moved 2 Nov 2026.
export const REPLY_TO_ADDRESS = 'trevor@heapsarboriculture.co.uk';
// TESTING ONLY -- CC every outbound email (both admin-facing notifications
// and customer-facing quote/acceptance emails) to Nick while validating the
// new Resend account and the Trevor cutover. Set to null once testing is
// done and this should stop.
// Off since 2026-12-10: each CC counts as a separate email against Resend's
// daily quota, so it was doubling usage. Set back to 'nick@aut-ai.com' to re-enable.
export const TESTING_CC: string | null = null;

// The tree logo (no text), the same image the CRM sidebar and the app use.
// Hosted on the CRM site because email clients need an absolute https image;
// it sits on a white tile because the line drawing is dark on transparent.
export const LOGO_URL = 'https://thac-enquiry-form-production.up.railway.app/admin/img/logo-tree.png';

// ── Base wrapper ────────────────────────────────────────────
// Email clients don't render SVG, and Gmail's webmail in particular does
// not support display:flex at all -- an earlier version of this file used
// flex for the label/value rows and it silently collapsed to zero gap in
// Gmail (confirmed against a real send). Layout below uses actual
// <table>/<tr>/<td> for every place two things need to sit side by side --
// the one layout primitive every email client has supported since forever
// -- with a media query that switches cells to block display to stack on
// narrow screens as a progressive enhancement. Icons are small CSS-drawn
// dots rather than the site's SVG set, spaced with margin (not flex gap),
// same "colour = status, no decorative emoji" principle either way.
export function emailWrapper(content: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #eef3ef; margin: 0; padding: 0; -webkit-font-smoothing: antialiased; }
    table { border-collapse: collapse; }
    .bg { width: 100%; background: #eef3ef; padding: 36px 16px; }
    .container { max-width: 600px; width: 100%; margin: 0 auto; background: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 1px 3px rgba(26,58,42,0.09), 0 8px 24px rgba(26,58,42,0.06); }
    .header { background: #1a3a2a; padding: 26px 32px; }
    .header h1 { color: #ffffff; margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
    .header p { color: #9fc2ac; margin: 4px 0 0; font-size: 12.5px; letter-spacing: 0.01em; }
    .body { padding: 32px; color: #1a1a1a; font-size: 15px; line-height: 1.65; }
    .body h2 { font-size: 19px; margin: 0 0 18px; color: #1a3a2a; font-weight: 700; letter-spacing: -0.01em; }
    .body p { margin: 0 0 14px; }
    .detail-block { background: #f7faf8; border: 1px solid #e2ebe4; border-radius: 10px; margin: 22px 0; }
    .detail-row td { padding: 13px 20px; border-bottom: 1px solid #e6ede8; font-size: 14px; }
    .detail-row:last-child td { border-bottom: none; }
    .detail-label { color: #6b756f; font-weight: 500; white-space: nowrap; padding-right: 18px !important; }
    .detail-value { color: #1a1a1a; font-weight: 600; text-align: right; }
    .badge { display: inline-block; padding: 4px 12px 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 600; white-space: nowrap; }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 7px; }
    .badge-urgent { background: #fde8e8; color: #c0392b; }
    .badge-elevated { background: #f5e6d8; color: #c8773a; }
    .badge-standard { background: #fefce8; color: #b8960a; }
    .badge-grey { background: #f0f0ee; color: #666666; }
    .badge-complete { background: #e8f2ec; color: #1a3a2a; }
    .callout { background: #f5e6d8; border: 1px solid #e8cfb0; border-radius: 10px; padding: 14px 18px; margin: 20px 0; font-size: 13.5px; color: #6b4321; }
    .cta-button { display: inline-block; margin: 26px 0 6px; padding: 13px 30px; background: #1a3a2a; color: #ffffff !important; text-decoration: none; border-radius: 8px; font-size: 14.5px; font-weight: 600; }
    .footer { background: #f7faf8; padding: 20px 32px; text-align: center; font-size: 12px; color: #8a938d; border-top: 1px solid #e6ede8; }
    .footer a { color: #6b756f; }
    @media (max-width: 520px) {
      .bg { padding: 20px 6px; }
      .header, .body, .footer { padding-left: 22px !important; padding-right: 22px !important; }
      .detail-row td { display: block !important; width: 100% !important; padding: 3px 20px !important; border-bottom: none !important; box-sizing: border-box; }
      .detail-row td.detail-label { padding-top: 12px !important; }
      .detail-row td.detail-value { padding-bottom: 12px !important; text-align: left !important; border-bottom: 1px solid #e6ede8 !important; }
      .detail-row:last-child td.detail-value { border-bottom: none !important; }
      .cta-button { display: block; text-align: center; }
    }
  </style>
</head>
<body>
  <div class="bg">
    <div class="container">
      <div class="header">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="vertical-align:middle;width:48px;">
            <div style="background:#ffffff;border-radius:10px;width:48px;height:48px;text-align:center;line-height:0;">
              <img src="${LOGO_URL}" width="40" height="34" alt="Heaps Arboriculture" style="display:inline-block;margin-top:7px;border:0;outline:none;text-decoration:none;">
            </div>
          </td>
          <td style="vertical-align:middle;padding-left:14px;">
            <h1>Heaps Arboriculture</h1>
            <p>CRM Notification System</p>
          </td>
        </tr></table>
      </div>
      <div class="body">
        ${content}
      </div>
      <div class="footer">
        Heaps Arboriculture &nbsp;·&nbsp; This is an automated notification.
      </div>
    </div>
  </div>
</body>
</html>`;
}

// A <detail-block>...</detail-block> section is written as plain rows by
// each function (see detailRow() below) and wrapped into a real table here,
// since Gmail webmail does not support display:flex -- confirmed against a
// real send, where flex-based label/value rows collapsed to zero gap.
export function detailBlock(rows: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="detail-block">${rows}</table>`;
}

export function detailRow(label: string, value: string): string {
  return `<tr class="detail-row"><td class="detail-label">${label}</td><td class="detail-value">${value}</td></tr>`;
}

// ── Send via Resend ─────────────────────────────────────────
export async function sendEmail(to: string | string[], subject: string, html: string) {
  // Any field may hold several addresses ("a@x.com, b@y.com; c@z.com"):
  // everyone on the list gets the email (Trevor, 27 Nov 2026). Duplicates
  // and blanks are dropped.
  const toList = [...new Set((Array.isArray(to) ? to : [to])
    .flatMap((t) => String(t || '').split(/[,;\s]+/))
    .map((t) => t.trim())
    .filter((t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)))];
  if (!toList.length) throw new Error('No valid email address to send to');
  const cc = TESTING_CC && !toList.includes(TESTING_CC) ? [TESTING_CC] : undefined;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: toList,
      ...(cc ? { cc } : {}),
      reply_to: REPLY_TO_ADDRESS,
      // 🌳 on every subject line so Heaps Arboriculture is recognisable at
      // a glance in an inbox list, before the email is even opened.
      subject: `🌳 ${subject}`,
      html,
    }),
  });

  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Resend error: ${error}`);
  }
  return { success: true };
}

// ── Office alerts ───────────────────────────────────────────
// Who gets each CRM alert is set in Settings (table alert_settings, Trevor
// 30 Nov 2026): alert_emails get every alert; extra_email also gets the
// alert types ticked in extra_alerts (his Gmail, for the "accepted" ones).
// Falls back to ADMIN_EMAIL if the settings can't be read.
export type AlertType =
  | 'new_enquiry' | 'quote_accepted' | 'quote_declined' | 'job_created'
  | 'surveyor_claimed' | 'job_handed_back' | 'field_data' | 'unaccepted'
  | 'new_surveyor';

async function alertRecipients(alert: AlertType): Promise<{ to: string[]; extra: boolean }> {
  try {
    const key = Deno.env.get('SB_THAC_SERVICE_ROLE_KEY') || '';
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/alert_settings?select=*&id=eq.1`, {
      headers: serviceKeyHeaders(key),
    });
    if (!res.ok) throw new Error(await res.text());
    const s = (await res.json())?.[0];
    if (!s) throw new Error('no alert_settings row');
    const to = [s.alert_emails];
    const extra = !!s.extra_email && (s.extra_alerts || []).includes(alert);
    if (extra) to.push(s.extra_email);
    return { to, extra };
  } catch (e) {
    console.error('alert_settings unreadable, using ADMIN_EMAIL:', e);
    return { to: [ADMIN_EMAIL], extra: false };
  }
}

export async function sendAlert(alert: AlertType, subject: string, html: string) {
  const { to } = await alertRecipients(alert);
  // Alerts say why they were sent, so it is clear which inbox CRM emails
  // land in and where to change it.
  html = html.replace('This is an automated notification.',
    'This is an automated notification from the THAC CRM. Change who gets these in CRM Settings, Alert emails.');
  return sendEmail(to, subject, html);
}

// ── Survey type labels ──────────────────────────────────────
// ── Standard quote wording ──────────────────────────────────
// Trevor's text for each survey type (Settings > Quote wording, 11 Dec 2026),
// from pricing_settings.quote_wording. Returned as escaped paragraphs for the
// quote emails; empty when there is none or it can't be read.
export async function quoteWordingHtml(surveyType: string | null | undefined): Promise<string> {
  if (!surveyType) return '';
  try {
    const key = Deno.env.get('SB_THAC_SERVICE_ROLE_KEY') || '';
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/pricing_settings?select=quote_wording&limit=1`, {
      headers: serviceKeyHeaders(key),
    });
    if (!res.ok) throw new Error(await res.text());
    const text = (await res.json())?.[0]?.quote_wording?.[surveyType];
    if (!text || !String(text).trim()) return '';
    const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return String(text).trim().split(/\n\s*\n/)
      .map(par => `<p style="font-size:13.5px; line-height:1.6; color:#33403a;">${esc(par.trim()).replace(/\n/g, '<br/>')}</p>`)
      .join('');
  } catch (e) {
    console.error('quote_wording unreadable:', e);
    return '';
  }
}

export const SURVEY_LABELS: Record<string, string> = {
  bs5837:           'BS5837 Tree Survey (Planning)',
  vta:              'Visual Tree Assessment',
  bc:               'BS5837 Stage 2 (AIA/AMS/TPP)',
  subs:             'Subsidence / Building Damage',
  ams:              'Arboricultural Method Statement',
  tpp:              'Tree Protection Plan',
  tpo:              'TPO Application',
  lscp:             'Landscaping Plans',
  mortgage:         'Mortgage / Insurer Report',
  supervision:      'Site Supervision',
  amendment:        'Amendment',
  planning_stage1:  'Planning — Stage 1 (BS5837)',
  planning_stage2:  'Planning — Stage 2 (AIA/AMS/TPP)',
  health_safety:    'Tree Condition / Risk Survey',
  insurer_mortgage: 'Insurer / Mortgage Lender',
  subsidence:       'Building Damage / Subsidence',
  nhbc:             'Foundation Depths (NHBC)',
  site_visit:       'Site Visit & Advice',
  resistograph:     'Resistograph Testing',
  decay_detection:  'Decay Detection (Resistograph)',
  other:            'Other',
};

// Decay detection: what the client wants (Trevor, 30 Nov 2026)
export const DECAY_LABELS: Record<string, string> = {
  testing:  'Testing and verbal advice',
  readings: 'Testing, plus copies of the readings',
  report:   'Testing and a full report (includes the readings)',
};

// ── Deadline tier labels ─────────────────────────────────────
export const DEADLINE_LABELS: Record<string, string> = {
  '1day':    'Next working day',
  '3days':   'Within 3 working days',
  '5days':   'Within 5 working days',
  '7days':   'Within 7 working days',
  '10days':  'Within 10 working days',
  '15days':  'Within 15 working days or more',
  'no_rush': 'No rush (just looking)',
};

// ── A small solid-colour dot, replacing 🔴🟠🟡🟢⚫ -- renders reliably in
// every email client, unlike SVG or the site's own icon() helper.
export function statusDot(hex: string): string {
  return `<span class="dot" style="background:${hex};"></span>`;
}

// ── Urgency state badge (uses urgency_state values: red/orange/yellow/grey)
const URGENCY_META: Record<string, { cls: string; hex: string; label: string }> = {
  red:    { cls: 'badge-urgent',   hex: '#c0392b', label: 'Urgent — within 3 working days' },
  orange: { cls: 'badge-elevated', hex: '#c8773a', label: 'Elevated — within 5 working days' },
  yellow: { cls: 'badge-standard', hex: '#b8960a', label: 'Standard — within 7 working days' },
  grey:   { cls: 'badge-grey',     hex: '#666666', label: 'Low Priority — 10 working days / No rush' },
  green:  { cls: 'badge-complete', hex: '#1a3a2a', label: 'Complete' },
};

export function urgencyStateBadge(state: string): string {
  const m = URGENCY_META[state];
  if (!m) return `<span class="badge badge-grey">${state || '—'}</span>`;
  return `<span class="badge ${m.cls}">${statusDot(m.hex)}${m.label}</span>`;
}
