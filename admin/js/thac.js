/* ============================================================
   THAC Admin CRM — Shared Utilities
   ============================================================ */

// Google Maps API key — THAC Maps project (aut-ai.com)
const GOOGLE_MAPS_KEY = 'AIzaSyASYhjvlDMi4-BXKVtXA74eUoV1gQWRmjI';

// ============================================================
// ICON SYSTEM — inline line icons (24x24 grid, currentColor), replacing
// the emoji that used to be hand-typed into every page. Single shared
// source so e.g. "Archived" is always the same glyph everywhere.
// ============================================================

const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  briefcase: '<rect x="3" y="7.5" width="18" height="12.5" rx="2"/><path d="M8.5 7.5V5.8a1.8 1.8 0 0 1 1.8-1.8h3.4a1.8 1.8 0 0 1 1.8 1.8V7.5"/><line x1="3" y1="13" x2="21" y2="13"/>',
  map: '<path d="M9 5 3.5 7v12L9 17l6 2 5.5-2V5L15 7l-6-2Z"/><line x1="9" y1="5" x2="9" y2="17"/><line x1="15" y1="7" x2="15" y2="19"/>',
  mapPin: '<path d="M12 21s7-7.6 7-12.4A7 7 0 0 0 5 8.6C5 13.4 12 21 12 21Z"/><circle cx="12" cy="8.6" r="2.4"/>',
  users: '<circle cx="8.5" cy="8" r="3"/><path d="M3 19.5c0-3.3 2.5-5.7 5.5-5.7s5.5 2.4 5.5 5.7"/><circle cx="17" cy="9" r="2.4"/><path d="M15.3 14c2.3.4 3.7 2.3 3.7 5"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c0-4 3.2-6.6 7.2-6.6s7.2 2.6 7.2 6.6"/>',
  userCheck: '<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 20c0-3.7 2.7-6.1 6-6.1"/><path d="M14.5 15.5l2 2 4-4.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><line x1="3.5" y1="9.8" x2="20.5" y2="9.8"/><line x1="8" y1="3" x2="8" y2="6.6"/><line x1="16" y1="3" x2="16" y2="6.6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><line x1="12" y1="2.5" x2="12" y2="5.3"/><line x1="12" y1="18.7" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="5.3" y2="12"/><line x1="18.7" y1="12" x2="21.5" y2="12"/><line x1="5.4" y1="5.4" x2="7.4" y2="7.4"/><line x1="16.6" y1="16.6" x2="18.6" y2="18.6"/><line x1="5.4" y1="18.6" x2="7.4" y2="16.6"/><line x1="16.6" y1="7.4" x2="18.6" y2="5.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.3" y1="15.3" x2="21" y2="21"/>',
  x: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  menu: '<line x1="4" y1="6.5" x2="20" y2="6.5"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17.5" x2="20" y2="17.5"/>',
  check: '<path d="M4.5 12.5l5 5L20 6.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M7.8 12.3l2.7 2.7L16.4 9"/>',
  alertTriangle: '<path d="M12 3.3 21.5 20H2.5Z"/><line x1="12" y1="9.3" x2="12" y2="14"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>',
  helpCircle: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.4 2.4 0 1 1 3.4 2.2c-.9.4-1.4 1-1.4 2.1"/><circle cx="12" cy="16.8" r="1" fill="currentColor" stroke="none"/>',
  infoCircle: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.4" r="1" fill="currentColor" stroke="none"/>',
  trash: '<polyline points="4 7 20 7"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.3l3.6 2.1"/>',
  alarm: '<circle cx="12" cy="12.5" r="8"/><path d="M12 8.5v4.5l3 1.8"/><line x1="6.5" y1="4" x2="4.7" y2="2.3"/><line x1="17.5" y1="4" x2="19.3" y2="2.3"/>',
  pause: '<rect x="7.5" y="5" width="3.2" height="14" rx="1"/><rect x="13.3" y="5" width="3.2" height="14" rx="1"/>',
  archive: '<rect x="3.5" y="4" width="17" height="4" rx="1"/><path d="M4.8 8v10.5a1.5 1.5 0 0 0 1.5 1.5h11.4a1.5 1.5 0 0 0 1.5-1.5V8"/><line x1="10" y1="12.2" x2="14" y2="12.2"/>',
  pencil: '<path d="M4 20l0.8-3.6L15.4 5.8l2.8 2.8L7.6 19.2 4 20Z"/><line x1="13.8" y1="7.4" x2="16.6" y2="10.2"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  refresh: '<path d="M4.5 12a7.5 7.5 0 0 1 13-5.1l1.5 1.6"/><polyline points="18.5 4.5 19 8.5 15 8.5"/><path d="M19.5 12a7.5 7.5 0 0 1-13 5.1L5 15.5"/><polyline points="5.5 19.5 5 15.5 9 15.5"/>',
  link: '<rect x="4.3" y="10" width="8" height="4" rx="2" transform="rotate(-45 8.3 12)"/><rect x="11.7" y="10" width="8" height="4" rx="2" transform="rotate(-45 15.7 12)"/>',
  paperclip: '<path d="M8 12.8V6.5a3 3 0 0 1 6 0v9.3a1.7 1.7 0 0 1-3.4 0V7.8"/>',
  download: '<path d="M12 3.5v11.5"/><polyline points="7.5 11 12 15.5 16.5 11"/><line x1="5" y1="20" x2="19" y2="20"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><polyline points="4 7 12 13 20 7"/>',
  currency: '<circle cx="12" cy="12" r="9"/><text x="12" y="16" font-size="10.5" text-anchor="middle" font-family="DM Sans, sans-serif" font-weight="700" stroke="none" fill="currentColor">£</text>',
  chartBar: '<line x1="3.5" y1="20.5" x2="20.5" y2="20.5"/><rect x="5" y="14" width="3.6" height="6.3" rx="0.6"/><rect x="10.2" y="9.5" width="3.6" height="10.8" rx="0.6"/><rect x="15.4" y="4.5" width="3.6" height="15.8" rx="0.6"/>',
  receipt: '<path d="M6 3h12v17.5l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z"/><line x1="8.6" y1="8" x2="15.4" y2="8"/><line x1="8.6" y1="12" x2="15.4" y2="12"/>',
  document: '<path d="M7 3h6.5l4.5 4.5V21H7Z"/><path d="M13.5 3v4.5H18"/><line x1="9.5" y1="13" x2="15" y2="13"/><line x1="9.5" y1="16.5" x2="15" y2="16.5"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><polyline points="4.5 17 9 12.5 12.5 16 16 12 20 16.5"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l4.5-2.6v9.2L16 14Z"/>',
  lightbulb: '<path d="M9.2 18.2h5.6"/><path d="M12 3.3a6 6 0 0 0-3.4 10.9c.6.5 1 1.2 1 2h4.8c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.3Z"/><line x1="10.2" y1="21" x2="13.8" y2="21"/>',
  stopwatch: '<circle cx="12" cy="13.5" r="8"/><line x1="12" y1="13.5" x2="12" y2="9.3"/><line x1="9.7" y1="2" x2="14.3" y2="2"/><line x1="12" y1="2" x2="12" y2="4.3"/>',
  flag: '<line x1="6" y1="3" x2="6" y2="21"/><path d="M6 4.5h12l-3.2 4.2 3.2 4.2H6Z"/>',
  arrowLeft: '<line x1="20" y1="12" x2="5" y2="12"/><polyline points="10.5 6.5 5 12 10.5 17.5"/>',
  arrowRight: '<line x1="4" y1="12" x2="19" y2="12"/><polyline points="13.5 6.5 19 12 13.5 17.5"/>',
  layers: '<polygon points="12 3 21 8 12 13 3 8 12 3"/><polyline points="3 13 12 18 21 13"/>',
  chevronUp: '<polyline points="5.5 15.5 12 9 18.5 15.5"/>',
  chevronDown: '<polyline points="5.5 8.5 12 15 18.5 8.5"/>',
  filter: '<path d="M4 5.5h16l-6.2 7.3v5.2l-3.6 1.8v-7Z"/>',
  panelCollapse: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><line x1="9.5" y1="4.5" x2="9.5" y2="19.5"/><polyline points="16 9.5 13.5 12 16 14.5"/>',
  panelExpand: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><line x1="9.5" y1="4.5" x2="9.5" y2="19.5"/><polyline points="13 9.5 15.5 12 13 14.5"/>',
  logOut: '<path d="M9.5 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h3.5"/><polyline points="14.5 8 19 12 14.5 16"/><line x1="19" y1="12" x2="9.5" y2="12"/>',
};

