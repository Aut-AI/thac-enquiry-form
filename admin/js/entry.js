// ============================================================
// QUICK DATA ENTRY
// openNewCustomerModal() and openNewJobModal() let Trevor add customers and
// jobs directly, without going through the public enquiry form.
// Needs js/supabase.js and js/thac.js loaded first.
//
//   openNewCustomerModal({ onCreated(id) })   // defaults to opening the customer
//   openNewJobModal({ clientId })             // clientId pre-selects a customer
//
// A job can be added to an existing customer, or add a new customer at the
// same time. Customers are matched by email so nobody is added twice.
// ============================================================

(function () {
  const CSS = `
  .ent-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.5); z-index: 1000; display: flex;
    align-items: flex-start; justify-content: center; padding: 24px 16px; overflow-y: auto; }
  .ent-modal { background: #fff; border-radius: 16px; padding: 28px; width: 100%; max-width: 640px;
    box-shadow: 0 20px 60px rgba(0,0,0,.3); }
  .ent-title { font-size: 18px; font-weight: 700; color: var(--green-dark); margin-bottom: 4px; }
  .ent-sub { font-size: 13px; color: var(--text-muted); margin-bottom: 20px; }
  .ent-section { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase;
    color: var(--text-muted); margin: 22px 0 10px; padding-top: 16px; border-top: 1px solid var(--border); }
  .ent-section:first-of-type { border-top: 0; margin-top: 0; padding-top: 0; }
  .ent-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }
  .ent-grid .full { grid-column: 1 / -1; }
  .ent-modal [hidden] { display: none !important; }
  .ent-modal .form-group { margin-bottom: 14px; }
  .ent-footer { display: flex; gap: 10px; margin-top: 22px; }
  .ent-footer .btn { flex: 1; justify-content: center; }
  .ent-seg { display: inline-flex; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; margin-bottom: 14px; }
  .ent-seg button { border: 0; background: #fff; padding: 8px 16px; font-weight: 500; font-size: 13px; font-family: inherit; cursor: pointer; color: var(--text-muted); }
  .ent-seg button.on { background: var(--green-dark); color: #fff; }
  .ent-results { border: 1px solid var(--border); border-radius: 10px; margin-top: 6px; max-height: 220px; overflow-y: auto; }
  .ent-results div { padding: 9px 12px; cursor: pointer; font-size: 13.5px; border-bottom: 1px solid var(--border); }
  .ent-results div:last-child { border-bottom: 0; }
  .ent-results div:hover { background: #f3f6f4; }
  .ent-results small { color: var(--text-muted); display: block; }
  .ent-chosen { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px;
    border-radius: 10px; background: #eef6f1; font-size: 14px; }
  .ent-chosen button { border: 0; background: none; color: var(--green-dark); cursor: pointer; font-weight: 600; }
  .ent-warn { background: #fff7e6; border: 1px solid #f3d9a4; border-radius: 10px; padding: 10px 12px; font-size: 13px; margin-bottom: 14px; }
  .ent-hint { font-size: 12px; color: var(--text-muted); margin-top: 4px; }
  @media (max-width: 560px) { .ent-grid { grid-template-columns: 1fr; } .ent-modal { padding: 20px; } }`;

  function injectCss() {
    if (document.getElementById('entCss')) return;
    const s = document.createElement('style');
    s.id = 'entCss';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  const $ = (id) => document.getElementById(id);
  const val = (id) => ($(id)?.value || '').trim();
  const clientName = (c) => personCompanyLabel(c.full_name, c.company_name) || c.email || 'Unnamed';

  function closeModal() { document.getElementById('entModal')?.remove(); }

  function openShell(title, sub, bodyHtml) {
    injectCss();
    closeModal();
    const o = document.createElement('div');
    o.id = 'entModal';
    o.className = 'ent-overlay';
    o.innerHTML = `<div class="ent-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="ent-title">${escapeHtml(title)}</div>
      <div class="ent-sub">${sub}</div>
      ${bodyHtml}
    </div>`;
    document.body.appendChild(o);
    // Close on a click on the dark backdrop, but only one that starts and ends
    // there. The backdrop scrolls, so its scrollbar belongs to it: pressing the
    // scrollbar used to count as a backdrop press and closed the form mid-entry
    // (Trevor's D2-D4 test notes, 11 Nov 2026). And once anything is typed, ask
    // before throwing it away.
    let dirty = false, pressedBackdrop = false;
    o.addEventListener('input', () => { dirty = true; });
    o.addEventListener('mousedown', (e) => {
      pressedBackdrop = e.target === o && e.offsetX < o.clientWidth && e.offsetY < o.clientHeight;
    });
    o.addEventListener('click', (e) => {
      const close = pressedBackdrop && e.target === o;
      pressedBackdrop = false;
      if (close && (!dirty || confirm('Close this form? What you have typed will be lost.'))) closeModal();
    });
    return o;
  }

  // ----------------------------------------------------------
  // Customers / contacts
  // ----------------------------------------------------------
  // One list of contacts (the clients table). What a contact IS on a job is
  // set per job (Trevor's scenarios, 27 Nov 2026):
  //   introducer  = the firm that sent the work (Heritage Trees, Trinity...)
  //   who asked   = a person at that firm (clients.parent_client_id = firm)
  //   end client  = the person whose site it is (details kept on the job)
  //   bill to     = the introducer or the end client
  // Type is just a label now; any contact can be picked in any role.

  // Finds a contact by any of its email addresses (case-insensitive).
  async function clientByEmail(email) {
    const first = splitEmails(email)[0];
    if (!first) return null;
    const safe = first.replace(/[%*,()"\\]/g, '');
    let rows;
    try {
      rows = await dbGet('clients', { select: 'id,full_name,company_name,email', or: `(email.ilike.${safe},other_emails.ilike.*${safe}*)`, limit: 1 });
    } catch (e) {
      rows = await dbGet('clients', { select: 'id,full_name,company_name,email', email: `ilike.${safe}`, limit: 1 });
    }
    return rows?.[0] || null;
  }

  // Adds a contact unless one with the same email already exists.
  // Returns { id, existing } so callers can tell which happened.
  async function createClientRecord(c) {
    const dup = await clientByEmail(c.email);
    if (dup) return { id: dup.id, existing: true, client: dup };
    const user = getUser();
    const emails = splitEmails(c.email);
    const row = {
      client_type: c.type || 'individual',
      client_category: 'other',
      full_name: c.full_name || null,
      company_name: c.company_name || null,
      email: emails[0] || null,
      phone: c.phone || null,
      address_line_1: c.address_line_1 || null,
      address_line_2: c.address_line_2 || null,
      address_city: c.address_city || null,
      address_county: c.address_county || null,
      address_postcode: c.address_postcode ? c.address_postcode.toUpperCase() : null,
      notes: c.notes || null,
      created_by_user_id: user?.id || null,
    };
    if (emails.length > 1) row.other_emails = emails.slice(1).join(', ');
    if (c.parent_client_id) row.parent_client_id = c.parent_client_id;
    if (c.default_fee != null && c.default_fee !== '') row.default_fee = Number(c.default_fee);
    if (c.default_bill_to) row.default_bill_to = c.default_bill_to;
    if (c.invoice_email) row.invoice_email = c.invoice_email;
    if (c.po_number) row.po_number = c.po_number;
    const inserted = await dbInsert('clients', row);
    const id = inserted?.[0]?.id;
    if (!id) throw new Error('The contact was not saved');
    return { id, existing: false, client: inserted[0] };
  }

  function customerFields(p) {
    return `
      <div class="ent-grid">
        <div class="form-group"><label>Type</label>
          <select class="form-control" id="${p}type">
            <option value="individual">Individual (e.g. a homeowner)</option>
            <option value="company">Company</option>
            <option value="agent">Introducer firm (sends you work)</option>
            <option value="developer">Developer</option>
          </select></div>
        <div class="form-group"></div>
        <div class="form-group"><label>Company</label>
          <input class="form-control" id="${p}company" autocomplete="off" placeholder="e.g. Trinity Claims"></div>
        <div class="form-group"><label>Contact name</label>
          <input class="form-control" id="${p}name" autocomplete="off" placeholder="e.g. Sarah Jones"></div>
        <div class="full ent-hint" style="margin:-8px 0 12px;">A person's name, a company name, or both. At least one is needed.</div>
        <div class="form-group"><label>Email(s)</label>
          <input class="form-control" id="${p}email" autocomplete="off" placeholder="Separate several with commas">
          </div>
        <div class="form-group"><label>Phone</label>
          <input class="form-control" id="${p}phone" type="tel" autocomplete="off"></div>
        <div class="form-group"><label>Invoice email <span class="muted" style="font-weight:400;">(if invoices go elsewhere)</span></label>
          <input class="form-control" id="${p}invemail" autocomplete="off" placeholder="e.g. accounts@..."></div>
        <div class="form-group"><label>PO number <span class="muted" style="font-weight:400;">(if they use one)</span></label>
          <input class="form-control" id="${p}po" autocomplete="off"></div>
        <div class="form-group"><label>Postcode</label>
          <input class="form-control" id="${p}pc" style="text-transform:uppercase" autocomplete="off"></div>
        <div class="form-group full"><label>Address line 1</label>
          <input class="form-control" id="${p}a1" autocomplete="off"></div>
        <div class="form-group"><label>City</label>
          <input class="form-control" id="${p}city" autocomplete="off"></div>
        <div class="form-group"><label>County</label>
          <input class="form-control" id="${p}county" autocomplete="off"></div>
      </div>`;
  }

  // Cursor goes to Company for firms, to Contact name for people.
  function wireTypeFocus(p) {
    const t = $(p + 'type');
    if (!t) return;
    const go = () => $(['company', 'agent', 'developer'].includes(t.value) ? p + 'company' : p + 'name')?.focus();
    t.onchange = go;
    go();
  }

  function readCustomer(p) {
    return {
      type: val(p + 'type') || 'individual',
      full_name: val(p + 'name'),
      company_name: val(p + 'company'),
      email: val(p + 'email'),
      phone: val(p + 'phone'),
      invoice_email: val(p + 'invemail'),
      po_number: val(p + 'po'),
      address_line_1: val(p + 'a1'),
      address_city: val(p + 'city'),
      address_county: val(p + 'county'),
      address_postcode: val(p + 'pc'),
    };
  }

  function checkCustomer(c) {
    if (!c.full_name && !c.company_name) return 'Enter a contact name or a company';
    const bad = badEmail(c.email) || badEmail(c.invoice_email);
    if (bad) return `"${bad}" does not look like an email address`;
    return null;
  }

  window.openNewCustomerModal = function (opts = {}) {
    openShell('New customer', 'Add a person or a firm. They can then be picked as an introducer, the person who asked, or who to bill.', `
      ${customerFields('nc_')}
      <div id="nc_msg"></div>
      <div class="ent-footer">
        <button class="btn btn-secondary" onclick="document.getElementById('entModal').remove()">Cancel</button>
        <button class="btn btn-primary" id="nc_save">Add customer</button>
      </div>`);
    if (opts.type) $('nc_type').value = opts.type;
    wireTypeFocus('nc_');
    $('nc_save').onclick = async () => {
      const c = readCustomer('nc_');
      if (opts.parentId) c.parent_client_id = opts.parentId;
      const problem = checkCustomer(c);
      if (problem) { showToast(problem, 'error'); return; }
      const btn = $('nc_save');
      btn.disabled = true;
      try {
        const r = await createClientRecord(c);
        if (r.existing) {
          $('nc_msg').innerHTML = `<div class="ent-warn">Someone with that email is already on the system:
            <b>${escapeHtml(clientName(r.client))}</b>. <a href="client-detail.html?id=${r.id}">Open them</a> instead of adding a second one.</div>`;
          btn.disabled = false;
          return;
        }
        showToast('Customer added');
        closeModal();
        if (opts.onCreated) opts.onCreated(r.id);
        else window.location.href = `client-detail.html?id=${r.id}`;
      } catch (e) {
        showToast('Error: ' + e.message, 'error');
        btn.disabled = false;
      }
    };
  };

  // ----------------------------------------------------------
  // Map pin picker (Leaflet, loaded on demand)
  // ----------------------------------------------------------
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (window._leafletLoading) return window._leafletLoading;
    window._leafletLoading = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      js.onload = resolve; js.onerror = reject;
      document.head.appendChild(js);
    });
    return window._leafletLoading;
  }

  // "51.5, -0.12", a Google Maps link (@51.5,-0.12 / q=51.5,-0.12 / !3d51.5!4d-0.12)
  function parseLatLng(text) {
    const t = String(text || '');
    let m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t)
      || /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(t)
      || /[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(t)
      || /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/.exec(t);
    if (!m) return null;
    const lat = Number(m[1]), lng = Number(m[2]);
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  }

  // Draws a map with a draggable pin in `el`. Returns { set(lat,lng,zoom), get() }.
  // onChange({lat,lng}) fires whenever the pin moves.
  async function mountPinMap(el, start, onChange) {
    await loadLeaflet();
    const has = start && start.lat != null && start.lng != null;
    const map = L.map(el, { scrollWheelZoom: false }).setView(has ? [start.lat, start.lng] : [51.2, -1.3], has ? 16 : 7);
    const streets = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    // Aerial view to place the pin on the trees themselves (Trevor, 15 Dec 2026).
    const aerial = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri' });
    L.control.layers({ Map: streets, Aerial: aerial }, null, { position: 'topright', collapsed: false }).addTo(map);
    let marker = null, cur = has ? { lat: Number(start.lat), lng: Number(start.lng) } : null;
    function place(lat, lng) {
      cur = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: true }).addTo(map);
        marker.on('dragend', () => { const p = marker.getLatLng(); place(p.lat, p.lng); });
      } else marker.setLatLng([lat, lng]);
      onChange && onChange(cur);
    }
    if (has) place(cur.lat, cur.lng);
    map.on('click', e => place(e.latlng.lat, e.latlng.lng));
    setTimeout(() => map.invalidateSize(), 150);
    return {
      set(lat, lng, zoom) { map.setView([lat, lng], zoom || 16); place(lat, lng); },
      get() { return cur; },
    };
  }

  function pinBlock(p) {
    return `
      <div class="form-group full">
        <label>Site pin <span class="ent-hint" style="display:inline;font-weight:400;">drag the pin, or click the map, to the exact spot</span></label>
        <div id="${p}map" style="height:230px;border-radius:10px;border:1px solid var(--border);"></div>
        <input class="form-control" id="${p}paste" autocomplete="off" style="margin-top:8px;"
          placeholder="Or paste a Google Maps link, or coordinates like 50.7412, -1.6301">
        <div class="ent-hint" id="${p}pinmsg"></div>
      </div>`;
  }

  async function wirePin(p, start) {
    const msg = $(p + 'pinmsg');
    const show = c => { if (msg) msg.textContent = c ? `Pin at ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}` : 'No pin yet: enter the postcode or click the map.'; };
    const pin = await mountPinMap($(p + 'map'), start, show);
    show(pin.get());
    $(p + 'paste').oninput = e => {
      const c = parseLatLng(e.target.value);
      if (c) pin.set(c.lat, c.lng, 17);
    };
    return pin;
  }

  // Map pin editor for an existing job (job page "Move pin").
  window.openPinEditor = async function ({ lat, lng, postcode, onSave }) {
    openShell('Site pin', 'Drag the pin, or click the map, to the exact spot. You can also paste a Google Maps link.', `
      ${pinBlock('pe_')}
      <div class="ent-footer">
        <button class="btn btn-secondary" onclick="document.getElementById('entModal').remove()">Cancel</button>
        <button class="btn btn-primary" id="pe_save">Save pin</button>
      </div>`);
    let start = (lat != null && lng != null) ? { lat, lng } : null;
    if (!start && postcode) start = await lookupPostcode(postcode);
    const pin = await wirePin('pe_', start);
    $('pe_save').onclick = async () => {
      const c = pin.get();
      if (!c) { showToast('Place the pin first', 'error'); return; }
      $('pe_save').disabled = true;
      try { await onSave(c); closeModal(); }
      catch (e) { showToast('Error: ' + e.message, 'error'); $('pe_save').disabled = false; }
    };
  };

  // ----------------------------------------------------------
  // Jobs
  // ----------------------------------------------------------

  const JOB_TYPES = [
    ['planning_stage1', 'Planning, Stage 1 (BS5837)'],
    ['planning_stage2', 'Planning, Stage 2 (AIA/AMS/TPP)'],
    ['subsidence', 'Building Damage / Subsidence'],
    ['health_safety', 'Tree Condition / Risk Survey'],
    ['insurer_mortgage', 'Insurer / Mortgage Lender'],
    ['nhbc', 'Foundation Depths (NHBC)'],
    ['site_visit', 'Site Visit & Advice'],
    ['decay_detection', 'Decay Detection (Resistograph)'],
    ['lscp', 'Landscaping Plans'],
    ['supervision', 'Site Supervision'],
    ['tpo', 'TPO Application'],
    ['amendment', 'Amendment'],
    ['other', 'Other'],
  ];

  const LEAD_SOURCES = ['Google', 'Instagram', 'AA website', 'Referral', 'Repeat customer', 'Other'];

  // Postcode to coordinates, from the free postcodes.io service. If it fails the
  // job is still saved; job-detail looks the coordinates up when the job is opened.
  async function lookupPostcode(pc) {
    try {
      const r = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(pc.toUpperCase().replace(/\s+/g, ' ')));
      const d = await r.json();
      if (d?.status === 200 && d.result) {
        return { lat: d.result.latitude, lng: d.result.longitude, city: d.result.admin_district || null };
      }
    } catch (e) { /* fall through */ }
    return null;
  }
  window.lookupPostcode = lookupPostcode;

  // Next TH number: one above the highest TH reference already used, so a typed
  // job never collides with the imported ones.
  function nextReference(refs) {
    let max = 0;
    refs.forEach(r => { const m = /^TH\s*(\d+)/i.exec(r || ''); if (m) max = Math.max(max, Number(m[1])); });
    return max ? `TH ${max + 1}` : '';
  }

  window.openNewJobModal = async function (opts = {}) {
    const o = openShell('New job', '', `<div class="loading" style="padding:30px"><div class="spinner"></div><br>Loading...</div>`);

    let contacts = [], refs = [], tiers = [], services = [];
    try {
      [contacts, refs, tiers, services] = await Promise.all([
        loadIntroducers(),
        dbGet('jobs', { select: 'reference', order: 'created_at.desc', limit: 2000 }),
        loadSurchargeTiers(),
        loadCustomServices(),
      ]);
    } catch (e) {
      closeModal();
      showToast('Could not load: ' + e.message, 'error');
      return;
    }
    const usedRefs = new Set((refs || []).map(j => (j.reference || '').toLowerCase()).filter(Boolean));

    // State
    let source = 'introducer';           // 'introducer' | 'direct'
    let firm = null;                     // chosen introducer contact
    let people = [];                     // people under the firm
    let endClient = null;                // existing customer picked as the end client (introducer jobs)
    let directClient = contacts.find(c => c.id === opts.clientId) || null;   // existing customer for a direct job
    if (opts.clientId && directClient) {
      if (directClient.client_type === 'agent') { firm = directClient; directClient = null; }
      else source = 'direct';
    }
    let billTo = 'introducer';
    let pin = null;

    // Trevor's own services (Settings > Services) after the built-in types.
    // No-site-visit ones are office work, like an amendment.
    const officeServices = new Set(services.filter(sv => !sv.site_visit).map(sv => sv.label));
    const isOfficeType = t => t === 'amendment' || officeServices.has(t);
    const typeOpts = JOB_TYPES.map(([k, l]) => `<option value="${k}">${escapeHtml(l)}</option>`).join('')
      + (services.length ? `<optgroup label="Your services">${services.map(sv => `<option value="${escapeHtml(sv.label)}">${escapeHtml(sv.label)}${sv.site_visit ? '' : ' (no site visit)'}</option>`).join('')}</optgroup>` : '');
    const tierOpts = tiers.map(t => `<option value="${t.tier}" ${t.tier === '15days' ? 'selected' : ''}>${escapeHtml(t.label)}${t.surcharge ? ` (+£${t.surcharge})` : ''}</option>`).join('');

    o.querySelector('.ent-modal').innerHTML = `
      <div class="ent-title">New job</div>
      <div class="ent-sub">Fill it in the order the work comes in. Only the starred boxes are needed.</div>

      <div class="ent-section">1. Who requested the survey?</div>
      <div class="ent-seg" role="group" aria-label="Who requested the survey">
        <button type="button" id="nj_srcIntro">An introducer (Heritage, Plus Rooms, Trinity, an architect...)</button>
        <button type="button" id="nj_srcDirect">The client directly</button>
      </div>
      <div id="nj_introBox"></div>
      <div id="nj_directBox" hidden>
        <div class="ent-grid">
          <div class="form-group"><label>How did they find us?</label>
            <select class="form-control" id="nj_source"><option value="">Not known</option>${LEAD_SOURCES.map(s => `<option>${s}</option>`).join('')}</select></div>
          <div class="form-group"><label>Already a customer?</label>
            <div id="nj_directPick"></div></div>
        </div>
      </div>

      <!-- The client first, then the site (Trevor, 10 Dec 2026). -->
      <div class="ent-section">2. <span class="nj_ecU">End client</span></div>
      <div class="ent-grid">
        <div class="form-group full" id="nj_endPickWrap"><label>End client: already on the system?</label>
          <div id="nj_endPick"></div>
          <div class="ent-hint">Pick them to fill in the details below. Someone new is saved as a customer when you create the job.</div></div>
        <div class="form-group"><label><span class="nj_ecU">End client</span> name</label>
          <input class="form-control" id="nj_endname" autocomplete="off" placeholder="Homeowner, policyholder..."></div>
        <div class="form-group"><label>Company</label>
          <input class="form-control" id="nj_endcompany" autocomplete="off" placeholder="If they're a company"></div>
        <div class="form-group"><label><span class="nj_ecU">End client</span> phone(s)</label>
          <input class="form-control" id="nj_endphone" autocomplete="off" placeholder="Separate several with commas"></div>
        <div class="form-group"><label><span class="nj_ecU">End client</span> email(s)</label>
          <input class="form-control" id="nj_endemail" autocomplete="off" placeholder="Separate several with commas"></div>
        <div class="form-group full"><label>Address line 1</label>
          <input class="form-control" id="nj_ea1" autocomplete="off"></div>
        <div class="form-group"><label>Address line 2</label>
          <input class="form-control" id="nj_ea2" autocomplete="off"></div>
        <div class="form-group"><label>Town / city</label>
          <input class="form-control" id="nj_ecity" autocomplete="off"></div>
        <div class="form-group"><label>Postcode</label>
          <input class="form-control" id="nj_epc" style="text-transform:uppercase" autocomplete="off"></div>
      </div>

      <div class="ent-section">3. Site</div>
      <div class="ent-grid">
        <div class="form-group full"><label style="display:flex;align-items:center;gap:8px;font-weight:500;cursor:pointer;">
          <input type="checkbox" id="nj_siteSame" style="width:auto;"><span>The site is at the <span class="nj_ec">end client</span>'s address</span></label></div>
        <div class="form-group full"><label>Site address</label>
          <input class="form-control" id="nj_street" autocomplete="off" placeholder="Building or house number and street, e.g. Southampton Lighthouse International Church, St Mary's Road"></div>
        <div class="form-group"><label>Site postcode <span class="req" id="nj_pcReq">*</span></label>
          <input class="form-control" id="nj_pc" style="text-transform:uppercase" autocomplete="off"></div>
        <div></div>
        ${pinBlock('nj_')}
      </div>

      <div class="ent-section">4. The job</div>
      <div class="ent-grid">
        <div class="form-group"><label>Survey type <span class="req">*</span></label>
          <select class="form-control" id="nj_type"><option value="">Select...</option>${typeOpts}</select></div>
        <div class="form-group" id="nj_treesBox"><label>Number of trees</label>
          <select class="form-control" id="nj_trees">
            <option value="">Not known yet</option>
            ${[['1-20', '1 – 20 trees'], ['21-40', '21 – 40 trees'], ['41-60', '41 – 60 trees'], ['61-80', '61 – 80 trees'], ['81-100', '81 – 100 trees'], ['100+', '100+ trees']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
          </select>
          <div class="ent-hint">Shows in the surveyors' app and sets their pay.</div></div>
        <div class="full ent-grid" id="nj_decayBox" hidden style="grid-template-columns:1fr 2fr;">
          <div class="form-group"><label>Trees to test</label>
            <input class="form-control" id="nj_decayTrees" type="number" min="1" step="1" value="1"></div>
          <div class="form-group"><label>What they get</label>
            <select class="form-control" id="nj_decayOpt">${DECAY_OPTIONS.map(([k, l]) => `<option value="${k}">${escapeHtml(l)}</option>`).join('')}</select></div>
        </div>
        <div class="full ent-grid" id="nj_amendBox" hidden style="grid-template-columns:1fr 2fr;">
          <div class="form-group"><label>Needed by</label>
            <input class="form-control" id="nj_needby" type="date">
            <div class="ent-hint">The deadline the client gave. Sets where it sits on the dashboard.</div></div>
          <div></div>
          <div class="form-group" id="nj_minutesBox"><label>Time spent (minutes)</label>
            <input class="form-control" id="nj_minutes" type="number" min="1" step="1" inputmode="numeric" placeholder="e.g. 30"></div>
          <div class="ent-hint" id="nj_officeHint" hidden style="align-self:center;">No site visit: office work. It never goes on the map and skips the survey stages. Type the fee below.</div>
          <div class="ent-hint" id="nj_amendHint" style="align-self:center;">An amendment is office work: it never goes on the map and skips the survey stages. Charged at £${AMENDMENT_RATE_PER_MIN} a minute, minimum £${AMENDMENT_MIN_FEE}; the fee fills itself in. Leave the time blank if the work isn't done yet.</div>
        </div>
        <div class="form-group"><label>Reference</label>
          <input class="form-control" id="nj_ref" value="${escapeHtml(nextReference([...usedRefs].map(r => r.toUpperCase())))}" autocomplete="off">
          <div class="ent-hint" id="nj_refHint">Next free TH number. Change it to use your own.</div></div>
        <div class="form-group nj-survey"><label>Deadline <span class="req">*</span></label>
          <select class="form-control" id="nj_deadline">${tierOpts}</select></div>
        <div class="form-group"><label>Instruction date</label>
          <input class="form-control" id="nj_instructed" type="date" value="${new Date().toLocaleDateString('en-CA')}"></div>
        <div class="form-group nj-survey"><label>Survey date</label>
          <input class="form-control" id="nj_date" type="date"></div>
        <div class="form-group nj-survey"><label>Requested survey date</label>
          <input class="form-control" id="nj_reqdate" type="date">
          <div class="ent-hint">The date the client asked for, if any.</div></div>
        <div class="form-group nj-survey"><label>Not before</label>
          <input class="form-control" id="nj_notbefore" type="date">
          <div class="ent-hint">Can't be done before this date. Surveyors don't see it until 2 weeks before.</div></div>
        <div class="form-group nj-survey"><label>Start as</label>
          <select class="form-control" id="nj_dispatch">
            <option value="red">On the map (Unallocated)</option>
            <option value="plans">On the map, awaiting plans</option>
          </select></div>
      </div>

      <div class="ent-section">5. Price and who to bill</div>
      <div class="ent-grid">
        <div class="form-group"><label>Fee (£, excl VAT)</label>
          <input class="form-control" id="nj_base" type="number" min="0" step="0.01" inputmode="decimal">
          <div class="ent-hint" id="nj_feehint"></div></div>
        <div class="form-group nj-survey"><label>Urgency fee (£)</label>
          ${urgencyFeeSelect('nj_urg', tiers, 0)}
          <div class="ent-hint">Your Settings amounts. Follows the deadline; pick another or "Other amount".</div></div>
        <div class="form-group full"><div class="ent-chosen" style="background:#eef6f1;"><span>Total agreed fee</span><b id="nj_total">£0</b></div></div>
        <div class="form-group nj-survey"><label>Surveyor pay (£)</label>
          <input class="form-control" id="nj_pay" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Leave blank to work it out">
          <div class="ent-hint">Blank: worked out from the surveyor's rate when they claim it. A figure here is what they're paid.</div></div>
        <div></div>
        <div class="form-group full"><label>Bill to</label>
          <div class="ent-seg" role="group" aria-label="Bill to" style="margin-bottom:0;">
            <button type="button" id="nj_billIntro">The introducer</button>
            <button type="button" id="nj_billEnd">The <span class="nj_ec">end client</span></button>
          </div></div>
        <div class="form-group"><label>PO number</label>
          <input class="form-control" id="nj_po" autocomplete="off" placeholder="If the client gave one"></div>
        <div></div>
        <div class="form-group full" id="nj_billAddrWrap"><label>Invoice address</label>
          <textarea class="form-control" id="nj_billaddr" rows="3" placeholder="Leave blank to use the client's address above (or the site, if there isn't one)"></textarea>
          <div class="ent-hint">Where the invoice goes, if not the client's address.</div></div>
        <div class="form-group full"><label>Notes</label>
          <textarea class="form-control" id="nj_notes" rows="3" placeholder="Internal notes (access, parking, who to ring...)"></textarea></div>
      </div>
      <div class="ent-footer">
        <button class="btn btn-secondary" onclick="document.getElementById('entModal').remove()">Cancel</button>
        <button class="btn btn-primary" id="nj_save">Create job</button>
      </div>`;

    // ---- price ----
    const tierBy = Object.fromEntries(tiers.map(t => [t.tier, t]));
    function setUrgencyFromDeadline() { setUrgencyFee('nj_urg', tierBy[val('nj_deadline')]?.surcharge ?? 0); total(); }
    function total() {
      const t = (Number(val('nj_base')) || 0) + urgencyFeeValue('nj_urg');
      $('nj_total').textContent = '£' + t.toLocaleString('en-GB', { maximumFractionDigits: 2 });
    }
    $('nj_deadline').onchange = setUrgencyFromDeadline;
    $('nj_base').oninput = () => { feeAuto = false; total(); };
    $('nj_urg').addEventListener('change', total);
    $('nj_urg_other').oninput = total;
    setUrgencyFromDeadline();

    // Decay detection: trees and option, and the fee from the price list
    // (Settings) plus travel, unless a fee has been typed (Trevor, 30 Nov 2026).
    let feeAuto = false;
    async function decayFee() {
      const isDecay = val('nj_type') === 'decay_detection';
      $('nj_decayBox').hidden = !isDecay;
      $('nj_treesBox').hidden = isDecay || isOfficeType(val('nj_type'));
      if (!isDecay || (val('nj_base') && !feeAuto)) return;
      try {
        const p = await loadQuotePricing();
        const tr = travelForPostcode(p, val('nj_pc'));
        $('nj_base').value = decayBasePrice(p, val('nj_decayTrees'), val('nj_decayOpt')) + tr.cost;
        feeAuto = true;
        $('nj_feehint').textContent = 'From your decay detection prices' + (tr.cost ? ` (includes £${tr.cost} travel)` : '') + '.';
        total();
      } catch (e) { /* leave the fee for typing */ }
    }
    ['nj_type', 'nj_decayTrees', 'nj_decayOpt'].forEach(id => $(id).addEventListener('change', decayFee));
    $('nj_decayTrees').addEventListener('input', decayFee);

    // Amendment: a timed record of office work, not a survey (Trevor, 8 Dec
    // 2026). Hides the survey fields and prices it from the minutes.
    const refHint = $('nj_refHint').textContent;
    let wasAmend = false;
    function amendMode() {
      const isAm = val('nj_type') === 'amendment';
      const on = isOfficeType(val('nj_type'));   // amendment or a no-site-visit service
      // Leaving amendment: drop the fee it filled in, unless it was typed.
      if (!isAm && wasAmend && feeAuto) { $('nj_base').value = ''; $('nj_feehint').textContent = ''; feeAuto = false; }
      wasAmend = isAm;
      $('nj_amendBox').hidden = !on;
      $('nj_minutesBox').hidden = !isAm;
      $('nj_amendHint').hidden = !isAm;
      $('nj_officeHint').hidden = isAm;
      $('nj_treesBox').hidden = on || val('nj_type') === 'decay_detection';
      $('nj_pcReq').hidden = on;
      o.querySelectorAll('.nj-survey').forEach(el => { el.hidden = on; });
      $('nj_refHint').textContent = isAm ? 'For an amendment, usually the original reference with B, C... after it, e.g. TH 5100 B.' : refHint;
      if (on) { setUrgencyFee('nj_urg', 0); amendFee(); } else setUrgencyFromDeadline();
      total();
    }
    function amendFee() {
      if (val('nj_type') !== 'amendment' || (val('nj_base') && !feeAuto)) return;
      const fee = amendmentFee(val('nj_minutes'));
      $('nj_base').value = fee == null ? '' : fee.toFixed(2);
      feeAuto = fee != null;
      $('nj_feehint').textContent = fee == null ? '' : `${val('nj_minutes')} min at £${AMENDMENT_RATE_PER_MIN} a minute${fee === AMENDMENT_MIN_FEE ? ' (the £' + AMENDMENT_MIN_FEE + ' minimum)' : ''}.`;
      total();
    }
    $('nj_type').addEventListener('change', amendMode);
    $('nj_minutes').addEventListener('input', amendFee);

    // ---- bill to ----
    function setBill(b) {
      billTo = b;
      $('nj_billIntro').classList.toggle('on', b === 'introducer');
      $('nj_billEnd').classList.toggle('on', b === 'end_client');
      $('nj_billAddrWrap').hidden = b !== 'end_client';
    }
    $('nj_billIntro').onclick = () => { if (source === 'direct') { showToast('A direct job has no introducer to bill', 'error'); return; } setBill('introducer'); };
    $('nj_billEnd').onclick = () => setBill('end_client');

    // ---- introducer picker ----
    function pickerHtml(id, placeholder) {
      return `<input class="form-control" id="${id}" placeholder="${placeholder}" autocomplete="off"><div class="ent-results" id="${id}_r" hidden></div>`;
    }
    function wirePicker(id, list, onPick, onAdd, addLabel) {
      const inp = $(id), res = $(id + '_r');
      inp.oninput = () => {
        const q = inp.value.trim().toLowerCase();
        if (q.length < 2) { res.hidden = true; return; }
        const hits = list.filter(c => [c.full_name, c.company_name, c.email, c.phone]
          .some(v => (v || '').toLowerCase().includes(q))).slice(0, 8);
        res.innerHTML = hits.map(c => `<div data-id="${c.id}">${escapeHtml(introducerLabel(c))}${c.client_type === 'agent' ? ' <small style="display:inline">· introducer</small>' : ''}<small>${escapeHtml([c.email, c.phone].filter(Boolean).join(' · '))}</small></div>`).join('')
          + `<div data-add="1" style="color:var(--green-dark);font-weight:600;">+ ${addLabel} "${escapeHtml(inp.value.trim())}"</div>`;
        res.hidden = false;
        res.querySelectorAll('[data-id]').forEach(d => { d.onclick = () => onPick(list.find(c => c.id === d.dataset.id)); });
        res.querySelector('[data-add]').onclick = () => onAdd(inp.value.trim());
      };
    }

    async function loadPeople() {
      people = [];
      if (!firm) return;
      try { people = await dbGet('clients', { select: 'id,full_name,email,phone', parent_client_id: `eq.${firm.id}`, is_archived: 'not.is.true', order: 'full_name.asc' }) || []; }
      catch (e) { people = []; }
    }

    async function renderIntro() {
      const box = $('nj_introBox');
      if (firm) {
        await loadPeople();
        box.innerHTML = `
          <div class="ent-chosen"><span><b>${escapeHtml(introducerLabel(firm))}</b>
            ${firm.default_fee ? `<span class="muted"> · usual fee £${Number(firm.default_fee).toLocaleString()}</span>` : ''}</span>
            <button type="button" id="nj_firmChange">Change</button></div>
          <div class="ent-grid" style="margin-top:12px;">
            <div class="form-group"><label>Who asked?</label>
              <select class="form-control" id="nj_person">
                <option value="">Not recorded</option>
                ${people.map(p => `<option value="${p.id}">${escapeHtml(p.full_name || p.email)}</option>`).join('')}
                <option value="__new">+ Add a person at ${escapeHtml(firm.company_name || firm.full_name || 'this firm')}...</option>
              </select></div>
            <div></div>
            <div class="full" id="nj_personNew" hidden>
              <div class="ent-grid">
                <div class="form-group"><label>Name</label><input class="form-control" id="nj_p_name" autocomplete="off"></div>
                <div class="form-group"><label>Email</label><input class="form-control" id="nj_p_email" autocomplete="off"></div>
                <div class="form-group"><label>Phone</label><input class="form-control" id="nj_p_phone" type="tel" autocomplete="off"></div>
              </div></div>
          </div>`;
        $('nj_firmChange').onclick = () => { firm = null; renderIntro(); };
        $('nj_person').onchange = () => { $('nj_personNew').hidden = val('nj_person') !== '__new'; };
        // The firm's usual fee and billing fill in, if set.
        if (firm.default_fee != null && !val('nj_base')) { $('nj_base').value = firm.default_fee; total(); }
        if (firm.po_number && !val('nj_po')) $('nj_po').value = firm.po_number;
        $('nj_feehint').textContent = firm.default_fee != null ? `${introducerLabel(firm)}'s usual fee.` : '';
        setBill(firm.default_bill_to === 'end_client' ? 'end_client' : 'introducer');
        return;
      }
      box.innerHTML = pickerHtml('nj_firmQ', 'Type the firm, e.g. Heritage Trees, Plus Rooms, Trinity Claims') +
        `<div id="nj_newFirm" hidden></div>`;
      wirePicker('nj_firmQ', contacts, c => { firm = c; renderIntro(); }, name => showNewFirm(name), 'Add new introducer');
      $('nj_feehint').textContent = '';
    }

    function showNewFirm(name) {
      $('nj_firmQ_r').hidden = true;
      const b = $('nj_newFirm');
      b.hidden = false;
      b.innerHTML = `
        <div class="ent-warn" style="background:#f7faf8;border-color:var(--border);margin-top:10px;">
          <div class="ent-grid">
            <div class="form-group"><label>Firm / company</label><input class="form-control" id="nj_f_company" value="${escapeHtml(name)}"></div>
            <div class="form-group"><label>Main email(s)</label><input class="form-control" id="nj_f_email" autocomplete="off"></div>
            <div class="form-group"><label>Phone</label><input class="form-control" id="nj_f_phone" type="tel" autocomplete="off"></div>
            <div class="form-group"><label>Usual fee (£, if fixed)</label><input class="form-control" id="nj_f_fee" type="number" min="0" step="0.01"></div>
            <div class="form-group full"><label>Address line 1</label><input class="form-control" id="nj_f_a1" autocomplete="off"></div>
            <div class="form-group"><label>Address line 2</label><input class="form-control" id="nj_f_a2" autocomplete="off"></div>
            <div class="form-group"><label>Town / city</label><input class="form-control" id="nj_f_city" autocomplete="off"></div>
            <div class="form-group"><label>County</label><input class="form-control" id="nj_f_county" autocomplete="off"></div>
            <div class="form-group"><label>Postcode</label><input class="form-control" id="nj_f_pc" style="text-transform:uppercase" autocomplete="off"></div>
            <div class="form-group full"><label>Usually bill</label>
              <select class="form-control" id="nj_f_bill"><option value="introducer">The firm</option><option value="end_client">Their client</option></select></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="nj_f_add">Add introducer</button>
        </div>`;
      $('nj_f_add').onclick = async () => {
        const c = { type: 'agent', company_name: val('nj_f_company'), email: val('nj_f_email'), phone: val('nj_f_phone'),
          default_fee: val('nj_f_fee'), default_bill_to: val('nj_f_bill'),
          address_line_1: val('nj_f_a1'), address_line_2: val('nj_f_a2'), address_city: val('nj_f_city'),
          address_county: val('nj_f_county'), address_postcode: val('nj_f_pc') };
        const problem = checkCustomer(c);
        if (problem) { showToast(problem, 'error'); return; }
        try {
          const r = await createClientRecord(c);
          const fresh = await dbGet('clients', { select: 'id,client_type,full_name,company_name,email,phone,default_fee,default_bill_to', id: `eq.${r.id}` });
          firm = fresh?.[0] || { id: r.id, company_name: c.company_name };
          if (!contacts.some(x => x.id === firm.id)) contacts.unshift(firm);
          if (r.existing) showToast(`${introducerLabel(firm)} was already on the system, so that one is used`);
          renderIntro();
        } catch (e) { showToast('Error: ' + e.message, 'error'); }
      };
    }

    // Fills the client boxes from a customer on the system. Only empty
    // boxes, so nothing typed is lost (overwrite: true when picking an end client).
    function fillClient(c, overwrite) {
      const set = (id, v) => { if (overwrite || !val(id)) $(id).value = v || ''; };
      // A firm whose contact name just repeats the company goes in Company only.
      const sameFirm = c.company_name && c.full_name && sameName(c.company_name, c.full_name);
      set('nj_endname', sameFirm ? '' : (c.full_name || ''));
      set('nj_endcompany', c.company_name || '');
      set('nj_endphone', c.phone || '');
      set('nj_endemail', [c.email, c.other_emails].filter(Boolean).join(', '));
      set('nj_ea1', c.address_line_1 || '');
      set('nj_ea2', c.address_line_2 || '');
      set('nj_ecity', c.address_city || '');
      set('nj_epc', c.address_postcode || '');
      copySiteIfSame();
    }

    // The client typed into section 2, as a new customer record.
    function newClientRecord() {
      const company = val('nj_endcompany');
      return {
        type: company && !val('nj_endname') ? 'company' : 'individual',
        full_name: val('nj_endname'), company_name: company,
        email: val('nj_endemail'), phone: val('nj_endphone'),
        address_line_1: val('nj_ea1'), address_line_2: val('nj_ea2'),
        address_city: val('nj_ecity'), address_postcode: val('nj_epc'),
      };
    }

    // "The site is at the client's address": copy it into the site boxes and
    // look up the pin, and keep copying while it's ticked.
    function clientAddress() {
      return { street: [val('nj_ea1'), val('nj_ea2')].filter(Boolean).join(', '), city: val('nj_ecity'), pc: val('nj_epc').toUpperCase() };
    }
    function copySiteIfSame() {
      if (!$('nj_siteSame')?.checked) return;
      const a = clientAddress();
      $('nj_street').value = [a.street, a.city].filter(Boolean).join(', ');
      if (a.pc && val('nj_pc').toUpperCase() !== a.pc) { $('nj_pc').value = a.pc; $('nj_pc').oninput?.(); }
    }

    function renderDirectPick() {
      const box = $('nj_directPick');
      if (directClient) {
        box.innerHTML = `<div class="ent-chosen"><span><b>${escapeHtml(introducerLabel(directClient))}</b></span><button type="button" id="nj_dcChange">Change</button></div>`;
        $('nj_dcChange').onclick = () => { directClient = null; renderDirectPick(); };
        fillClient(directClient, false);
        return;
      }
      box.innerHTML = pickerHtml('nj_dcQ', 'Search, or leave blank for someone new');
      wirePicker('nj_dcQ', contacts, c => { directClient = c; renderDirectPick(); },
        name => { $('nj_dcQ_r').hidden = true; $('nj_endname').value = name; $('nj_endname').focus(); }, 'New client');
    }

    // End client picker for introducer jobs (Trevor, 27 Nov: Heritage's clients
    // are often already customers). Direct jobs use the picker in section 1.
    function renderEndPick() {
      const box = $('nj_endPick');
      if (endClient) {
        box.innerHTML = `<div class="ent-chosen"><span><b>${escapeHtml(introducerLabel(endClient))}</b>
          <span class="muted">${escapeHtml([endClient.email, endClient.phone].filter(Boolean).join(' · '))}</span></span>
          <button type="button" id="nj_ecChange">Change</button></div>`;
        $('nj_ecChange').onclick = () => { endClient = null; renderEndPick(); };
        return;
      }
      box.innerHTML = pickerHtml('nj_ecQ', 'Search existing customers, or type below for someone new');
      wirePicker('nj_ecQ', contacts.filter(c => !firm || c.id !== firm.id), c => {
        endClient = c;
        fillClient(c, true);
        renderEndPick();
      }, name => { $('nj_ecQ_r').hidden = true; $('nj_endname').value = name; $('nj_endname').focus(); }, 'New client');
    }

    function setSource(s) {
      source = s;
      $('nj_srcIntro').classList.toggle('on', s === 'introducer');
      $('nj_srcDirect').classList.toggle('on', s === 'direct');
      $('nj_introBox').hidden = s !== 'introducer';
      $('nj_directBox').hidden = s !== 'direct';
      $('nj_endPickWrap').hidden = s !== 'introducer';
      // A direct job has no "end client": the person who asked is the
      // client (Trevor was confused by "end client" here, 30 Nov 2026).
      document.querySelectorAll('#entModal .nj_ec').forEach(e => { e.textContent = s === 'direct' ? 'client' : 'end client'; });
      document.querySelectorAll('#entModal .nj_ecU').forEach(e => { e.textContent = s === 'direct' ? 'Client' : 'End client'; });
      if (s === 'introducer') renderEndPick();
      if (s === 'direct') { setBill('end_client'); renderDirectPick(); $('nj_feehint').textContent = ''; }
      else renderIntro();
    }
    setBill(billTo);
    $('nj_srcIntro').onclick = () => setSource('introducer');
    $('nj_srcDirect').onclick = () => setSource('direct');
    setSource(source);

    // ---- pin ----
    pin = await wirePin('nj_', null);
    let pcTimer = null;
    $('nj_pc').oninput = () => {
      clearTimeout(pcTimer);
      pcTimer = setTimeout(async () => {
        const pc = val('nj_pc');
        if (pc.replace(/\s/g, '').length < 5) return;
        decayFee();
        const g = await lookupPostcode(pc);
        if (g && !$('nj_paste').value) pin.set(g.lat, g.lng, 16);
      }, 500);
    };

    $('nj_siteSame').onchange = () => {
      if ($('nj_siteSame').checked) copySiteIfSame();
    };
    ['nj_ea1', 'nj_ea2', 'nj_ecity', 'nj_epc'].forEach(id => $(id).addEventListener('input', copySiteIfSame));

    // ---- save ----
    $('nj_save').onclick = async () => {
      const btn = $('nj_save');
      const survey_type = val('nj_type'), pc = val('nj_pc'), deadline = val('nj_deadline');
      const reference = val('nj_ref');
      if (source === 'introducer' && !firm) { showToast('Pick the introducer, or choose "The client directly"', 'error'); return; }
      // isAmend: any office work (amendment or a no-site-visit service);
      // amendment-only things (minutes, job_type) check isAmendment.
      const isAmendment = survey_type === 'amendment';
      const isAmend = isOfficeType(survey_type);
      if (!pc && !isAmend) { showToast('Enter the site postcode', 'error'); return; }
      if (!survey_type) { showToast('Choose a survey type', 'error'); return; }
      const minutes = isAmendment ? parseInt(val('nj_minutes'), 10) : NaN;
      if (isAmendment && val('nj_minutes') && !(minutes > 0)) { showToast('Enter the time spent in whole minutes', 'error'); return; }
      if (reference && usedRefs.has(reference.toLowerCase())) { showToast(`${reference} is already used by another job`, 'error'); return; }
      const bad = badEmail(val('nj_endemail'));
      if (bad) { showToast(`"${bad}" does not look like an email address`, 'error'); return; }
      if (source === 'direct' && !directClient && !val('nj_endname') && !val('nj_endcompany') && !val('nj_endemail')) {
        showToast('Enter the client\'s name, company or email', 'error'); return;
      }
      let newPerson = null;
      if (source === 'introducer' && val('nj_person') === '__new') {
        newPerson = { type: 'individual', full_name: val('nj_p_name'), email: val('nj_p_email'), phone: val('nj_p_phone'), parent_client_id: firm.id };
        const p = checkCustomer(newPerson);
        if (p) { showToast('Person who asked: ' + p, 'error'); return; }
      }
      btn.disabled = true;
      try {
        let personId = source === 'introducer' ? (val('nj_person') || null) : null;
        if (newPerson) personId = (await createClientRecord(newPerson)).id;
        const person = personId ? (people.find(p => p.id === personId) || { full_name: newPerson?.full_name, email: newPerson?.email }) : null;

        // The customer record: the firm, or (direct) the client themselves.
        let customerId = null, reusedNote = '';
        if (source === 'introducer') customerId = firm.id;
        else if (directClient) customerId = directClient.id;
        else {
          const r = await createClientRecord(newClientRecord());
          customerId = r.id;
          if (r.existing) reusedNote = ` (matched the existing customer ${clientName(r.client)})`;
        }

        // Introducer job with a new end client: save them as a customer so
        // they can be picked next time. Matched by email, or by exact name if
        // there's no email, to avoid duplicates. Never blocks the job.
        if (source === 'introducer' && !endClient && (val('nj_endname') || val('nj_endemail'))) {
          try {
            const nm = val('nj_endname').toLowerCase();
            const sameName = !val('nj_endemail') && nm && contacts.find(c => (c.full_name || '').toLowerCase() === nm);
            if (!sameName) await createClientRecord(newClientRecord());
          } catch (e) { console.warn('End client not saved as a customer:', e); }
        }

        const geoPin = pin.get();
        const geo = pc ? await lookupPostcode(pc) : null;
        const city = geo?.city || null;
        const startAs = val('nj_dispatch') || 'red';
        const urgency_state = urgencyFromTier(deadline);
        const days = (URGENCY_TIERS[urgency_state] || {}).days || tierBy[deadline]?.days;
        const base = val('nj_base'), urg = isAmend ? 0 : urgencyFeeValue('nj_urg');
        const isDecay = survey_type === 'decay_detection';
        const endLabel = personCompanyLabel(val('nj_endname'), val('nj_endcompany')) || null;
        const billingName = billTo === 'introducer'
          ? (person?.full_name ? personCompanyLabel(person.full_name, firm.company_name || firm.full_name) : introducerLabel(firm))
          : (endLabel || directClient?.full_name || null);
        // Invoice address: what was typed for it, else the client's address.
        const ca = clientAddress();
        const clientAddrText = [ca.street, ca.city, ca.pc].filter(Boolean).join('\n');
        const billAddr = val('nj_billaddr') || clientAddrText;
        const billingEmail = billTo === 'introducer'
          ? (person?.email || firm.email || null)
          : (val('nj_endemail') || directClient?.email || null);
        const payload = {
          reference: reference || null,
          survey_type,
          job_type: isAmendment ? 'amendment' : 'new',
          site_postcode: pc ? pc.toUpperCase() : null,
          site_street: val('nj_street') || null,
          site_city: city,
          site_lat: geoPin ? geoPin.lat : (geo?.lat ?? null),
          site_lng: geoPin ? geoPin.lng : (geo?.lng ?? null),
          // An amendment never goes on the map: straight to office work.
          dispatch_state: isAmend ? 'data_received' : 'red',
          urgency_state,
          deadline_tier: deadline,
          plans_outstanding: !isAmend && startAs === 'plans',
          // The SLA clock starts as soon as the job is on the map, plans or not (Trevor, 16 Nov).
          // Amendment: the date the client needs it by (Trevor, 14 Dec 2026).
          sla_deadline: isAmend ? (val('nj_needby') || null) : (!days ? null : addWorkingDays(new Date(), days)),
          urgency_surcharge: urg,
          quoted_amount: base === '' ? null : Number(base),
          agreed_amount: base === '' ? null : Number(base) + urg,
          ...(!isAmend && val('nj_pay') !== '' ? { surveyor_pay_override: Number(val('nj_pay')), surveyor_pay_amount: Number(val('nj_pay')) } : {}),
          billing_mode: 'single',
          arranging_client_id: customerId,
          introducer_client_id: source === 'introducer' ? firm.id : null,
          introducer_contact_id: personId,
          bill_to: billTo,
          lead_source: source === 'direct' ? (val('nj_source') || null) : null,
          end_client_name: endLabel,
          end_client_phone: val('nj_endphone') || null,
          end_client_email: splitEmails(val('nj_endemail')).join(', ') || null,
          billing_contact_name: billingName,
          billing_contact_email: billingEmail,
          ...(billTo === 'end_client' && billAddr ? { billing_address: billAddr } : {}),
          survey_date: isAmend ? null : (val('nj_date') || null),
          requested_survey_date: isAmend ? null : (val('nj_reqdate') || null),
          not_before: isAmend ? null : (val('nj_notbefore') || null),
          po_number: val('nj_po') || null,
          ...(!isDecay && !isAmend && val('nj_trees') ? { tree_count_band: val('nj_trees') } : {}),
          // No database for an amendment; the time typed in means the work is done.
          ...(isAmend ? { axi_prepared: true, axi_prepared_at: new Date().toISOString(), database_plan: 'na' } : {}),
          ...(isAmendment && minutes > 0 ? { time_minutes: minutes, report_drafted: true, report_drafted_at: new Date().toISOString() } : {}),
          ...(isDecay ? { decay_tree_count: Math.max(1, parseInt(val('nj_decayTrees'), 10) || 1), decay_option: val('nj_decayOpt') } : {}),
          internal_notes: val('nj_notes') || null,
          // Made in the office, so never flagged as new from outside.
          office_seen_at: new Date().toISOString(),
        };
        const instructed = val('nj_instructed');
        if (instructed && instructed !== new Date().toLocaleDateString('en-CA')) {
          payload.created_at = new Date(instructed + 'T09:00:00').toISOString();
        }
        const inserted = await dbInsert('jobs', payload);
        const job = inserted?.[0];
        if (!job?.id) throw new Error('The job was not saved');
        if (reference && job.reference && job.reference !== reference) {
          showToast(`Job created, but the system numbered it ${job.reference}, not ${reference}`, 'error');
        } else {
          showToast(`Job ${job.reference || ''} created${reusedNote}`);
        }
        closeModal();
        setTimeout(() => { window.location.href = `job-detail.html?id=${job.id}`; }, 700);
      } catch (e) {
        showToast('Error: ' + e.message, 'error');
        btn.disabled = false;
      }
    };
  };

  // Deadline options + urgency fees from Settings (deadline_surcharges), so the
  // CRM charges what the public quote form charges. Falls back to the old
  // fixed amounts if the table can't be read.
  async function loadSurchargeTiers() {
    const DAYS = { '1day': 1, '3days': 3, '5days': 5, '7days': 7, '10days': 10, '15days': 15 };
    try {
      const rows = await dbGet('deadline_surcharges', { select: 'tier,label,surcharge,is_available', order: 'surcharge.desc' });
      const list = (rows || []).filter(r => r.is_available !== false && r.tier !== '1day')
        .map(r => ({ tier: r.tier, label: r.label || getDeadlineLabel(r.tier), surcharge: Number(r.surcharge) || 0, days: DAYS[r.tier] }));
      if (list.length) return list;
    } catch (e) { /* fall through */ }
    return [
      { tier: '3days', label: 'Within 3 working days', surcharge: 200, days: 3 },
      { tier: '5days', label: 'Within 5 working days', surcharge: 150, days: 5 },
      { tier: '10days', label: 'Within 10 working days', surcharge: 75, days: 10 },
      { tier: '15days', label: 'Within 15 working days or more', surcharge: 0, days: 15 },
    ];
  }
  window.loadSurchargeTiers = loadSurchargeTiers;
  window.createClientRecord = createClientRecord;
  window.clientByEmail = clientByEmail;
})();
