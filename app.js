(() => {
  'use strict';

  const STORAGE_KEY = 'stickies.v1';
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

  const notesEl = document.getElementById('notes');
  const emptyEl = document.getElementById('empty');
  const countEl = document.getElementById('count');
  const addBtn = document.getElementById('add');
  const toastEl = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-msg');
  const toastAction = document.getElementById('toast-action');

  let notes = [];
  let deleted = {};
  let firstRun = false;
  let saveTimer = null;
  let saveFailed = false;
  let toastTimer = null;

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

  function load() {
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

  function persistState(fromRemote) {
    clearTimeout(saveTimer);
    saveTimer = null;
    for (const note of notes) {
      delete deleted[note.id];
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        notes,
        deleted,
      }));
      saveFailed = false;
    } catch (error) {
      console.error('Stickies: could not save notes.', error);
      if (!saveFailed) {
        saveFailed = true;
        showToast('Could not save your changes. Storage may be full.');
      }
    }
    if (!fromRemote) requestSync();
  }

  function persist() {
    persistState(false);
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

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'delete';
    deleteBtn.setAttribute('aria-label', 'Delete note');
    deleteBtn.title = 'Delete note';
    deleteBtn.textContent = '\u00d7';
    deleteBtn.addEventListener('click', () => deleteNote(note));

    const text = document.createElement('textarea');
    text.placeholder = 'Write something\u2026';
    text.setAttribute('aria-label', 'Note text');
    text.setAttribute('autocapitalize', 'sentences');
    text.rows = 3;
    text.value = note.text;
    text.spellcheck = false;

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
      autoGrow(text);
      scheduleSave();
    });
    text.addEventListener('blur', persist);

    card.append(tape, deleteBtn, text, footer);
    return card;
  }

  function render() {
    notesEl.replaceChildren();
    for (const note of notes) {
      notesEl.append(buildNote(note));
    }
    emptyEl.hidden = notes.length !== 0;
    countEl.textContent = notes.length === 1 ? '1 note' : `${notes.length} notes`;

    requestAnimationFrame(() => {
      notesEl.querySelectorAll('textarea').forEach(autoGrow);
    });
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

  addBtn.addEventListener('click', addNote);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist();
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