function icon(name, size = 16) {
  const body = ICON_PATHS[name];
  if (!body) return '';
  return `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

// Brand mark: the Heaps tree logo (the 🌳 emoji and later a flat fir icon before it).
function brandMark(size = 20) {
  return `<img class="brand-mark" src="img/logo-tree.png" alt="" width="${Math.round(size * 432 / 372)}" height="${size}">`;
}

// Small solid-colour dot for severity/urgency, replacing 🔴🟠🟡🟢⚫ — the
// colour comes from the CSS custom properties below instead of however the
// viewer's OS happens to render an emoji.
function dot(tone) {
  return `<span class="status-dot status-dot-${tone}"></span>`;
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================

function showToast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : type === 'warning' ? 'warning' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ============================================================
// DATE FORMATTING
// ============================================================

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((now - d) / 1000);

  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return formatDate(dateStr);
}

// ============================================================
// URGENCY CALCULATION
// ============================================================

// Badge/row styling for a deadline option, via the shared URGENCY_TIERS mapping below
const _URGENCY_STYLE = {
  red:    { tier: 'urgent',   label: 'Urgent',   class: 'badge-urgent' },
  orange: { tier: 'elevated', label: 'Elevated', class: 'badge-elevated' },
  yellow: { tier: 'standard', label: 'Standard', class: 'badge-standard' },
  grey:   { tier: 'low',      label: 'Low',      class: 'badge-low' },
};

function getUrgencyTier(deadlineTier) {
  return _URGENCY_STYLE[urgencyFromTier(deadlineTier)];
}

function getUrgencyRowClass(deadlineTier) {
  return 'urgency-' + getUrgencyTier(deadlineTier).tier;
}

// ============================================================
// SURVEY TYPE LABELS
// ============================================================

const SURVEY_TYPE_LABELS = {
  // Admin CRM keys
  bs5837:      'BS5837 Tree Survey (Planning)',
  vta:         'Visual Tree Assessment',
  bc:          'BS5837 Stage 2 (AIA/AMS/TPP)',
  subs:        'Subsidence / Building Damage',
  ams:         'Arboricultural Method Statement',
  tpp:         'Tree Protection Plan',
  tpo:         'TPO Application',
  lscp:        'Landscaping Plans',
  mortgage:    'Mortgage / Insurer Report',
  supervision: 'Site Supervision',
  amendment:   'Amendment',
  other:       'Other',
  // Enquiry form keys
  planning_stage1:  'Planning — Stage 1 (BS5837)',
  planning_stage2:  'Planning — Stage 2 (AIA/AMS/TPP)',
  health_safety:    'Tree Condition / Risk Survey',
  insurer_mortgage: 'Insurer / Mortgage Lender',
  subsidence:       'Building Damage / Subsidence',
  nhbc:             'Foundation Depths (NHBC)',
  site_visit:       'Site Visit & Advice',
  resistograph:     'Resistograph Testing',
  decay_detection:  'Decay Detection (Resistograph)',
};

// Jobs from outside that nobody in the office has opened yet (Trevor,
// 11 Dec 2026): website, quote-link and report-request jobs start with
// office_seen_at null; the CRM's own New job sets it. Opening the job page
// clears it. An accepted quote sets it back to null (respond-to-quote).
// Undefined (column not selected) never flags.
function isUnseenJob(j) {
  return !!j && j.office_seen_at === null;
}
function newJobTag(j) {
  return isUnseenJob(j) ? '<div><span class="new-job-tag" title="Came in from the website, a quote link or a report request (or its quote was just accepted), and hasn\'t been opened since">New · from website</span></div>' : '';
}

function getSurveyLabel(type) {
  return SURVEY_TYPE_LABELS[type] || type || '—';
}

// ============================================================
// DEADLINE LABELS
// ============================================================

const DEADLINE_LABELS = {
  '1day':    'Next working day',
  '3days':   'Within 3 working days',
  '5days':   'Within 5 working days',
  '7days':   'Within 7 working days',
  '10days':  'Within 10 working days',
  '15days':  'Within 15 working days or more',
  'no_rush': 'No rush (just looking)',
};

// ============================================================
// URGENCY <-> ENQUIRY-FORM DEADLINE <-> SLA
// One table for the whole admin. The enquiry form offers 3 / 5 / 10 / 15
// working days; each option is one urgency, and the SLA deadline is that many
// working days out. Keep in step with supabase/functions/_shared/urgency.ts.
// ============================================================

const URGENCY_TIERS = {
  red:    { tier: '3days',  days: 3,  label: 'Urgent' },
  orange: { tier: '5days',  days: 5,  label: 'Elevated' },
  yellow: { tier: '10days', days: 10, label: 'Standard' },
  grey:   { tier: '15days', days: 15, label: 'Low' },
};

function urgencyFromTier(tier) {
  if (tier === '1day' || tier === '3days') return 'red';   // 1day: report request form only
  if (tier === '5days') return 'orange';
  if (tier === '7days' || tier === '10days') return 'yellow';   // 7days: retired option, still on old rows
  return 'grey';
}

// N working days (Mon-Fri) after `from`, as YYYY-MM-DD
function addWorkingDays(from, n) {
  const d = new Date(from);
  let counted = 0;
  while (counted < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) counted++;
  }
  return d.toISOString().slice(0, 10);
}

function getDeadlineLabel(tier) {
  return DEADLINE_LABELS[tier] || tier || '—';
}

// ============================================================
// STATUS BADGE HTML
// ============================================================

function statusBadge(status) {
  if (!status) return '<span class="badge badge-low">—</span>';
  const label = status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  return `<span class="badge badge-${status}">${label}</span>`;
}

function urgencyBadge(deadlineTier) {
  const u = getUrgencyTier(deadlineTier);
  return `<span class="badge ${u.class}">${dot(u.tier)}${u.label}</span>`;
}

// ============================================================
// DISPATCH / SURVEYOR STATUS META — single source of truth for the
// red/orange/yellow/green traffic-light states, previously copy-pasted
// (with drifting emoji, e.g. 📦 vs 🗄 for "Archived") into 5+ pages.
// ============================================================

// Job stages, in Trevor's process (19 Oct 2026). The stored values are the
// original colour codes, kept so app builds already on phones keep working:
// orange is "Allocated" (a green pin on the map), yellow is "Survey done".
const DISPATCH_META = {
  pending_approval:  { label: 'Pending',  cls: 'badge-low',      glyph: 'clock' },
  waiting_for_plans: { label: 'Awaiting Plans',  cls: 'badge-low',      glyph: 'clock' },
  red:               { label: 'Unallocated',        cls: 'badge-urgent',   tone: 'urgent' },
  orange:            { label: 'Allocated',          cls: 'badge-accepted', tone: 'complete' },
  yellow:            { label: 'Survey Done',        cls: 'badge-standard', tone: 'standard' },
  data_received:     { label: 'Data Received',      cls: 'badge-elevated', tone: 'elevated' },
  awaiting_client:   { label: 'Awaiting Client',    cls: 'badge-low',      glyph: 'clock' },
  green:             { label: 'Report Sent',        cls: 'badge-accepted', tone: 'complete' },
  archived:          { label: 'Archived',           cls: 'badge-low',      glyph: 'archive' },
};

// Longer wording for the job page header, where there's room.
const DISPATCH_LONG = {
  yellow:        'Survey done, awaiting data from surveyor',
  data_received: 'Survey data received, report to complete',
};

// Labels that depend on more than the stage: whether a job waiting on the
// client has been part invoiced, and whether an archived job was completed
// (report sent and invoiced) or declined.
function jobStageLabel(job, long = false) {
  if (!job) return '—';
  const s = job.dispatch_state;
  if (s === 'awaiting_client') {
    return job.invoice1_date ? 'Part Complete' : 'Awaiting Client · Not Invoiced';
  }
  // Amendments skip the survey stages: once booked in they are office work
  // until Report & Invoice Sent.
  if (isAmendmentJob(job) && s === 'data_received') return long ? 'Amendment, office work: invoice when done' : 'Amendment · To Invoice';
  if (s === 'red' && job.plans_outstanding) return 'Unallocated · Awaiting Plans';
  if (s === 'orange' && job.plans_outstanding) return 'Allocated · Awaiting Plans';
  if (s === 'archived') return job.report_finalised ? 'Job Complete' : 'Archived';
  return (long && DISPATCH_LONG[s]) || getDispatchMeta(s).label;
}

const URGENCY_COLOR_META = {
  red:    { label: 'Urgent',   cls: 'badge-urgent',   tone: 'urgent' },
  orange: { label: 'Elevated', cls: 'badge-elevated', tone: 'elevated' },
  yellow: { label: 'Standard', cls: 'badge-standard', tone: 'standard' },
  grey:   { label: 'Low',      cls: 'badge-low',      tone: 'low' },
  green:  { label: 'Complete', cls: 'badge-accepted', tone: 'complete' },
};

function getDispatchMeta(state) {
  return DISPATCH_META[state] || { label: state || '—', cls: 'badge-low', tone: 'low' };
}

function getUrgencyColorMeta(color) {
  return URGENCY_COLOR_META[color] || { label: color || '—', cls: 'badge-low', tone: 'low' };
}

function dispatchGlyph(state) {
  const m = getDispatchMeta(state);
  return m.glyph ? icon(m.glyph, 12) : dot(m.tone);
}

// What happened before each status and what has to happen next. Shown as a hover
// helper on any element carrying data-status (badges, filter tabs, dashboard rows).
// Keep in step with help/job-journey.html.
const STATUS_HELP = {
  pending_approval: { label: 'Pending',
    before: 'A website quote was sent but the customer has not accepted it yet, or the job was taken off the map.',
    next: 'When the customer accepts the quote the job goes straight onto the map as Unallocated. Put it on the map yourself with Put on Map.' },
  waiting_for_plans: { label: 'Awaiting plans',
    before: 'Old stage, no longer used. Jobs awaiting plans are now on the map with an Awaiting Plans flag.',
    next: 'Press Plans Received on the job page.' },
  red: { label: 'Unallocated (red pin)',
    before: 'The customer accepted the quote, or you added the job. It went straight onto the map.',
    next: 'Create the database (urgent jobs first), set Database to what you made it with (JPEG, or JPEG and DXF; N/A if none is needed), and draft the report. A surveyor in range claims it in the app, or you allocate it.' },
  orange: { label: 'Allocated (green pin)',
    before: 'A surveyor claimed it (or accepted an allocation) and agreed to the NDA. You were emailed to get the database to them.',
    next: 'Send the database to the surveyor. They visit the site and tap Survey Done. Unassign Surveyor puts it back on the map.' },
  yellow: { label: 'Survey done, awaiting data from surveyor',
    before: 'The surveyor visited the site and tapped Survey Done. The pin left the map.',
    next: 'The surveyor tidies the database, puts it with photos and site notes in SharePoint, then taps Data Sent.' },
  data_received: { label: 'Survey data received, report to complete',
    before: 'The surveyor put the data in SharePoint and tapped Data Sent. You were emailed.',
    next: 'Finish the job: Report & Invoice Sent (job complete), or Tree Data Sent, part invoiced or not invoiced, while you wait for the client.' },
  awaiting_client: { label: 'Awaiting further info from client',
    before: 'You sent the tree data and are waiting on the client (for example their plans). Shown as part invoiced or not invoiced.',
    next: 'When the client comes back, finish the report and press Report & Invoice Sent. The job is then complete.' },
  plans: { label: 'Awaiting plans',
    before: 'The job is on the map, but the plans have not arrived yet. Surveyors can still claim it. The SLA clock is running.',
    next: 'Chase the client for the plans, then press Plans Received on the job page.' },
  amendment: { label: 'Amendment (office work)',
    before: 'An amendment to a report (or a report to complete) was added with New job, or a client request was booked in. It never goes on the map.',
    next: 'Do the work, then raise the invoice and press Report & Invoice Sent. The job is then complete.' },
  unaccepted: { label: 'Allocated, not accepted',
    before: 'You allocated the job to a surveyor but they have not accepted it (and the NDA) in the app yet.',
    next: 'Chase the surveyor, or open the job and Take Back to put it back on the map. You are emailed if it sits for 2 days.' },
  green: { label: 'Report sent',
    before: 'An older job whose report was marked sent before invoicing and reporting became one step.',
    next: 'Record the invoice. It archives itself once fully invoiced.' },
  archived: { label: 'Job complete / archived',
    before: 'The report and invoice were sent (Job Complete), or the customer declined the quote (Archived).',
    next: 'Nothing, unless an invoice is still to be marked paid.' },
};

function statusHelpAttr(state) {
  return STATUS_HELP[state] ? ` data-status="${state}" tabindex="0"` : '';
}

// Database status. Trevor's options (2 Dec 2026), so others reading the CRM
// can tell what was done: To do (default) / N/A (SVAs need no database) /
// Done with JPEG (a digital plan isn't always needed) / Done with JPEG and DXF
// (Planning and BCs). Stored as '' (axi_prepared false), 'na', 'jpeg',
// 'jpeg_dxf'; 'created' = ticked before any of this (plan not recorded).
// Only "To do" is outstanding.
const DATABASE_OPTIONS = [
  ['',         'To do'],
  ['na',       'N/A (no database needed)'],
  ['jpeg',     'Done with JPEG'],
  ['jpeg_dxf', 'Done with JPEG and DXF'],
];

function databaseValue(j) {
  if (!j.axi_prepared) return '';
  return j.database_plan === 'digital' ? 'jpeg_dxf' : (j.database_plan || 'created');
}

function databaseLabel(j) {
  const v = databaseValue(j);
  return v === 'created' ? 'Done' : DATABASE_OPTIONS.find(o => o[0] === v)?.[1] || 'Done';
}

// True when the database is still to be made.
function databaseTodo(j) {
  return databaseValue(j) === '';
}

// The columns to save for a new database value, given the job as it is now.
function databaseUpdates(j, value) {
  if (!value) return { axi_prepared: false, axi_prepared_at: null, database_plan: null };
  return {
    axi_prepared: true,
    axi_prepared_at: j.axi_prepared_at || new Date().toISOString(),
    database_plan: value === 'created' ? null : value,
  };
}

// Compact dropdown for tables. `handler(jobId, selectEl)` saves it.
function databaseSelect(j, handler) {
  const v = databaseValue(j);
  const opts = [['', 'To do'], ['na', 'N/A'], ['jpeg', 'Done with JPEG'], ['jpeg_dxf', 'Done with JPEG and DXF'],
    ...(v === 'created' ? [['created', 'Done']] : [])];
  const todo = v === '';
  return `<select class="db-select${todo ? ' todo' : ''}" title="${escapeHtml(databaseLabel(j))}" onclick="event.stopPropagation()"
    onchange="${handler}('${j.id}', this)">${opts.map(([k, l]) =>
      `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}

// Pass the job as well to get the fuller label (part invoiced, job complete),
// and long = true for Trevor's full wording where there's room.
function dispatchBadge(state, job, long = false) {
  // Allocated in the CRM but the surveyor hasn't accepted yet: amber, not
  // the red "Unallocated" (Trevor, 30 Nov 2026; amber pin on the map too).
  if (job && state === 'red' && job.allocated_surveyor_id && !job.surveyor_id && !job.allocation_rejected_at) {
    return `<span class="badge badge-elevated"${statusHelpAttr('unaccepted')}>${icon('clock', 12)}Allocated (pending)</span>`;
  }
  if (job && state === 'data_received' && isAmendmentJob(job)) {
    return `<span class="badge badge-elevated"${statusHelpAttr('amendment')}>${icon('pencil', 12)}${jobStageLabel(job, long)}</span>`;
  }
  const m = getDispatchMeta(state);
  const label = job ? jobStageLabel(job, long) : m.label;
  return `<span class="badge ${m.cls}"${statusHelpAttr(state)}>${dispatchGlyph(state)}${label}</span>`;
}

function urgencyColorBadge(color) {
  const m = getUrgencyColorMeta(color);
  return `<span class="badge ${m.cls}">${dot(m.tone)}${m.label}</span>`;
}

const SURVEYOR_STATUS_META = {
  pending:  { label: 'Pending Approval', cls: 'badge-elevated', glyph: 'clock' },
  active:   { label: 'Active',           cls: 'badge-accepted', glyph: 'checkCircle' },
  paused:   { label: 'Paused',           cls: 'badge-low',      glyph: 'pause' },
  archived: { label: 'Archived',         cls: 'badge-low',      glyph: 'archive' },
};

function surveyorStatusBadge(status) {
  const m = SURVEYOR_STATUS_META[status] || SURVEYOR_STATUS_META.paused;
  return `<span class="badge ${m.cls}">${icon(m.glyph, 12)}${m.label}</span>`;
}

// Login-account status for a surveyor's linked app account (separate from
// their CRM record status above).
function accountStatusBadge(account) {
  if (!account) return '<span class="badge badge-low">No login</span>';
  if (account.banned_until && new Date(account.banned_until) > new Date()) {
    return `<span class="badge badge-low">${icon('pause', 12)}Disabled</span>`;
  }
  if (!account.email_confirmed_at) {
    return `<span class="badge badge-elevated">${icon('clock', 12)}Invited</span>`;
  }
  return `<span class="badge badge-accepted">${icon('checkCircle', 12)}Active</span>`;
}

// Traffic-light status for an expiry date (insurance / DBS documents).
function expiryStatus(dateStr) {
  if (!dateStr) return { cls: 'badge-low', label: '— Not set', detail: '' };
  const days = Math.floor((new Date(dateStr) - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0)   return { cls: 'badge-urgent',   label: `${dot('urgent')}Expired`,        detail: `Expired ${Math.abs(days)}d ago` };
  if (days <= 30) return { cls: 'badge-elevated', label: `${dot('elevated')}${days}d left`, detail: `Expires ${formatDate(dateStr)}` };
  return             { cls: 'badge-accepted', label: `${dot('complete')}Valid`,          detail: `Expires ${formatDate(dateStr)}` };
}

// ============================================================
// SIDEBAR ACTIVE STATE
// ============================================================

function setActiveNav(pageId) {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.dataset.page === pageId) item.classList.add('active');
  });
}

// ============================================================
// SIDEBAR HTML (shared across all pages)
// ============================================================

// Reports is part of the solution for everyone (unhidden 25 Nov 2026).
function reportsUnlocked() { return true; }

function renderSidebar(activePage) {
  const user = getUser();
  const initials = user?.email ? user.email[0].toUpperCase() : 'T';

  setTimeout(() => {
    const topbar = document.querySelector('.topbar');
    if (topbar && !topbar.querySelector('.menu-toggle')) {
      const btn = document.createElement('button');
      btn.className = 'menu-toggle';
      btn.innerHTML = icon('menu', 18);
      btn.setAttribute('onclick', 'toggleSidebar()');
      btn.setAttribute('aria-label', 'Open menu');
      topbar.insertBefore(btn, topbar.firstChild);
    }
    if (topbar && !topbar.querySelector('.help-btn')) {
      const help = document.createElement('button');
      help.className = 'help-btn';
      help.type = 'button';
      help.innerHTML = icon('helpCircle', 19);
      help.title = 'How jobs move through the system';
      help.setAttribute('aria-label', 'Help: how jobs move through the system');
      help.setAttribute('onclick', 'openHelp()');
      topbar.appendChild(help);
    }
    // Icon-only mode shows no labels, so give each link a tooltip
    document.querySelectorAll('.sidebar .nav-item[data-page]').forEach(a => { a.title = a.textContent.trim(); });
    syncCollapseButton();
    syncTipsButton();
    refreshSidebarUser();
  }, 0);
  try { document.documentElement.classList.toggle('sb-collapsed', localStorage.getItem('thac_sidebar') === 'collapsed'); } catch (e) { /* storage blocked */ }

  return `
    <div class="sidebar-overlay" id="sidebarOverlay" onclick="closeSidebar()"></div>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">
        <div style="display:flex;align-items:center;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="logo-tile"><img src="img/logo-tree.png" alt="" width="40" height="34"></span>
            <div>
              <div class="logo-name">THAC</div>
              <div class="logo-sub">Heaps Arboriculture</div>
            </div>
          </div>
          <button class="sidebar-close" onclick="closeSidebar()" aria-label="Close menu">${icon('x', 16)}</button>
        </div>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section">Main</div>
        <a href="dashboard.html" class="nav-item ${activePage === 'dashboard' ? 'active' : ''}" data-page="dashboard">
          <span class="nav-icon">${icon('dashboard', 16)}</span> Dashboard
        </a>
        <a href="jobs.html" class="nav-item ${activePage === 'jobs' ? 'active' : ''}" data-page="jobs">
          <span class="nav-icon">${icon('briefcase', 16)}</span> Jobs
        </a>
        <a href="map.html" class="nav-item ${activePage === 'map' ? 'active' : ''}" data-page="map">
          <span class="nav-icon">${icon('map', 16)}</span> Live Map
        </a>
        ${reportsUnlocked() ? `<a href="reports.html" class="nav-item ${activePage === 'reports' ? 'active' : ''}" data-page="reports">
          <span class="nav-icon">${icon('chartBar', 16)}</span> Reports
        </a>` : ''}
        <a href="quotes.html" class="nav-item ${activePage === 'quotes' ? 'active' : ''}" data-page="quotes">
          <span class="nav-icon">${icon('receipt', 16)}</span> Quote Links
        </a>
        <a href="clients.html" class="nav-item ${activePage === 'clients' ? 'active' : ''}" data-page="clients">
          <span class="nav-icon">${icon('users', 16)}</span> Clients
        </a>
        <a href="work-log.html" class="nav-item ${activePage === 'worklog' ? 'active' : ''}" data-page="worklog">
          <span class="nav-icon">${icon('search', 16)}</span> Work Log
        </a>
        <div class="nav-section">System</div>
        <a href="surveyors.html" class="nav-item ${activePage === 'surveyors' ? 'active' : ''}" data-page="surveyors">
          <span class="nav-icon">${icon('userCheck', 16)}</span> Surveyors
        </a>
        <a href="outcodes.html" class="nav-item ${activePage === 'outcodes' ? 'active' : ''}" data-page="outcodes">
          <span class="nav-icon">${icon('mapPin', 16)}</span> Postcode Areas
        </a>
        <a href="surveyor-time-off.html" class="nav-item ${activePage === 'availability' ? 'active' : ''}" data-page="availability">
          <span class="nav-icon">${icon('calendar', 16)}</span> Availability
        </a>
        <a href="users.html" class="nav-item nav-admin-only ${activePage === 'users' ? 'active' : ''}" data-page="users">
          <span class="nav-icon">${icon('user', 16)}</span> System Users
        </a>
        <a href="settings.html" class="nav-item nav-admin-only ${activePage === 'settings' ? 'active' : ''}" data-page="settings">
          <span class="nav-icon">${icon('gear', 16)}</span> Settings
        </a>
      </nav>
      <div class="sidebar-footer">
        <button class="sidebar-collapse" id="sidebarTips" onclick="toggleStatusTips()" style="margin-bottom:2px;"></button>
        <button class="sidebar-collapse" id="sidebarCollapse" onclick="toggleSidebarCollapse()"></button>
        <div class="user-info">
          <div class="user-avatar" id="sidebarAvatar">${initials}</div>
          <div>
            <div class="user-name" id="sidebarUserName">${user?.email || ''}</div>
            <div class="user-role" id="sidebarUserRole">&nbsp;</div>
          </div>
        </div>
        <button class="btn-logout" onclick="logout()" title="Sign Out"><span class="lo-ico">${icon('logOut', 15)}</span><span class="lo-txt">Sign Out</span></button>
      </div>
    </aside>
  `;
}

// Fetches the signed-in user's own public.users row fresh on every page
// load (rather than trusting whatever was cached in thac_session at login
// time) so the sidebar name/role and the nav-admin-only items reflect the
// current DB state, not stale data from whenever they last logged in.
let currentUserRole = null;

async function refreshSidebarUser() {
  const user = getUser();
  if (!user) return;

  const nameEl = document.getElementById('sidebarUserName');
  const roleEl = document.getElementById('sidebarUserRole');
  const avatarEl = document.getElementById('sidebarAvatar');

  try {
    const rows = await dbGet('users', { select: 'full_name,role,is_active', id: `eq.${user.id}` });
    const me = rows?.[0];

    if (me && me.is_active) {
      currentUserRole = me.role;
      if (nameEl) nameEl.textContent = me.full_name || user.email;
      if (roleEl) roleEl.textContent = me.role.charAt(0).toUpperCase() + me.role.slice(1);
      if (avatarEl) avatarEl.textContent = (me.full_name || user.email)[0].toUpperCase();
    } else {
      // No public.users row (or deactivated) -- not CRM staff, e.g. a
      // surveyor-only login. They have no RLS access to anything admin-only
      // regardless of what this page shows, but hide the links too.
      currentUserRole = null;
      if (roleEl) roleEl.textContent = me ? 'Disabled' : 'No CRM Access';
    }

    if (currentUserRole !== 'admin') {
      document.querySelectorAll('.nav-admin-only').forEach(el => el.style.display = 'none');
    }
  } catch (e) {
    console.error('Failed to load current user:', e);
  }
}

// Guard for admin-only pages (Settings, System Users). Mirrors requireAuth()'s
// redirect-based pattern. Always re-checks against the DB -- never trusts a
// role cached from login time.
async function requireAdmin() {
  const user = getUser();
  if (!user) {
    window.location.href = 'index.html';
    return false;
  }
  try {
    const rows = await dbGet('users', { select: 'role,is_active', id: `eq.${user.id}` });
    const me = rows?.[0];
    if (!me || me.role !== 'admin' || !me.is_active) {
      window.location.href = 'dashboard.html';
      return false;
    }
    return true;
  } catch (e) {
    window.location.href = 'dashboard.html';
    return false;
  }
}

// Browser-tab icon for every admin page
(function () {
  if (typeof document === 'undefined' || document.querySelector('link[rel~="icon"]')) return;
  const l = document.createElement('link');
  l.rel = 'icon'; l.type = 'image/png'; l.href = 'img/favicon.png';
  document.head.appendChild(l);
})();

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('active');
}

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('active');
}

// ============================================================
// HELP: the job journey guide in a pop-up, and status hover helpers
// ============================================================

function openHelp(anchor) {
  closeHelp();
  const o = document.createElement('div');
  o.id = 'helpModal';
  o.className = 'help-overlay';
  o.innerHTML = `
    <div class="help-panel" role="dialog" aria-modal="true" aria-label="How jobs move through the system">
      <div class="help-bar">
        <span>How jobs move through the system</span>
        <span style="display:flex;gap:8px;align-items:center;">
          <a href="help/job-journey.html${anchor ? '#' + anchor : ''}" target="_blank" class="btn btn-secondary btn-sm">Open in new tab</a>
          <button type="button" class="help-close" onclick="closeHelp()" aria-label="Close help">${icon('x', 18)}</button>
        </span>
      </div>
      <iframe src="help/job-journey.html${anchor ? '#' + anchor : ''}" title="Job journey guide"></iframe>
    </div>`;
  o.addEventListener('mousedown', (e) => { if (e.target === o) closeHelp(); });
  document.body.appendChild(o);
  o.querySelector('.help-close').focus();
}

function closeHelp() {
  document.getElementById('helpModal')?.remove();
}

// Trevor found the stage hover helpers distracting (test A4, 11 Nov 2026), so
// they can be switched off from the sidebar. Remembered per browser; on by default.
function statusTipsOn() {
  try { return localStorage.getItem('thac_status_tips') !== 'off'; } catch (e) { return true; }
}

function syncTipsButton() {
  const btn = document.getElementById('sidebarTips');
  if (!btn) return;
  const on = statusTipsOn();
  btn.innerHTML = `${icon('infoCircle', 17)}<span class="sc-txt">Hover tips: ${on ? 'On' : 'Off'}</span>`;
  btn.title = on ? 'Turn off the stage hover tips' : 'Turn on the stage hover tips';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-pressed', String(on));
}

function toggleStatusTips() {
  const on = !statusTipsOn();
  try { localStorage.setItem('thac_status_tips', on ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
  document.getElementById('statusTip')?.style.setProperty('display', 'none');
  syncTipsButton();
  showToast(on ? 'Stage hover tips are on' : 'Stage hover tips are off. Turn them back on from the sidebar.');
}

(function () {
  if (typeof document === 'undefined') return;
  let tip = null, current = null;
  function show(el) {
    const h = STATUS_HELP[el.dataset.status];
    if (!h || !statusTipsOn()) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'status-tip'; tip.setAttribute('role', 'tooltip'); tip.id = 'statusTip'; document.body.appendChild(tip); }
    current = el;
    tip.innerHTML = `<div class="st-h">${h.label}</div>
      <div class="st-row"><span>Before</span>${h.before}</div>
      <div class="st-row"><span>Next</span>${h.next}</div>`;
    tip.style.display = 'block';
    el.setAttribute('aria-describedby', 'statusTip');
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, hgt = tip.offsetHeight;
    let left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    let top = r.bottom + 8;
    if (top + hgt > window.innerHeight - 8) top = r.top - hgt - 8;
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  }
  function hide(el) {
    if (el && el !== current) return;
    if (tip) tip.style.display = 'none';
    current?.removeAttribute('aria-describedby');
    current = null;
  }
  document.addEventListener('mouseover', (e) => { const el = e.target.closest?.('[data-status]'); if (el && el !== current) show(el); });
  document.addEventListener('mouseout', (e) => { const el = e.target.closest?.('[data-status]'); if (el && !el.contains(e.relatedTarget)) hide(el); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-status]'); if (el) show(el); });
  document.addEventListener('focusout', (e) => { const el = e.target.closest?.('[data-status]'); if (el) hide(el); });
  document.addEventListener('scroll', () => hide(), true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { hide(); closeHelp(); } });
})();

// Desktop only: shrink the sidebar to an icon rail and back. Remembered per browser.
function syncCollapseButton() {
  const btn = document.getElementById('sidebarCollapse');
  if (!btn) return;
  const collapsed = document.documentElement.classList.contains('sb-collapsed');
  btn.innerHTML = `${icon(collapsed ? 'panelExpand' : 'panelCollapse', 17)}<span class="sc-txt">Collapse</span>`;
  btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-expanded', String(!collapsed));
}

function toggleSidebarCollapse() {
  const collapsed = document.documentElement.classList.toggle('sb-collapsed');
  try { localStorage.setItem('thac_sidebar', collapsed ? 'collapsed' : 'expanded'); } catch (e) { /* storage blocked */ }
  syncCollapseButton();
  // Maps and wide tables re-measure once the width change has finished
  setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
}

// ============================================================
// CLIENTS
// ============================================================

// Looks up an existing client by email (case-insensitive) so repeat
// customers don't get duplicate rows; creates one if none exists. Used to
// link jobs to clients at approval time, since nothing else in the app
// currently creates a `clients` row.
async function findOrCreateClient({ full_name, email, phone, address }) {
  if (email) {
    const existing = await dbGet('clients', {
      'select': 'id',
      'email': `ilike.${email}`,
      'limit': 1,
    });
    if (existing?.[0]) return existing[0].id;
  }

  const user = getUser();
  const inserted = await dbInsert('clients', {
    client_type: 'individual',
    client_category: 'other',
    full_name: full_name || null,
    email: email || null,
    phone: phone || null,
    address_line_1: address || null,
    created_by_user_id: user?.id || null,
  });
  return inserted?.[0]?.id || null;
}

// ============================================================
// INTRODUCERS
// ============================================================

// Introducers (who sent the work -- Trinity Claims, Plus Rooms, Heritage
// Trees...) are `clients` rows with client_type 'agent', linked from
// jobs.introducer_client_id / enquiries.introducer_client_id.
//
// Since 27 Nov 2026 any contact can be an introducer (Trevor added Trinity
// Claims as a Company and it never showed up): this returns every firm-level
// contact that is not archived, with introducer-type ones first. People who
// belong to a firm (parent_client_id) are left out; they are picked as "who
// asked" under their firm instead.
async function loadIntroducers() {
  let rows;
  try {
    rows = await dbGet('clients', {
      'select': 'id,client_type,full_name,company_name,email,other_emails,phone,default_fee,default_bill_to,parent_client_id,is_archived,po_number,invoice_email,address_line_1,address_line_2,address_city,address_postcode',
      'is_archived': 'not.is.true',
      'parent_client_id': 'is.null',
      'limit': '5000',
    });
  } catch (e) {
    // Before the 20261127001 migration: old behaviour.
    rows = await dbGet('clients', { 'select': 'id,client_type,full_name,company_name,email', 'client_type': 'eq.agent' });
  }
  const rank = c => c.client_type === 'agent' ? 0 : 1;
  return (rows || []).sort((a, b) => rank(a) - rank(b) || introducerLabel(a).localeCompare(introducerLabel(b)));
}

// Site street + town for a jobs table row. Website jobs keep the address on
// the enquiry (select enquiries(site_street,site_city) alongside the job).
function siteAddress(j) {
  const e = j.enquiries || {};
  return [j.site_street || e.site_street, j.site_city || e.site_city].filter(Boolean).join(', ');
}

// Splits "a@x.com, b@y.com; c@z.com" into a clean list.
function splitEmails(v) {
  return String(v || '').split(/[,;\s]+/).map(e => e.trim()).filter(Boolean);
}
// null if every address looks right, otherwise the first bad one.
function badEmail(v) {
  return splitEmails(v).find(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) || null;
}
// Several addresses as mailto links.
function mailtoList(v) {
  return splitEmails(v).map(e => `<a href="mailto:${escapeHtml(e)}">${escapeHtml(e)}</a>`).join('<br>');
}

function escapeHtml(val) {
  if (val == null) return '';
  return String(val).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// True when two names are the same apart from case and spacing. Many imported
// firms have the firm's name in both the company and the contact name, which
// printed as "Plus Rooms (Plus Rooms)" (Trevor, 8 Dec 2026).
function sameName(a, b) {
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return !!norm(a) && norm(a) === norm(b);
}

function introducerLabel(c) {
  if (!c) return '';
  if (c.company_name && c.full_name && !sameName(c.company_name, c.full_name)) return `${c.company_name} (${c.full_name})`;
  return c.company_name || c.full_name || c.email || 'Unnamed introducer';
}

// "Person (Company)" for a customer, or just one of them when they match.
function personCompanyLabel(person, company) {
  if (person && company && !sameName(person, company)) return `${person} (${company})`;
  return person || company || '';
}

// Who has the job, for the jobs tables: the surveyor who accepted it, or the
// one it is allocated to who hasn't accepted yet (amber). Office work
// (amendments) has no surveyor. nameById maps surveyor id to name.
function surveyorName(j, nameById) {
  const id = j.surveyor_id || (j.allocated_surveyor_id && !j.allocation_rejected_at ? j.allocated_surveyor_id : null);
  return id ? (nameById[id] || 'Unknown surveyor') : '';
}
function surveyorCell(j, nameById) {
  if (j.surveyor_id) return `<span class="badge badge-accepted">${escapeHtml(surveyorName(j, nameById))}</span>`;
  if (j.allocated_surveyor_id && !j.allocation_rejected_at) {
    return `<span class="badge badge-elevated" title="Allocated, waiting for them to accept in the app">${icon('clock', 12)}${escapeHtml(surveyorName(j, nameById))}</span>`;
  }
  if (isAmendmentJob(j)) return '<span class="muted">Office</span>';
  return '<span class="badge badge-low">Unclaimed</span>';
}

// ---- Surveyor pay at a glance (Trevor, 18 Dec 2026) ----
// "Might be useful for surveyors pay to show on dashboard / jobs so quick to
// check" (after a £350/h typo showed a surveyor £700 jobs). Same maths as the
// claim_job function and the app (surveyor-new/src/lib/pay.ts): a figure
// stored on the job wins; otherwise (1 + on-site hours x tree band) x the
// surveyor's hourly rate, plus their share of the urgency fee. An unclaimed
// job shows the range across active surveyors' rates, so a wrong rate stands
// out before anyone claims at it.
const PAY_BAND_INDEX = { '1-20': 1, '21-40': 2, '41-60': 3, '61-80': 4, '81-100': 5 };

async function loadPayContext() {
  const [types, people, ps, tiers] = await Promise.all([
    dbGet('survey_types', { select: 'survey_type,hours_per_band,hours_on_site' }).catch(() => []),
    dbGet('surveyors', { select: 'id,full_name,hourly_rate,is_active' }).catch(() => []),
    dbGet('pricing_settings', { select: 'surveyor_urgency_share_pct', limit: 1 }).catch(() => []),
    dbGet('deadline_surcharges', { select: 'tier,surcharge' }).catch(() => []),
  ]);
  const share = ps?.[0]?.surveyor_urgency_share_pct;
  return {
    types: Object.fromEntries((types || []).map(t => [t.survey_type, {
      perBand: t.hours_per_band == null ? null : Number(t.hours_per_band),
      onSite: t.hours_on_site == null ? null : Number(t.hours_on_site),
    }])),
    rateById: Object.fromEntries((people || []).map(s => [s.id, s.hourly_rate == null ? null : Number(s.hourly_rate)])),
    activeRates: (people || []).filter(s => s.is_active && Number(s.hourly_rate) > 0).map(s => Number(s.hourly_rate)),
    sharePct: share == null ? 25 : Number(share),
    surchargeByTier: Object.fromEntries((tiers || []).map(t => [t.tier, Number(t.surcharge) || 0])),
  };
}

// Pay for one job at one hourly rate, or null if this job isn't priced by hours.
function payAtRate(j, rate, ctx) {
  const t = ctx.types[j.survey_type];
  if (!t || !(rate > 0)) return null;
  const idx = PAY_BAND_INDEX[j.tree_count_band || j.enquiries?.tree_count_band];
  const hours = (t.perBand != null && idx) ? t.perBand * idx : (t.onSite ?? 1);
  const fee = j.urgency_surcharge != null
    ? Number(j.urgency_surcharge)
    : (j.deadline_tier ? ctx.surchargeByTier[j.deadline_tier] || 0 : 0);
  return Math.round(((1 + hours) * rate + fee * ctx.sharePct / 100) * 100) / 100;
}

// { value: number|null (for sorting), html } for a Surveyor pay cell.
function surveyorPayInfo(j, ctx) {
  const gbp = n => '£' + Math.round(n).toLocaleString();
  const value = Number(j.agreed_amount) || 0;
  const tooHigh = n => value > 0 && n >= value;
  const warn = (n, text) => tooHigh(n)
    ? `<span style="color:#b91c1c;font-weight:700;" title="Pay is as much as the job's value: check the surveyor's hourly rate or the pay on the job">${text}</span>`
    : text;
  const est = '<span class="muted" style="font-size:11px;"> est.</span>';

  if (j.surveyor_pay_amount) {
    const n = Number(j.surveyor_pay_amount);
    return { value: n, html: warn(n, gbp(n)) };
  }
  if (!ctx || isAmendmentJob(j)) return { value: null, html: '<span class="muted">—</span>' };

  const who = j.surveyor_id || (j.allocated_surveyor_id && !j.allocation_rejected_at ? j.allocated_surveyor_id : null);
  if (who) {
    const rate = ctx.rateById[who];
    if (!(rate > 0)) return { value: null, html: '<span style="color:#c2620c;font-weight:600;" title="This surveyor has no hourly rate: set it on their Surveyors page">No rate</span>' };
    const n = payAtRate(j, rate, ctx);
    if (n == null) return { value: null, html: '<span class="muted">—</span>' };
    return { value: n, html: `<span title="Worked out at their £${rate}/h; saved on the job when they claim it">${warn(n, gbp(n))}${est}</span>` };
  }

  const all = ctx.activeRates.map(r => payAtRate(j, r, ctx)).filter(n => n != null);
  if (!all.length) return { value: null, html: '<span class="muted">—</span>' };
  const lo = Math.min(...all), hi = Math.max(...all);
  const text = lo === hi ? gbp(lo) : `${gbp(lo)}–${gbp(hi)}`;
  return { value: hi, html: `<span title="Unclaimed: what the active surveyors would be paid at their own hourly rates">${warn(hi, text)}${est}</span>` };
}

// ---- Amendments ----
// Office work on a report already written: no survey, no surveyor, never on
// the map. Trevor (8 Dec 2026): "just a record of work done (timed in minutes
// @ £1.67 per minute)". Client requests from report-request.html are
// job_type 'amendment' too (including "complete a report").
const AMENDMENT_RATE_PER_MIN = 1.67;
const AMENDMENT_MIN_FEE = 25;   // report-request.html: "minimum charge of £25 + VAT"

function isAmendmentJob(j) {
  return !!j && (j.job_type === 'amendment' || j.survey_type === 'amendment');
}

// Fee for the minutes worked, excl VAT, to the penny.
function amendmentFee(minutes, rate = AMENDMENT_RATE_PER_MIN) {
  const m = Number(minutes);
  if (!(m > 0)) return null;
  return Math.max(AMENDMENT_MIN_FEE, Math.round(m * rate * 100) / 100);
}

// Price of a quote link at the standard turnaround (what the customer pays
// if they don't pick a faster one), or null if it can't be worked out.
function quoteLinkPrice(l) {
  const pr = l.prices || {}, std = Number(pr.surcharges?.['15days'] ?? 0);
  let base = null;
  if (pr.fixed != null) base = Number(pr.fixed);
  else if (l.survey_type === 'decay_detection') base = pr.decay?.[l.decay_option || 'testing']?.[(l.decay_tree_count || 1) - 1] ?? null;
  else base = pr.bands?.[l.tree_count_band] ?? null;
  return base == null ? null : Number(base) + std;
}

// Reuses an existing client with the same email (whatever its type) so an
// introducer never gets a duplicate row; otherwise creates an 'agent'.
async function createIntroducer({ full_name, company_name, email }) {
  if (email) {
    const existing = await dbGet('clients', { 'select': 'id', 'email': `ilike.${email}`, 'limit': 1 });
    if (existing?.[0]) return existing[0].id;
  }
  const user = getUser();
  const inserted = await dbInsert('clients', {
    client_type: 'agent',
    client_category: 'other',
    full_name: full_name || null,
    company_name: company_name || null,
    email: email || null,
    created_by_user_id: user?.id || null,
  });
  return inserted?.[0]?.id || null;
}

// ============================================================
// SORTABLE TABLE COLUMNS
// A page keeps `let sort = { key, dir }` (or an array of those, one per sort
// level), renders headers with sortTh() and rows through sortRows(), and sets
// `sort = nextSort(sort, key, 'asc', isAddLevel(event))` in its onclick handler.
// Click sorts by one column; Shift-click adds further levels, like Excel's
// "Sort by... then by...". Blank values always sort last, whatever the direction.
// ============================================================

const URGENCY_ORDER  = { red: 0, orange: 1, yellow: 2, grey: 3, green: 4 };
const DISPATCH_ORDER = { pending_approval: 0, waiting_for_plans: 1, red: 2, orange: 3, yellow: 4, data_received: 5, awaiting_client: 6, green: 7, archived: 8 };

function sortLevels(sort) {
  if (Array.isArray(sort)) return sort.filter(l => l && l.key);
  return sort && sort.key ? [sort] : [];
}

function sortRows(rows, sort, getters) {
  const levels = sortLevels(sort).filter(l => getters[l.key]);
  if (!levels.length) return rows;
  return rows.map((r, i) => [r, i]).sort(([a, ai], [b, bi]) => {
    for (const { key, dir } of levels) {
      const get = getters[key];
      const x = get(a), y = get(b);
      const xBlank = x == null || x === '', yBlank = y == null || y === '';
      if (xBlank || yBlank) {
        if (xBlank && yBlank) continue;
        return xBlank ? 1 : -1;
      }
      const c = (typeof x === 'number' && typeof y === 'number')
        ? x - y
        : String(x).localeCompare(String(y), 'en', { numeric: true, sensitivity: 'base' });
      if (c) return c * (dir === 'desc' ? -1 : 1);
    }
    return ai - bi;
  }).map(([r]) => r);
}

function sortTh(label, key, sort, handler = 'setSort') {
  const levels = sortLevels(sort);
  const idx = levels.findIndex(l => l.key === key);
  const cls = idx >= 0 ? ` sorted-${levels[idx].dir}` : '';
  const badge = idx >= 0 && levels.length > 1 ? `<sup class="sort-level">${idx + 1}</sup>` : '';
  // The last word and the arrow share a nowrap span, so a wrapped header never leaves the arrow alone on a line
  const words = String(label).split(' ');
  const last = words.pop();
  const head = words.length ? words.join(' ') + ' ' : '';
  return `<th class="sortable${cls}" onclick="${handler}('${key}', event)" title="Click to sort by ${label}. Shift-click to add it as another sort level."><span class="th-text">${head}<span class="th-last">${last}${badge}</span></span></th>`;
}

function isAddLevel(ev) {
  return !!(ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey));
}

function nextSort(sort, key, firstDir = 'asc', addLevel = false) {
  const levels = sortLevels(sort).map(l => ({ ...l }));
  const idx = levels.findIndex(l => l.key === key);
  const flip = d => (d === 'asc' ? 'desc' : 'asc');
  if (addLevel) {
    if (idx >= 0) levels[idx].dir = flip(levels[idx].dir);
    else levels.push({ key, dir: firstDir });
    return levels;
  }
  return [{ key, dir: idx === 0 ? flip(levels[0].dir) : firstDir }];
}

// Small hint shown above sortable tables.
function sortHint(sort) {
  const n = sortLevels(sort).length;
  return `<div class="sort-hint">${n > 1 ? `Sorted by ${n} columns. ` : ''}Tip: hold Shift and click more column headers to sort by several columns at once.</div>`;
}


// ============================================================
// QUOTE PRICING (same maths as the public form, enquiry-form/index.html)
// ============================================================
// Survey: (report hours + on-site hours x tree band) x THAC hourly rate,
// plus travel for the postcode area (travel_cost_areas mode), plus the
// urgency fee for the deadline. Decay detection (Trevor, 30 Nov 2026):
// travel + first tree + each extra tree; "readings" adds a fee per tree;
// "report" adds the report fee for the first tree + each extra tree
// (the report includes the readings). Travel is never shown to customers.

const DECAY_OPTIONS = [
  ['testing',  'Testing and verbal advice'],
  ['readings', 'Testing, plus copies of the readings'],
  ['report',   'Testing and a full report (includes the readings)'],
];
const TREE_BANDS = ['1-20', '21-40', '41-60', '61-80', '81-100'];

let _quotePricing = null;
async function loadQuotePricing(force) {
  if (_quotePricing && !force) return _quotePricing;
  const [ps, types, tiers, areas] = await Promise.all([
    dbGet('pricing_settings', { select: '*', limit: 1 }),
    dbGet('survey_types', { select: 'survey_type,hours_per_band,report_hours' }),
    dbGet('deadline_surcharges', { select: 'tier,label,surcharge,is_available', order: 'surcharge.desc' }),
    dbGet('travel_cost_areas', { select: 'area_code,travel_cost' }).catch(() => []),
  ]);
  const s = ps?.[0] || {};
  _quotePricing = {
    rate: Number(s.thac_hourly_rate) || 100,
    coverageMode: s.coverage_mode || 'surveyor_coverage',
    validMonths: Number(s.quote_valid_months) || 12,
    notBeforeRevealDays: Number(s.not_before_reveal_days ?? 14),
    decay: {
      first: Number(s.decay_first_tree ?? 100), extra: Number(s.decay_extra_tree ?? 50),
      readings: Number(s.decay_readings_per_tree ?? 50),
      reportFirst: Number(s.decay_report_first ?? 200), reportExtra: Number(s.decay_report_extra ?? 50),
    },
    types: Object.fromEntries((types || []).map(t => [t.survey_type, { perBand: Number(t.hours_per_band) || 0, report: Number(t.report_hours) || 0 }])),
    tiers: (tiers || []).filter(t => t.tier !== '1day').map(t => ({ tier: t.tier, label: t.label || getDeadlineLabel(t.tier), surcharge: Number(t.surcharge) || 0, available: t.is_available !== false })),
    travel: Object.fromEntries((areas || []).map(a => [a.area_code, Number(a.travel_cost) || 0])),
  };
  return _quotePricing;
}

// Travel for a postcode: { cost, covered }. Outside travel_cost_areas mode there is no travel charge.
function travelForPostcode(p, postcode) {
  if (p.coverageMode !== 'travel_cost_areas') return { cost: 0, covered: true };
  const out = (postcode || '').replace(/\s+/g, '').toUpperCase().slice(0, -3);
  const area = (out.match(/^[A-Z]{1,2}/) || [])[0];
  if (!area || !(area in p.travel)) return { cost: 0, covered: false };
  return { cost: p.travel[area], covered: true };
}

// Survey price before travel and urgency, or null (no hours set / 100+ trees).
function surveyBasePrice(p, surveyType, band) {
  const t = p.types[surveyType];
  const idx = TREE_BANDS.indexOf(band) + 1;
  if (!t || !idx) return null;
  return Math.round((t.report + t.perBand * idx) * p.rate);
}

// Decay detection price before travel and urgency.
function decayBasePrice(p, trees, option) {
  const n = Math.max(1, Math.floor(Number(trees) || 0));
  const d = p.decay;
  let price = d.first + d.extra * (n - 1);
  if (option === 'readings') price += d.readings * n;
  if (option === 'report') price += d.reportFirst + d.reportExtra * (n - 1);
  return Math.round(price * 100) / 100;
}

// Urgency fee as a dropdown of the Settings amounts (Trevor, 2 Dec 2026),
// with "Other amount" for anything else. Read it with urgencyFeeValue(id).
function urgencyFeeSelect(id, tiers, current) {
  const cur = current == null || current === '' ? null : Number(current);
  const known = tiers.some(t => t.surcharge === cur);
  const seen = new Set();
  const opts = [{ v: 0, l: '£0 (no urgency fee)' }, ...tiers.filter(t => t.surcharge > 0).map(t => ({ v: t.surcharge, l: `£${t.surcharge} (${t.label})` }))]
    .filter(o => !seen.has(o.v) && seen.add(o.v));
  const isOther = cur != null && !known && cur !== 0;
  return `<select class="form-control" id="${id}" onchange="document.getElementById('${id}_other').hidden = this.value !== 'other'">
      ${opts.map(o => `<option value="${o.v}" ${!isOther && cur === o.v ? 'selected' : ''}>${escapeHtml(o.l)}</option>`).join('')}
      <option value="other" ${isOther ? 'selected' : ''}>Other amount…</option>
    </select>
    <input class="form-control" id="${id}_other" type="number" min="0" step="0.01" inputmode="decimal" placeholder="£" value="${isOther ? cur : ''}" ${isOther ? '' : 'hidden'} style="margin-top:6px;">`;
}

function urgencyFeeValue(id) {
  const sel = document.getElementById(id);
  if (!sel) return 0;
  if (sel.value === 'other') return parseFloat(document.getElementById(id + '_other').value) || 0;
  return Number(sel.value) || 0;
}

// Select the option for an amount (e.g. when the deadline changes).
function setUrgencyFee(id, amount) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const hit = [...sel.options].find(o => o.value !== 'other' && Number(o.value) === Number(amount));
  if (hit) { sel.value = hit.value; document.getElementById(id + '_other').hidden = true; }
  else { sel.value = 'other'; const o = document.getElementById(id + '_other'); o.hidden = false; o.value = amount; }
}

// ============================================================
// CHASING EMAILS (Trevor, 15 Dec 2026)
// A pop-up with an editable message, sent by the send-chase function.
// opts: { title, sub, message, sendLabel, body: msg => request body, onSent(result) }
// ============================================================
function openChaseModal(opts) {
  document.getElementById('chaseModal')?.remove();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.id = 'chaseModal';
  ov.innerHTML = `
    <div class="modal" style="max-width:560px;">
      <div class="modal-title">${escapeHtml(opts.title)}</div>
      <div class="modal-sub" style="margin-bottom:14px;">${opts.sub || ''}</div>
      <div class="form-group"><label for="chaseMsg">Message</label>
        <textarea class="form-control" id="chaseMsg" rows="7">${escapeHtml(opts.message || '')}</textarea></div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="chaseCancel" style="flex:1;justify-content:center;">Cancel</button>
        <button class="btn btn-primary" id="chaseSend" style="flex:2;justify-content:center;">${icon('mail', 14)}${escapeHtml(opts.sendLabel || 'Send')}</button>
      </div>
    </div>`;
  const close = () => ov.remove();
  ov.addEventListener('mousedown', ev => { if (ev.target === ov) close(); });
  document.body.appendChild(ov);
  ov.querySelector('#chaseCancel').onclick = close;
  ov.querySelector('#chaseSend').onclick = async () => {
    const msg = ov.querySelector('#chaseMsg').value.trim();
    if (!msg) { showToast('Write a message first', 'error'); return; }
    const btn = ov.querySelector('#chaseSend');
    btn.disabled = true; btn.textContent = 'Sending...';
    try {
      const out = await sendChase(opts.body(msg));
      close();
      opts.onSent?.(out);
    } catch (e) {
      showToast('Error: ' + e.message, 'error');
      btn.disabled = false; btn.innerHTML = `${icon('mail', 14)}${escapeHtml(opts.sendLabel || 'Send')}`;
    }
  };
  ov.querySelector('#chaseMsg').focus();
}

async function sendChase(body) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-chase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${getAuthToken()}` },
    body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Could not send');
  return out;
}

// "Chased 15 Dec" note under a cell.
function chasedNote(at) {
  return at ? `<div class="chased-note" title="Chasing email sent ${escapeHtml(formatDate(at))}">${icon('mail', 11)}Chased ${escapeHtml(formatDate(at))}</div>` : '';
}

// ============================================================
// TREVOR'S OWN SERVICES (15 Dec 2026)
// Extra entries for the job type pick lists, from Settings > Services. A job's
// survey_type is the service's label, so it shows as written everywhere.
// site_visit false = office work, never on the map (like an amendment).
// Never throws: without the table the lists just show the built-in types.
// ============================================================
async function loadCustomServices({ all = false } = {}) {
  try {
    const q = { select: 'id,label,site_visit,active', order: 'label.asc' };
    if (!all) q.active = 'eq.true';
    return (await dbGet('custom_services', q)) || [];
  } catch (e) {
    console.warn('Services not loaded:', e);
    return [];
  }
}
