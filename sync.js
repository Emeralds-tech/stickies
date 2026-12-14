(() => {
  'use strict';

  const CONFIG = window.STICKIES_SYNC_CONFIG;
  const CORE = window.StickiesSyncCore;
  const AUTH_KEY = 'stickies.auth.v1';
  const LAST_SYNC_KEY = 'stickies.sync.last';
  const DIRTY_KEY = 'stickies.sync.dirty';
  const SYNC_DEBOUNCE = 1500;
  const POLL_MS = 60000;

  let app = null;
  let els = null;
  let session = null;
  let syncing = false;
  let queued = false;
  let authBusy = false;
  let authKind = '';
  let authError = '';
  let syncError = '';
  let dirty = false;
  let changeVersion = 0;
  let lastSyncAt = 0;
  let debounceTimer = null;
  let pollTimer = null;

  function init(options) {
    app = options;
    lastSyncAt = Number(localStorage.getItem(LAST_SYNC_KEY)) || 0;
    dirty = localStorage.getItem(DIRTY_KEY) === '1';

    if (!CONFIG || !CONFIG.url || !CONFIG.anonKey || !CORE) {
      const button = document.getElementById('sync-open');
      if (button) button.hidden = true;
      return;
    }

    els = {
      open: document.getElementById('sync-open'),
      dialog: document.getElementById('sync-dialog'),
      close: document.getElementById('sync-close'),
      signedOut: document.getElementById('sync-signed-out'),
      signedIn: document.getElementById('sync-signed-in'),
      email: document.getElementById('sync-email'),
      password: document.getElementById('sync-password'),
      signin: document.getElementById('sync-signin'),
      signup: document.getElementById('sync-signup'),
      now: document.getElementById('sync-now'),
      signout: document.getElementById('sync-signout'),
      account: document.getElementById('sync-account'),
      meta: document.getElementById('sync-meta'),
      status: document.getElementById('sync-status'),
    };

    if (!els.open || !els.dialog || !els.email || !els.password) {
      const button = document.getElementById('sync-open');
      if (button) button.hidden = true;
      return;
    }

    loadSession();
    bindUi();
    updateUi();

    if (session) {
      window.setTimeout(() => {
        if (session && navigator.onLine) syncNow();
      }, 700);
    }

    window.addEventListener('online', () => {
      if (session) syncNow();
    });

    window.addEventListener('focus', () => {
      if (session && !syncing && !isEditing()) syncNow();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && session) {
        syncNow();
      } else if (document.visibilityState === 'hidden') {
        updateUi();
      }
    });

    pollTimer = window.setInterval(() => {
      if (session && navigator.onLine && !syncing && !isEditing()
          && document.visibilityState === 'visible') {
        syncNow();
      }
    }, POLL_MS);
  }

  function bindUi() {
    els.open.addEventListener('click', openDialog);
    els.close.addEventListener('click', () => els.dialog.close());
    els.dialog.addEventListener('click', (event) => {
      if (event.target === els.dialog) els.dialog.close();
    });

    els.signin.addEventListener('click', () => submitAuth('signin'));
    els.signup.addEventListener('click', () => submitAuth('signup'));
    els.now.addEventListener('click', () => syncNow({ manual: true }));
    els.signout.addEventListener('click', signOut);

    els.email.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        els.password.focus();
      }
    });
    els.password.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        submitAuth('signin');
      }
    });
    els.email.addEventListener('input', clearAuthError);
    els.password.addEventListener('input', clearAuthError);
  }

  function clearAuthError() {
    if (authError) {
      authError = '';
      updateUi();
    }
  }

  function openDialog() {
    updateUi();
    if (!els.dialog.open) els.dialog.showModal();
    window.setTimeout(() => {
      if (session) els.now.focus();
      else els.email.focus();
    }, 60);
  }

  // --- session ---------------------------------------------------------

  function loadSession() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || !data.access_token || !data.refresh_token) {
        localStorage.removeItem(AUTH_KEY);
        return;
      }
      session = {
        access_token: String(data.access_token),
        refresh_token: String(data.refresh_token),
        expires_at: Number(data.expires_at) || 0,
        user: data.user && typeof data.user === 'object' ? data.user : null,
      };
    } catch (error) {
      session = null;
      try { localStorage.removeItem(AUTH_KEY); } catch (ignored) {}
    }
  }

  function saveSession(data) {
    const previous = session || {};
    const expiresIn = Number(data.expires_in);
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || previous.refresh_token,
      expires_at: Number(data.expires_at)
        || Math.floor(Date.now() / 1000) + (Number.isFinite(expiresIn) ? expiresIn : 3600),
      user: data.user || previous.user || null,
    };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(session)); } catch (error) {}
  }

  function clearSession() {
    session = null;
    try { localStorage.removeItem(AUTH_KEY); } catch (error) {}
  }

  async function ensureSession() {
    if (!session) {
      const error = new Error('Not signed in.');
      error.status = 401;
      throw error;
    }
    if (!session.expires_at || session.expires_at * 1000 > Date.now() + 60000) {
      return session;
    }
    return refreshSession();
  }

  async function refreshSession() {
    if (!session || !session.refresh_token) {
      clearSession();
      const error = new Error('Session expired. Sign in again.');
      error.status = 401;
      throw error;
    }

    try {
      const response = await request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh_token },
        auth: false,
      });
      const data = await readJson(response);
      saveSession(data);
      return session;
    } catch (error) {
      if (error.status === 400 || error.status === 401 || error.status === 403) {
        clearSession();
        const expired = new Error('Session expired. Sign in again.');
        expired.status = 401;
        throw expired;
      }
      throw error;
    }
  }

  async function withAuthRetry(operation) {
    await ensureSession();
    try {
      return await operation();
    } catch (error) {
      if (error.status === 401) {
        await refreshSession();
        return operation();
      }
      throw error;
    }
  }

  async function submitAuth(kind) {
    if (authBusy) return;

    const email = els.email.value.trim();
    const password = els.password.value;
    authError = '';

    if (!email || !password) {
      authError = 'Enter your email and password.';
      updateUi();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      authError = 'Enter a valid email address.';
      updateUi();
      return;
    }
    if (password.length < 8) {
      authError = 'Use a password with at least 8 characters.';
      updateUi();
      return;
    }

    authBusy = true;
    authKind = kind;
    updateUi();

    try {
      const path = kind === 'signup'
        ? '/auth/v1/signup'
        : '/auth/v1/token?grant_type=password';
      const response = await request(path, {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      const data = await readJson(response);

      if (!data || !data.access_token) {
        const alreadyExists = Boolean(
          data && data.user && Array.isArray(data.user.identities)
          && data.user.identities.length === 0
        );
        authError = alreadyExists
          ? 'That email already has an account. Try signing in.'
          : 'Check your email to confirm your account, then sign in.';
      } else {
        saveSession(data);
        els.password.value = '';
        authError = '';
        lastSyncAt = 0;
        setDirty(true);
        updateUi();
        await syncNow({ manual: true });
      }
    } catch (error) {
      const message = String(error.message || '');
      if (error.status === 400 && /invalid login credentials/i.test(message)) {
        authError = 'Email or password is incorrect.';
      } else if (/email not confirmed/i.test(message)) {
        authError = 'Confirm your email first, then sign in.';
      } else if (/already registered|already exists|user already/i.test(message)) {
        authError = 'That email already has an account. Try signing in.';
      } else if (error.status >= 500) {
        authError = 'The sync service is unavailable. Try again shortly.';
      } else if (error.status === 0 || !navigator.onLine) {
        authError = 'Could not reach the sync service. Check your connection.';
      } else {
        authError = message || 'Could not sign in.';
      }
    } finally {
      authBusy = false;
      authKind = '';
      updateUi();
    }
  }

  async function signOut() {
    if (authBusy) return;
    authBusy = true;
    authKind = 'signout';
    updateUi();
    try {
      if (session) {
        await request('/auth/v1/logout', { method: 'POST' });
      }
    } catch (error) {
      // The local session is cleared even if the server is unreachable.
    }

    clearSession();
    authBusy = false;
    authKind = '';
    authError = '';
    syncError = '';
    lastSyncAt = 0;
    try { localStorage.removeItem(LAST_SYNC_KEY); } catch (error) {}
    updateUi();
  }

  // --- sync ------------------------------------------------------------

  function setDirty(value) {
    dirty = value;
    try {
      if (value) localStorage.setItem(DIRTY_KEY, '1');
      else localStorage.removeItem(DIRTY_KEY);
    } catch (error) {}
  }

  function requestSync(delay) {
    if (!CONFIG || !session) return;
    changeVersion += 1;
    setDirty(true);
    clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(
      () => syncNow(),
      typeof delay === 'number' ? delay : SYNC_DEBOUNCE
    );
  }

  function scheduleRetry(delay) {
    clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => syncNow(), delay);
  }

  async function syncNow(options) {
    const manual = !!(options && options.manual);
    if (!CONFIG || !session) {
      updateUi();
      return;
    }
    if (syncing) {
      queued = true;
      return;
    }
    if (!navigator.onLine) {
      syncError = '';
      updateUi();
      return;
    }

    syncing = true;
    authError = '';
    if (!manual) syncError = '';
    updateUi();

    const shouldPush = dirty;

    try {
      const remote = await withAuthRetry(fetchRemote);
      const local = app.getState();
      const mergeVersion = changeVersion;
      const merged = CORE.mergeState(local, remote);
      const changed = stateDiffers(local, merged);

      // If the user edited while this sync was in flight, the merged copy is
      // already stale. Leave everything to the debounced follow-up sync so we
      // never overwrite newer keystrokes with an older snapshot.
      if (changeVersion === mergeVersion) {
        if (changed && (!isEditing() || manual)) {
          app.applyState(merged);
        }

        if (shouldPush) {
          await withAuthRetry(() => pushState(merged));
          setDirty(false);
        }
      }

      lastSyncAt = Date.now();
      try { localStorage.setItem(LAST_SYNC_KEY, String(lastSyncAt)); } catch (error) {}
      syncError = '';
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        syncError = '';
        authError = 'Your session expired. Sign in again to keep syncing.';
      } else if (!navigator.onLine) {
        syncError = '';
      } else {
        syncError = friendlyError(error);
      }
    } finally {
      syncing = false;
      updateUi();
      if (queued) {
        queued = false;
        scheduleRetry(1000);
      }
    }
  }

  async function fetchRemote() {
    const response = await request(
      '/rest/v1/notes?select=id,text,color,created_at,updated_at,deleted_at',
      { method: 'GET' }
    );
    const data = await readJson(response);
    return Array.isArray(data) ? data : [];
  }

  async function pushState(state) {
    const liveIds = new Set(state.notes.map((note) => note.id));
    const rows = [];

    for (const note of state.notes) {
      if (note.seed) continue;
      rows.push({
        id: note.id,
        text: note.text,
        color: note.color,
        created_at: note.createdAt,
        updated_at: note.updatedAt,
        deleted_at: null,
      });
    }

    for (const id of Object.keys(state.deleted)) {
      if (liveIds.has(id)) continue;
      const timestamp = state.deleted[id];
      rows.push({
        id,
        text: '',
        color: 'yellow',
        created_at: timestamp,
        updated_at: timestamp,
        deleted_at: timestamp,
      });
    }

    if (rows.length === 0) return;

    const response = await request('/rest/v1/rpc/sync_notes', {
      method: 'POST',
      body: { p_notes: rows },
    });
    await readJson(response);
  }

  function stateDiffers(left, right) {
    const a = (left && left.notes) || [];
    const b = (right && right.notes) || [];
    if (a.length !== b.length) return true;
    for (let index = 0; index < a.length; index += 1) {
      const x = a[index];
      const y = b[index];
      if (x.id !== y.id
          || x.text !== y.text
          || x.color !== y.color
          || x.updatedAt !== y.updatedAt
          || Boolean(x.seed) !== Boolean(y.seed)) {
        return true;
      }
    }

    const da = (left && left.deleted) || {};
    const db = (right && right.deleted) || {};
    const aKeys = Object.keys(da);
    const bKeys = Object.keys(db);
    if (aKeys.length !== bKeys.length) return true;
    for (const id of aKeys) {
      if (da[id] !== db[id]) return true;
    }
    return false;
  }

  function isEditing() {
    const active = document.activeElement;
    return Boolean(active) && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT');
  }

  // --- network ---------------------------------------------------------

  function apiUrl(path) {
    return String(CONFIG.url).replace(/\/+$/, '') + path;
  }

  function request(path, options) {
    const opts = options || {};
    const headers = { apikey: CONFIG.anonKey };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.auth !== false && session) headers.Authorization = 'Bearer ' + session.access_token;

    return fetch(apiUrl(path), {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  }

  async function readJson(response) {
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (error) { data = null; }
    }
    if (!response.ok) {
      const message = (data && (data.msg || data.message || data.error_description || data.error))
        || (response.status >= 500
          ? 'The sync service is unavailable. Try again shortly.'
          : 'Request failed (' + response.status + ').');
      const error = new Error(String(message));
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function friendlyError(error) {
    if (!error) return 'Sync failed. Try again.';
    if (error.status === 0) return 'Could not reach the sync service. Check your connection.';
    if (error.status >= 500) return 'The sync service is unavailable. Try again shortly.';
    return error.message || 'Sync failed. Try again.';
  }

  // --- UI --------------------------------------------------------------

  function currentState() {
    if (!session) return 'signed-out';
    if (syncing) return 'syncing';
    if (authError) return 'error';
    if (!navigator.onLine) return 'offline';
    if (syncError) return 'error';
    return 'synced';
  }

  function statusText() {
    if (authError) return authError;
    if (authBusy) {
      if (authKind === 'signup') return 'Creating your account…';
      if (authKind === 'signout') return 'Signing out…';
      return 'Signing in…';
    }
    if (!session) return 'Notes stay on this device until you sign in.';
    if (syncError) return syncError;
    if (syncing) return 'Syncing your notes…';
    if (!navigator.onLine) return 'Offline. Changes will sync when you are back online.';
    if (lastSyncAt) return 'Last synced ' + relativeTime(lastSyncAt) + '.';
    return 'Signed in. Ready to sync.';
  }

  function relativeTime(timestamp) {
    const diff = Date.now() - timestamp;
    if (diff < 45000) return 'just now';
    if (diff < 3600000) return Math.max(1, Math.floor(diff / 60000)) + ' min ago';

    const date = new Date(timestamp);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function buttonLabel() {
    switch (currentState()) {
      case 'syncing': return 'Sync notes — syncing';
      case 'synced': return 'Sync notes — synced';
      case 'offline': return 'Sync notes — offline';
      case 'error': return 'Sync notes — needs attention';
      default: return 'Sync notes — not signed in';
    }
  }

  function updateUi() {
    if (!els) return;

    const signedIn = Boolean(session);
    const state = currentState();

    if (els.signedOut) els.signedOut.hidden = signedIn;
    if (els.signedIn) els.signedIn.hidden = !signedIn;
    if (els.account) {
      els.account.textContent = signedIn && session.user && session.user.email
        ? session.user.email
        : 'Signed in';
    }
    if (els.meta) {
      els.meta.textContent = signedIn
        ? (lastSyncAt ? 'Last synced ' + relativeTime(lastSyncAt) : 'Not synced yet')
        : '';
    }
    if (els.status) {
      els.status.textContent = statusText();
      els.status.dataset.kind = authError || syncError ? 'error' : state;
    }

    if (els.email) els.email.disabled = authBusy;
    if (els.password) els.password.disabled = authBusy;
    if (els.signin) {
      els.signin.disabled = authBusy;
      els.signin.textContent = authBusy && authKind === 'signin' ? 'Signing in…' : 'Sign in';
    }
    if (els.signup) {
      els.signup.disabled = authBusy;
      els.signup.textContent = authBusy && authKind === 'signup' ? 'Creating…' : 'Create account';
    }
    if (els.now) {
      els.now.disabled = syncing || authBusy;
      els.now.textContent = syncing ? 'Syncing…' : 'Sync now';
    }
    if (els.signout) els.signout.disabled = authBusy;

    if (els.open) {
      els.open.dataset.state = state;
      els.open.setAttribute('aria-label', buttonLabel());
      els.open.title = buttonLabel();
    }
  }

  window.StickiesSync = {
    init,
    requestSync,
    syncNow,
  };
})();
