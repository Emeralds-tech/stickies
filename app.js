(() => {
  'use strict';

  const STORAGE_KEY = 'stickies.v1';
  const PASSCODE_KEY = 'stickies.hiddenPasscode.v1';
  const PASSCODE_ITERATIONS = 210000;
  const PASSCODE_MIN = 4;
  const PASSCODE_MAX = 8;
  const SAVE_DELAY = 350;
  const SEED_TEXT = 'Welcome to Stickies.\n\nTap + for a new note, choose a color, and just start typing. Everything saves right here on your phone.';

  const COLORS = [
    { id: 'yellow', name: 'Yellow', bg: '#ffef9f', ink: '#4a3b0f' },
    { id: 'pink',   name: 'Pink',   bg: '#ffd6e2', ink: '#55243a' },
    { id: 'blue',   name: 'Blue',   bg: '#d3e8ff', ink: '#183b5c' },
    { id: 'green',  name: 'Green',  bg: '#dcf1c3', ink: '#28431c' },
    { id: 'purple', name: 'Purple', bg: '#e6dbff', ink: '#3b2b5c' },
    { id: 'orange', name: 'Orange', bg: '#ffe2bd', ink: '#593316' },
  ];
  const colorMap = new Map(COLORS.map((color) => [color.id, color]));

  const ICONS = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
    hide: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A9.8 9.8 0 0 1 12 5c5 0 8.5 4.4 9 7-.3 1.2-1.2 2.9-2.8 4.4M6.5 6.8C4.6 8.1 3.4 10 3 12c.5 2.6 4 7 9 7 1.5 0 2.8-.4 4-1"/></svg>',
    show: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c.5-2.6 4-7 9-7s8.5 4.4 9 7c-.5 2.6-4 7-9 7s-8.5-4.4-9-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  };

  const notesEl = document.getElementById('notes');
  const emptyEl = document.getElementById('empty');
  const emptyHiddenEl = document.getElementById('empty-hidden');
  const countEl = document.getElementById('count');
  const addBtn = document.getElementById('add');
  const toastEl = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-msg');
  const toastAction = document.getElementById('toast-action');
  const hiddenToggleBtn = document.getElementById('hidden-toggle');
  const hiddenLockBadge = document.getElementById('hidden-lock-badge');
  const hiddenCountEl = document.getElementById('hidden-count');
  const hiddenDialog = document.getElementById('hidden-dialog');
  const hiddenClose = document.getElementById('hidden-close');
  const hiddenTitle = document.getElementById('hidden-title');
  const hiddenListView = document.getElementById('hidden-list-view');
  const hiddenIntro = document.getElementById('hidden-intro');
  const hiddenEmptyEl = document.getElementById('hidden-empty');
  const hiddenList = document.getElementById('hidden-list');
  const hiddenSetPasscodeBtn = document.getElementById('hidden-set-passcode');
  const hiddenChangePasscodeBtn = document.getElementById('hidden-change-passcode');
  const hiddenRemovePasscodeBtn = document.getElementById('hidden-remove-passcode');
  const hiddenPasscodeStatus = document.getElementById('hidden-passcode-status');
  const hiddenLockView = document.getElementById('hidden-lock-view');
  const hiddenUnlockForm = document.getElementById('hidden-unlock-form');
  const hiddenUnlockInput = document.getElementById('hidden-unlock-input');
  const hiddenUnlockSubmit = document.getElementById('hidden-unlock-submit');
  const hiddenUnlockMsg = document.getElementById('hidden-unlock-msg');
  const hiddenPasscodeView = document.getElementById('hidden-passcode-view');
  const hiddenPasscodeIntro = document.getElementById('hidden-passcode-intro');
  const hiddenPasscodeForm = document.getElementById('hidden-passcode-form');
  const passcodeNewInput = document.getElementById('passcode-new');
  const passcodeConfirmInput = document.getElementById('passcode-confirm');
  const passcodeSaveBtn = document.getElementById('passcode-save');
  const passcodeCancelBtn = document.getElementById('passcode-cancel');
  const passcodeFormMsg = document.getElementById('passcode-form-msg');
  const hiddenRemoveView = document.getElementById('hidden-remove-view');
  const hiddenRemoveConfirm = document.getElementById('hidden-remove-confirm');
  const hiddenRemoveCancel = document.getElementById('hidden-remove-cancel');
  const shareDialog = document.getElementById('share-dialog');
  const shareClose = document.getElementById('share-close');
  const sharePreview = document.getElementById('share-preview');
  const shareWhatsapp = document.getElementById('share-whatsapp');
  const shareEmail = document.getElementById('share-email');
  const shareCopy = document.getElementById('share-copy');
  const shareCopyLabel = document.getElementById('share-copy-label');
  const shareHint = document.getElementById('share-hint');

  let notes = [];
  let deleted = {};
  let hidden = {};
  let passcode = null;
  let hiddenUnlocked = false;
  let hiddenView = 'list';
  let hiddenShownCount = 0;
  let hiddenSession = 0;
  let passcodeBusy = false;
  let firstRun = false;
  let saveTimer = null;
  let saveFailed = false;
  let toastTimer = null;
  let shareText = '';

  function uid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function seedNote() {
    const now = Date.now();
    return {
      id: uid(),
      text: SEED_TEXT,
      color: 'yellow',
      createdAt: now,
      updatedAt: now,
      seed: true,
    };
  }

  function normalizeNote(note, detectSeed) {
    const created = Number.isFinite(note.createdAt) ? note.createdAt : Date.now();
    const normalized = {
      id: note.id,
      text: typeof note.text === 'string' ? note.text : '',
      color: colorMap.has(note.color) ? note.color : 'yellow',
      createdAt: created,
      updatedAt: Number.isFinite(note.updatedAt) ? note.updatedAt : created,
    };
    if (note.seed) {
      normalized.seed = true;
    } else if (detectSeed && normalized.color === 'yellow' && normalized.text === SEED_TEXT) {
      // Older installs did not mark the instructional note. Treat it as a
      // local-only seed so signing in on several devices does not create
      // duplicate welcome notes.
      normalized.seed = true;
    }
    return normalized;
  }

  function pruneHidden() {
    const present = new Set(notes.map((note) => note.id));
    for (const id of Object.keys(hidden)) {
      if (!present.has(id)) delete hidden[id];
    }
  }

  function load() {
    hidden = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) {
        const data = JSON.parse(raw);
        const list = Array.isArray(data && data.notes) ? data.notes : [];
        notes = list
          .filter((note) => note && typeof note === 'object' && typeof note.id === 'string' && note.id)
          .map((note) => normalizeNote(note, true));

        deleted = {};
        const tombstones = data && data.deleted && typeof data.deleted === 'object'
          ? data.deleted
          : {};
        for (const id of Object.keys(tombstones)) {
          const timestamp = Number(tombstones[id]);
          if (id && Number.isFinite(timestamp)) deleted[id] = timestamp;
        }

        const savedHidden = data && data.hidden && typeof data.hidden === 'object'
          ? data.hidden
          : {};
        for (const id of Object.keys(savedHidden)) {
          if (id && savedHidden[id]) hidden[id] = true;
        }
        pruneHidden();
        return;
      }
    } catch (error) {
      console.warn('Stickies: could not read local storage.', error);
    }

    firstRun = true;
    notes = [seedNote()];
  }

  function requestSync() {
    if (window.StickiesSync) window.StickiesSync.requestSync();
  }

  function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToBytes(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function subtleCrypto() {
    return window.crypto && window.crypto.subtle
      && typeof window.crypto.subtle.deriveBits === 'function'
      ? window.crypto.subtle
      : null;
  }

  function loadPasscode() {
    try {
      const raw = localStorage.getItem(PASSCODE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1
        || !Number.isInteger(data.iterations)
        || data.iterations < 1000 || data.iterations > 5000000
        || typeof data.salt !== 'string'
        || typeof data.hash !== 'string') {
        return null;
      }
      const salt = base64ToBytes(data.salt);
      const hash = base64ToBytes(data.hash);
      if (salt.length < 8 || hash.length !== 32) return null;
      return { iterations: data.iterations, salt, hash };
    } catch (error) {
      return null;
    }
  }

  function savePasscode(record) {
    try {
      localStorage.setItem(PASSCODE_KEY, JSON.stringify({
        version: 1,
        iterations: record.iterations,
        salt: bytesToBase64(record.salt),
        hash: bytesToBase64(record.hash),
      }));
      return true;
    } catch (error) {
      return false;
    }
  }

  async function derivePasscode(text, salt, iterations) {
    const subtle = subtleCrypto();
    if (!subtle) throw new Error('Web Crypto is unavailable.');
    const key = await subtle.importKey(
      'raw',
      new TextEncoder().encode(text),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      key,
      256
    );
    return new Uint8Array(bits);
  }

  async function createPasscodeRecord(text) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const hash = await derivePasscode(text, salt, PASSCODE_ITERATIONS);
    return { iterations: PASSCODE_ITERATIONS, salt, hash };
  }

  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
    return diff === 0;
  }

  async function checkPasscode(text) {
    if (!passcode) return false;
    const derived = await derivePasscode(text, passcode.salt, passcode.iterations);
    return sameBytes(derived, passcode.hash);
  }

  function filterPasscodeInput(input) {
    const digits = input.value.replace(/\D/g, '').slice(0, PASSCODE_MAX);
    if (digits !== input.value) input.value = digits;
  }

  function setFormMessage(el, text, kind) {
    el.textContent = text;
    if (kind) el.dataset.kind = kind;
    else delete el.dataset.kind;
  }

  function hiddenNotesNow() {
    return notes.filter((note) => hidden[note.id]);
  }

  function persistState(fromRemote, skipSync) {
    clearTimeout(saveTimer);
    saveTimer = null;
    pruneHidden();
    for (const note of notes) {
      delete deleted[note.id];
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 3,
        notes,
        deleted,
        hidden,
      }));
      saveFailed = false;
    } catch (error) {
      console.error('Stickies: could not save notes.', error);
      if (!saveFailed) {
        saveFailed = true;
        showToast('Could not save your changes. Storage may be full.');
      }
    }
    if (!fromRemote && !skipSync) requestSync();
  }

  function persist() {
    persistState(false, false);
  }

  function persistView() {
    // Hiding a note is local-only, so skip sync unless an earlier edit is
    // still waiting to be saved and synced.
    persistState(false, saveTimer === null);
  }

  function applyRemoteState(state) {
    const incoming = Array.isArray(state.notes) ? state.notes : [];
    notes = incoming
      .filter((note) => note && typeof note === 'object' && typeof note.id === 'string' && note.id)
      .map((note) => normalizeNote(note, false));

    deleted = {};
    const tombstones = state.deleted && typeof state.deleted === 'object'
      ? state.deleted
      : {};
    for (const id of Object.keys(tombstones)) {
      const timestamp = Number(tombstones[id]);
      if (id && Number.isFinite(timestamp)) deleted[id] = timestamp;
    }
    pruneHidden();

    render();
    persistState(true);
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, SAVE_DELAY);
  }

  function formatTime(timestamp) {
    if (!Number.isFinite(timestamp)) return '';
    const diff = Date.now() - timestamp;
    if (diff < 45000) return 'just now';
    if (diff < 3600000) return `${Math.max(1, Math.floor(diff / 60000))} min ago`;

    const date = new Date(timestamp);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function autoGrow(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  function colorOf(id) {
    return colorMap.get(id) || COLORS[0];
  }

  function noteSnippet(note) {
    const line = note.text.replace(/\s+/g, ' ').trim();
    return line.length > 40 ? `${line.slice(0, 39)}\u2026` : line;
  }

  function buildNote(note) {
    const palette = colorOf(note.color);

    const card = document.createElement('article');
    card.className = 'note';
    card.dataset.id = note.id;
    card.style.setProperty('--note-bg', palette.bg);
    card.style.setProperty('--note-ink', palette.ink);

    const tape = document.createElement('div');
    tape.className = 'tape';
    tape.setAttribute('aria-hidden', 'true');

    const text = document.createElement('textarea');
    text.placeholder = 'Write something\u2026';
    text.setAttribute('aria-label', 'Note text');
    text.setAttribute('autocapitalize', 'sentences');
    text.rows = 3;
    text.value = note.text;
    text.spellcheck = false;

    const tools = document.createElement('div');
    tools.className = 'note-tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Note actions');

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'note-tool';
    shareBtn.innerHTML = ICONS.share;
    shareBtn.setAttribute('aria-label', 'Share note');
    shareBtn.addEventListener('click', () => shareNote(note));

    const updateShareButton = () => {
      const empty = note.text.trim() === '';
      shareBtn.disabled = empty;
      shareBtn.title = empty ? 'Write something to share' : 'Share note';
    };
    updateShareButton();

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'note-tool';
    hideBtn.innerHTML = ICONS.hide;
    hideBtn.setAttribute('aria-label', 'Hide note');
    hideBtn.title = 'Hide note';
    hideBtn.addEventListener('click', () => hideNote(note));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'note-tool';
    deleteBtn.innerHTML = ICONS.close;
    deleteBtn.setAttribute('aria-label', 'Delete note');
    deleteBtn.title = 'Delete note';
    deleteBtn.addEventListener('click', () => deleteNote(note));

    tools.append(shareBtn, hideBtn, deleteBtn);

    const time = document.createElement('time');
    time.className = 'time';
    time.dataset.ts = String(note.updatedAt);
    time.dateTime = new Date(note.updatedAt).toISOString();
    time.textContent = formatTime(note.updatedAt);

    const swatches = document.createElement('div');
    swatches.className = 'swatches';
    swatches.setAttribute('role', 'group');
    swatches.setAttribute('aria-label', 'Note color');

    for (const color of COLORS) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'swatch';
      swatch.dataset.color = color.id;
      swatch.style.setProperty('--sw', color.bg);
      swatch.title = color.name;
      swatch.setAttribute('aria-label', `Use ${color.name.toLowerCase()} note`);
      swatch.setAttribute('aria-pressed', String(color.id === note.color));
      swatch.addEventListener('click', () => {
        note.color = color.id;
        note.updatedAt = Date.now();
        delete note.seed;
        card.style.setProperty('--note-bg', color.bg);
        card.style.setProperty('--note-ink', color.ink);
        time.dataset.ts = String(note.updatedAt);
        time.dateTime = new Date(note.updatedAt).toISOString();
        time.textContent = formatTime(note.updatedAt);
        swatches.querySelectorAll('.swatch').forEach((button) => {
          button.setAttribute('aria-pressed', String(button === swatch));
        });
        scheduleSave();
      });
      swatches.append(swatch);
    }

    const footer = document.createElement('div');
    footer.className = 'note-foot';
    footer.append(time, swatches);

    text.addEventListener('input', () => {
      note.text = text.value;
      note.updatedAt = Date.now();
      delete note.seed;
      time.dataset.ts = String(note.updatedAt);
      time.dateTime = new Date(note.updatedAt).toISOString();
      time.textContent = formatTime(note.updatedAt);
      updateShareButton();
      autoGrow(text);
      scheduleSave();
    });
    text.addEventListener('blur', persist);

    card.append(tape, tools, text, footer);
    return card;
  }

  function buildHiddenItem(note) {
    const palette = colorOf(note.color);
    const item = document.createElement('article');
    item.className = 'hidden-note';
    item.style.setProperty('--note-bg', palette.bg);
    item.style.setProperty('--note-ink', palette.ink);

    const text = document.createElement('p');
    text.className = 'hidden-note-text';
    if (note.text.trim()) {
      text.textContent = note.text;
    } else {
      text.textContent = 'Empty note';
      text.classList.add('is-empty');
    }

    const foot = document.createElement('div');
    foot.className = 'hidden-note-foot';

    const time = document.createElement('time');
    time.dateTime = new Date(note.updatedAt).toISOString();
    time.textContent = formatTime(note.updatedAt);

    const unhideBtn = document.createElement('button');
    unhideBtn.type = 'button';
    unhideBtn.className = 'unhide-btn';
    unhideBtn.innerHTML = ICONS.show;
    unhideBtn.append(document.createTextNode('Unhide'));
    const snippet = noteSnippet(note);
    unhideBtn.setAttribute('aria-label', snippet ? `Unhide note: ${snippet}` : 'Unhide empty note');
    unhideBtn.addEventListener('click', () => unhideNote(note));

    foot.append(time, unhideBtn);
    item.append(text, foot);
    return item;
  }

  function updateHiddenBar() {
    const count = hiddenNotesNow().length;
    hiddenToggleBtn.hidden = count === 0 && !passcode;
    hiddenCountEl.textContent = String(count);
    hiddenLockBadge.hidden = !passcode;
    hiddenToggleBtn.title = passcode ? 'Hidden notes (passcode on)' : '';
  }

  function refreshHiddenList() {
    const listOpen = hiddenDialog.open && hiddenView === 'list';
    const locked = Boolean(passcode) && !hiddenUnlocked;
    if (!listOpen || locked) {
      if (hiddenList.childElementCount > 0) hiddenList.replaceChildren();
      hiddenEmptyEl.hidden = true;
      hiddenShownCount = 0;
      return;
    }

    const items = hiddenNotesNow();
    if (items.length === 0 && hiddenShownCount > 0) {
      hiddenDialog.close();
      resetHiddenDialog();
      window.setTimeout(() => addBtn.focus({ preventScroll: true }), 0);
      return;
    }

    hiddenList.replaceChildren(...items.map(buildHiddenItem));
    hiddenEmptyEl.hidden = items.length > 0;
    hiddenShownCount = items.length;
  }

  function setHiddenView(view, statusText = '') {
    hiddenView = view;
    const isList = view === 'list';
    const isLock = view === 'lock';
    const isForm = view === 'set' || view === 'change';
    const isRemove = view === 'remove';

    hiddenListView.hidden = !isList;
    hiddenLockView.hidden = !isLock;
    hiddenPasscodeView.hidden = !isForm;
    hiddenRemoveView.hidden = !isRemove;

    if (isList || isLock) {
      hiddenTitle.textContent = 'Hidden notes';
    } else if (view === 'set') {
      hiddenTitle.textContent = 'Set passcode';
    } else if (view === 'change') {
      hiddenTitle.textContent = 'Change passcode';
    } else {
      hiddenTitle.textContent = 'Remove passcode?';
    }

    if (isList) {
      hiddenIntro.textContent = passcode
        ? 'Hidden on this device. Tap Unhide to put a note back on your board.'
        : 'Hidden on this device, but not locked. Anyone using this device can open this list.';
      hiddenSetPasscodeBtn.hidden = Boolean(passcode);
      hiddenChangePasscodeBtn.hidden = !passcode;
      hiddenRemovePasscodeBtn.hidden = !passcode;
      hiddenPasscodeStatus.textContent = statusText;
      refreshHiddenList();
    } else {
      hiddenList.replaceChildren();
      hiddenEmptyEl.hidden = true;
      hiddenShownCount = 0;
      hiddenPasscodeStatus.textContent = '';
    }

    if (isLock) {
      hiddenUnlockInput.value = '';
      setFormMessage(hiddenUnlockMsg, '');
    }

    if (isForm) {
      hiddenPasscodeIntro.textContent = view === 'set'
        ? 'Choose a 4 to 8 digit passcode. Enter it each time you open Hidden notes on this device.'
        : 'Choose a new 4 to 8 digit passcode for Hidden notes on this device.';
      passcodeSaveBtn.textContent = view === 'set' ? 'Save passcode' : 'Save new passcode';
      passcodeNewInput.value = '';
      passcodeConfirmInput.value = '';
      setFormMessage(passcodeFormMsg, '');
    }
  }

  function openHiddenDialog() {
    hiddenSession += 1;
    passcodeBusy = false;
    hiddenUnlocked = false;
    if (!hiddenDialog.open) hiddenDialog.showModal();
    if (passcode) {
      setHiddenView('lock');
      hiddenUnlockInput.focus({ preventScroll: true });
    } else {
      setHiddenView('list');
      hiddenClose.focus({ preventScroll: true });
    }
  }

  function resetHiddenDialog() {
    hiddenSession += 1;
    passcodeBusy = false;
    hiddenUnlocked = false;
    hiddenView = 'list';
    hiddenShownCount = 0;
    hiddenList.replaceChildren();
    hiddenEmptyEl.hidden = true;
    hiddenUnlockInput.value = '';
    hiddenUnlockSubmit.disabled = false;
    passcodeNewInput.value = '';
    passcodeConfirmInput.value = '';
    passcodeSaveBtn.disabled = false;
    passcodeCancelBtn.disabled = false;
    setFormMessage(hiddenUnlockMsg, '');
    setFormMessage(passcodeFormMsg, '');
    hiddenPasscodeStatus.textContent = '';
  }

  function closeHiddenDialog() {
    if (!hiddenDialog.open) return;
    hiddenDialog.close();
    // Clear sensitive note text right away instead of waiting for the
    // asynchronous close event.
    resetHiddenDialog();
  }

  function focusPasscodeAction() {
    const target = passcode ? hiddenChangePasscodeBtn : hiddenSetPasscodeBtn;
    target.focus({ preventScroll: true });
  }

  function openPasscodeForm(view) {
    hiddenSession += 1;
    setHiddenView(view);
    passcodeNewInput.focus({ preventScroll: true });
  }

  async function submitUnlock(event) {
    event.preventDefault();
    if (passcodeBusy || hiddenView !== 'lock' || !passcode) return;
    filterPasscodeInput(hiddenUnlockInput);
    const value = hiddenUnlockInput.value;
    if (value.length < PASSCODE_MIN) {
      setFormMessage(hiddenUnlockMsg, 'Enter your 4 to 8 digit passcode.', 'error');
      hiddenUnlockInput.focus({ preventScroll: true });
      return;
    }

    const session = hiddenSession;
    passcodeBusy = true;
    hiddenUnlockSubmit.disabled = true;
    try {
      const ok = await checkPasscode(value);
      if (session !== hiddenSession) return;
      if (!ok) {
        hiddenUnlockInput.value = '';
        setFormMessage(hiddenUnlockMsg, 'That passcode is not right. Try again.', 'error');
        hiddenUnlockInput.focus({ preventScroll: true });
        return;
      }
      hiddenUnlocked = true;
      hiddenUnlockInput.value = '';
      setFormMessage(hiddenUnlockMsg, '');
      setHiddenView('list');
      const firstUnhide = hiddenList.querySelector('.unhide-btn');
      (firstUnhide || hiddenClose).focus({ preventScroll: true });
    } catch (error) {
      if (session !== hiddenSession) return;
      setFormMessage(
        hiddenUnlockMsg,
        subtleCrypto() ? 'Could not check the passcode. Try again.' : 'Passcodes need HTTPS in this browser.',
        'error'
      );
      hiddenUnlockInput.focus({ preventScroll: true });
    } finally {
      if (session === hiddenSession) {
        passcodeBusy = false;
        hiddenUnlockSubmit.disabled = false;
      }
    }
  }

  async function submitPasscodeForm(event) {
    event.preventDefault();
    if (passcodeBusy || (hiddenView !== 'set' && hiddenView !== 'change')) return;
    filterPasscodeInput(passcodeNewInput);
    filterPasscodeInput(passcodeConfirmInput);
    const next = passcodeNewInput.value;
    const confirm = passcodeConfirmInput.value;
    if (next.length < PASSCODE_MIN) {
      setFormMessage(passcodeFormMsg, 'Use 4 to 8 digits.', 'error');
      passcodeNewInput.focus({ preventScroll: true });
      return;
    }
    if (next !== confirm) {
      setFormMessage(passcodeFormMsg, 'The passcodes do not match. Try again.', 'error');
      passcodeConfirmInput.focus({ preventScroll: true });
      return;
    }

    const mode = hiddenView;
    const session = hiddenSession;
    passcodeBusy = true;
    passcodeSaveBtn.disabled = true;
    passcodeCancelBtn.disabled = true;
    try {
      const record = await createPasscodeRecord(next);
      if (session !== hiddenSession) return;
      if (!savePasscode(record)) {
        setFormMessage(passcodeFormMsg, 'Could not save the passcode. Storage may be full.', 'error');
        return;
      }
      passcode = record;
      hiddenUnlocked = true;
      passcodeNewInput.value = '';
      passcodeConfirmInput.value = '';
      updateHiddenBar();
      setHiddenView(
        'list',
        mode === 'change' ? 'Passcode changed.' : 'Passcode on. Hidden notes will ask for it next time.'
      );
      const firstUnhide = hiddenList.querySelector('.unhide-btn');
      (firstUnhide || hiddenClose).focus({ preventScroll: true });
    } catch (error) {
      if (session !== hiddenSession) return;
      setFormMessage(
        passcodeFormMsg,
        subtleCrypto() ? 'Could not save the passcode. Try again.' : 'Passcodes need HTTPS in this browser.',
        'error'
      );
    } finally {
      if (session === hiddenSession) {
        passcodeBusy = false;
        passcodeSaveBtn.disabled = false;
        passcodeCancelBtn.disabled = false;
      }
    }
  }

  function removePasscode() {
    if (!passcode || !hiddenUnlocked) return;
    try {
      localStorage.removeItem(PASSCODE_KEY);
    } catch (error) {
      setHiddenView('list', 'Could not remove the passcode. Try again.');
      focusPasscodeAction();
      return;
    }
    passcode = null;
    updateHiddenBar();
    setHiddenView('list', 'Passcode removed.');
    const firstUnhide = hiddenList.querySelector('.unhide-btn');
    (firstUnhide || hiddenClose).focus({ preventScroll: true });
  }

  function render() {
    const visible = [];
    for (const note of notes) {
      if (!hidden[note.id]) visible.push(note);
    }

    notesEl.replaceChildren();
    for (const note of visible) {
      notesEl.append(buildNote(note));
    }

    emptyEl.hidden = notes.length !== 0;
    emptyHiddenEl.hidden = !(notes.length > 0 && visible.length === 0);
    countEl.textContent = visible.length === 1 ? '1 note' : `${visible.length} notes`;

    updateHiddenBar();
    refreshHiddenList();

    requestAnimationFrame(() => {
      notesEl.querySelectorAll('textarea').forEach(autoGrow);
    });
  }

  function hideNote(note) {
    if (hidden[note.id]) return;
    hidden[note.id] = true;
    render();
    persistView();

    showToast('Note hidden', 'Undo', () => {
      if (!hidden[note.id]) return;
      delete hidden[note.id];
      render();
      persistView();
    });
  }

  function unhideNote(note) {
    if (!hidden[note.id]) return;
    hideToast();
    const index = notes.filter((item) => hidden[item.id]).indexOf(note);
    delete hidden[note.id];
    render();
    persistView();
    if (hiddenDialog.open) {
      const buttons = hiddenList.querySelectorAll('.unhide-btn');
      if (buttons.length > 0) {
        buttons[Math.min(Math.max(index, 0), buttons.length - 1)].focus({ preventScroll: true });
      }
    }
  }

  function shareTextFor(note) {
    return note.text.trim();
  }

  function openShareDialog(note) {
    shareText = shareTextFor(note);
    const palette = colorOf(note.color);
    sharePreview.textContent = shareText;
    sharePreview.style.setProperty('--note-bg', palette.bg);
    sharePreview.style.setProperty('--note-ink', palette.ink);
    shareWhatsapp.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    shareEmail.href = `mailto:?subject=${encodeURIComponent('Stickies note')}`
      + `&body=${encodeURIComponent(shareText)}`;
    shareCopyLabel.textContent = 'Copy text';
    shareHint.textContent = 'Choose an app, or copy the text to paste anywhere.';
    if (!shareDialog.open) shareDialog.showModal();
  }

  async function shareNote(note) {
    const text = shareTextFor(note);
    if (!text) {
      showToast('Write something to share first.');
      return;
    }

    if (window.StickiesNative && typeof window.StickiesNative.share === 'function') {
      try {
        await window.StickiesNative.share(text);
        return;
      } catch (error) {
        // Fall through to the browser share sheet or copy options.
      }
    }

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Stickies note', text });
        return;
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }

    openShareDialog(note);
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      // Fall back to the selection-based copy below.
    }

    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    shareDialog.append(area);
    try {
      area.focus({ preventScroll: true });
      area.select();
      area.setSelectionRange(0, area.value.length);
      return document.execCommand('copy');
    } catch (error) {
      return false;
    } finally {
      area.remove();
    }
  }

  function addNote() {
    const previousColor = notes[0] && notes[0].color;
    let choices = COLORS.filter((color) => color.id !== previousColor);
    if (choices.length === 0) choices = COLORS;
    const palette = choices[Math.floor(Math.random() * choices.length)];
    const now = Date.now();
    const note = {
      id: uid(),
      text: '',
      color: palette.id,
      createdAt: now,
      updatedAt: now,
    };

    notes.unshift(note);
    render();
    persist();

    const card = notesEl.querySelector(`.note[data-id="${note.id}"]`);
    if (!card) return;

    const text = card.querySelector('textarea');
    if (text) {
      autoGrow(text);
      // Focus in the same tap/click task so mobile browsers open the keyboard.
      text.focus({ preventScroll: true });
    }

    requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    });
  }

  function deleteNote(note) {
    const index = notes.indexOf(note);
    if (index === -1) return;

    if (!note.seed) deleted[note.id] = Date.now();
    notes.splice(index, 1);
    render();
    persist();

    showToast('Note deleted', 'Undo', () => {
      delete deleted[note.id];
      note.updatedAt = Date.now();
      const restoredAt = Math.max(0, Math.min(index, notes.length));
      notes.splice(restoredAt, 0, note);
      render();
      persist();
    });
  }

  function showToast(message, actionLabel, onAction) {
    toastMsg.textContent = message;

    if (actionLabel && typeof onAction === 'function') {
      toastAction.hidden = false;
      toastAction.textContent = actionLabel;
      toastAction.onclick = () => {
        hideToast();
        onAction();
      };
      clearTimeout(toastTimer);
      toastTimer = setTimeout(hideToast, 7000);
    } else {
      toastAction.hidden = true;
      toastAction.onclick = null;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(hideToast, 3500);
    }

    toastEl.classList.add('show');
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toastEl.classList.remove('show');
    if (document.activeElement === toastAction) toastAction.blur();
  }

  function bindDialogs() {
    hiddenToggleBtn.addEventListener('click', openHiddenDialog);
    hiddenClose.addEventListener('click', closeHiddenDialog);
    hiddenDialog.addEventListener('click', (event) => {
      if (event.target === hiddenDialog) closeHiddenDialog();
    });
    hiddenDialog.addEventListener('cancel', resetHiddenDialog);
    hiddenDialog.addEventListener('close', () => {
      // Skip if the dialog was reopened before this queued close event ran.
      if (!hiddenDialog.open) resetHiddenDialog();
    });

    hiddenUnlockForm.addEventListener('submit', submitUnlock);
    hiddenUnlockInput.addEventListener('input', () => {
      filterPasscodeInput(hiddenUnlockInput);
      if (hiddenUnlockMsg.textContent) setFormMessage(hiddenUnlockMsg, '');
    });

    hiddenPasscodeForm.addEventListener('submit', submitPasscodeForm);
    [passcodeNewInput, passcodeConfirmInput].forEach((input) => {
      input.addEventListener('input', () => {
        filterPasscodeInput(input);
        if (passcodeFormMsg.textContent) setFormMessage(passcodeFormMsg, '');
      });
    });
    passcodeCancelBtn.addEventListener('click', () => {
      if (passcodeBusy) return;
      setHiddenView('list');
      focusPasscodeAction();
    });
    hiddenSetPasscodeBtn.addEventListener('click', () => openPasscodeForm('set'));
    hiddenChangePasscodeBtn.addEventListener('click', () => openPasscodeForm('change'));
    hiddenRemovePasscodeBtn.addEventListener('click', () => {
      setHiddenView('remove');
      hiddenRemoveCancel.focus({ preventScroll: true });
    });
    hiddenRemoveCancel.addEventListener('click', () => {
      setHiddenView('list');
      (passcode ? hiddenChangePasscodeBtn : hiddenSetPasscodeBtn).focus({ preventScroll: true });
    });
    hiddenRemoveConfirm.addEventListener('click', removePasscode);

    shareClose.addEventListener('click', () => shareDialog.close());
    shareDialog.addEventListener('click', (event) => {
      if (event.target === shareDialog) shareDialog.close();
    });
    shareWhatsapp.addEventListener('click', () => shareDialog.close());
    shareEmail.addEventListener('click', () => shareDialog.close());
    shareCopy.addEventListener('click', async () => {
      const copied = await copyToClipboard(shareText);
      shareCopyLabel.textContent = copied ? 'Copied!' : 'Copy text';
      shareHint.textContent = copied
        ? 'Copied to clipboard.'
        : 'Could not copy automatically. Select the text above and copy it.';
    });
  }

  bindDialogs();
  addBtn.addEventListener('click', addNote);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persist();
      closeHiddenDialog();
    }
  });
  window.addEventListener('pagehide', persist);
  window.addEventListener('resize', () => {
    notesEl.querySelectorAll('textarea').forEach(autoGrow);
  });

  setInterval(() => {
    notesEl.querySelectorAll('.time').forEach((time) => {
      const timestamp = Number(time.dataset.ts);
      time.textContent = formatTime(timestamp);
    });
  }, 30000);

  load();
  passcode = loadPasscode();
  render();
  if (firstRun) persist();

  if (window.StickiesSync) {
    window.StickiesSync.init({
      getState: () => ({ notes, deleted }),
      applyState: applyRemoteState,
    });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready
      .then(() => {
        notesEl.querySelectorAll('textarea').forEach(autoGrow);
      })
      .catch(() => {});
  }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('Stickies: service worker registration failed.', error);
      });
    });
  }
})();
