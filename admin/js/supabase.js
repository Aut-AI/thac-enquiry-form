/* ============================================================
   THAC Admin CRM — Supabase Connection & Auth
   ============================================================ */

const SUPABASE_URL = 'https://lemppaqgpntadeylzzwn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yZaRUopPFonGWdUPr_k6dQ_QtvLW5nn';

// ============================================================
// SUPABASE API HELPERS
// ============================================================

async function supabaseRequest(endpoint, options = {}) {
  await ensureFreshSession();
  const send = () => {
    const token = getAuthToken();
    return fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...options.headers
      }
    });
  };

  let response = await send();
  // Login expired mid-task (e.g. a form left open over an hour): renew it
  // and try once more, so what was typed isn't lost (Trevor, 30 Nov 2026).
  if (response.status === 401 && await refreshSession()) response = await send();

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Supabase error ${response.status}: ${error}`);
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// GET — fetch rows
async function dbGet(table, params = {}) {
  const query = new URLSearchParams(params).toString();
  return supabaseRequest(`${table}${query ? '?' + query : ''}`, {
    headers: { 'Prefer': 'return=representation' }
  });
}

// POST — insert row
async function dbInsert(table, data) {
  return supabaseRequest(table, {
    method: 'POST',
    body: JSON.stringify(data),
    headers: { 'Prefer': 'return=representation' }
  });
}

// PATCH — update row
async function dbUpdate(table, filter, data) {
  return supabaseRequest(`${table}?${filter}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
    headers: { 'Prefer': 'return=representation' }
  });
}

// DELETE — delete row
async function dbDelete(table, filter) {
  return supabaseRequest(`${table}?${filter}`, { method: 'DELETE' });
}

// ============================================================
// STORAGE
// ============================================================

// Signed URL for a private bucket object. The admin CRM doesn't load the
// supabase-js SDK at all, so supabase.storage.*() isn't available here --
// this hits the Storage REST API directly with the signed-in admin's token,
// which the bucket policies check the same way.
async function storageSignedUrl(bucket, path, expiresIn = 3600) {
  await ensureFreshSession();
  const token = getAuthToken();
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/sign/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ expiresIn }),
    }
  );

  if (!response.ok) {
    throw new Error(`Could not create signed URL (${response.status})`);
  }

  // The API returns a root-relative path like "/object/sign/<bucket>/<path>?token=..."
  const { signedURL } = await response.json();
  return `${SUPABASE_URL}/storage/v1${signedURL.replace(/^\/storage\/v1/, '')}`;
}

// ============================================================
// AUTH
// ============================================================

function getAuthToken() {
  const session = JSON.parse(localStorage.getItem('thac_session') || 'null');
  return session?.access_token || null;
}

function getUser() {
  const session = JSON.parse(localStorage.getItem('thac_session') || 'null');
  return session?.user || null;
}

function isLoggedIn() {
  const session = JSON.parse(localStorage.getItem('thac_session') || 'null');
  if (!session) return false;
  // An expired access token is fine while there's a refresh token: it is
  // renewed before the next request (ensureFreshSession).
  return Date.now() < session.expires_at * 1000 || !!session.refresh_token;
}

// ---- Keeping the login alive ----
// Supabase access tokens last an hour. The CRM used to keep the first one
// until it expired, so anything saved after an hour on a page failed with
// "JWT expired" (PGRST303). Now the token is renewed with the refresh token
// shortly before it runs out, when the tab regains focus, and on any 401.
// The session is shared by every open CRM tab through localStorage, and
// Supabase refresh tokens are single-use, so always re-read it first: if
// another tab has already renewed it, use that rather than renewing again.
let _thacRefreshing = null;
function refreshSession() {
  if (_thacRefreshing) return _thacRefreshing;
  _thacRefreshing = (async () => {
    const before = JSON.parse(localStorage.getItem('thac_session') || 'null');
    if (!before?.refresh_token) return false;
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY },
        body: JSON.stringify({ refresh_token: before.refresh_token })
      });
      if (!res.ok) {
        // Another tab may have renewed it in the meantime.
        const now = JSON.parse(localStorage.getItem('thac_session') || 'null');
        return !!now && now.access_token !== before.access_token && Date.now() < now.expires_at * 1000;
      }
      const data = await res.json();
      if (!data.user) data.user = before.user;
      localStorage.setItem('thac_session', JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    } finally {
      _thacRefreshing = null;
    }
  })();
  return _thacRefreshing;
}

async function ensureFreshSession() {
  const session = JSON.parse(localStorage.getItem('thac_session') || 'null');
  if (!session?.expires_at) return;
  if (session.expires_at * 1000 - Date.now() < 5 * 60 * 1000) await refreshSession();
}

setInterval(() => { ensureFreshSession(); }, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) ensureFreshSession(); });

async function login(email, password) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY
    },
    body: JSON.stringify({ email, password })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error_description || data.message || 'Login failed');
  }

  localStorage.setItem('thac_session', JSON.stringify(data));
  return data;
}

async function logout() {
  const token = getAuthToken();
  if (token) {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${token}`
        }
      });
    } catch (e) { /* ignore */ }
  }
  localStorage.removeItem('thac_session');
  window.location.href = 'index.html';
}

// Guard — redirect to login if not authenticated
function requireAuth() {
  if (!isLoggedIn()) {
    window.location.href = 'index.html';
    return;
  }
  // Expired since the last visit: renew now, or back to the login page.
  const session = JSON.parse(localStorage.getItem('thac_session') || 'null');
  if (Date.now() >= session.expires_at * 1000) {
    refreshSession().then(ok => { if (!ok) { localStorage.removeItem('thac_session'); window.location.href = 'index.html'; } });
  }
}
