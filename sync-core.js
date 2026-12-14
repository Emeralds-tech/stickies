(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.StickiesSyncCore = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rowToNote(row) {
    const created = Number(row.created_at);
    const updated = Number(row.updated_at);
    const fallback = Date.now();
    return {
      id: row.id,
      text: typeof row.text === 'string' ? row.text : '',
      color: typeof row.color === 'string' ? row.color : 'yellow',
      createdAt: Number.isFinite(created) ? created : (Number.isFinite(updated) ? updated : fallback),
      updatedAt: Number.isFinite(updated) ? updated : (Number.isFinite(created) ? created : fallback),
    };
  }

  /*
   * Merge two copies of the note set.
   *
   * Every note and tombstone has one updatedAt timestamp. The version with the
   * highest timestamp wins, whether it is a live note or a deletion. This makes
   * deletes travel between devices and lets an edit made after a delete bring a
   * note back. Notes that only exist in the local copy are kept and uploaded.
   */
  function mergeState(local, remote) {
    const notes = new Map();
    for (const note of (local && local.notes) || []) {
      if (note && typeof note.id === 'string' && note.id) {
        notes.set(note.id, Object.assign({}, note));
      }
    }

    const deleted = new Map();
    const localDeleted = (local && local.deleted) || {};
    for (const id of Object.keys(localDeleted)) {
      const timestamp = Number(localDeleted[id]);
      if (id && Number.isFinite(timestamp)) deleted.set(id, timestamp);
    }

    let remoteActive = 0;

    for (const row of remote || []) {
      if (!row || typeof row.id !== 'string' || !row.id) continue;
      const updated = Number(row.updated_at);
      if (!Number.isFinite(updated)) continue;

      const isDeleted = row.deleted_at !== null
        && row.deleted_at !== undefined
        && row.deleted_at !== '';
      if (!isDeleted) remoteActive += 1;

      const localNote = notes.get(row.id);
      const localTombstone = deleted.get(row.id);

      if (isDeleted) {
        if (localNote && localNote.updatedAt > updated) {
          // The note was edited after it was deleted on another device.
          deleted.delete(row.id);
        } else {
          notes.delete(row.id);
          deleted.set(row.id, updated);
        }
      } else if (localTombstone && localTombstone > updated) {
        // A newer local delete wins over an older remote note.
        notes.delete(row.id);
      } else if (localNote && localNote.updatedAt > updated) {
        // The local edit is newer; keep it and upload it below.
      } else {
        notes.set(row.id, rowToNote(row));
        deleted.delete(row.id);
      }
    }

    // A brand-new device starts with an instructional note. Once the account
    // has real notes, drop that local-only seed instead of uploading a copy.
    if (remoteActive > 0) {
      for (const [id, note] of notes) {
        if (note.seed) notes.delete(id);
      }
    }

    // A live note always beats its tombstone.
    for (const id of notes.keys()) deleted.delete(id);

    const localOrder = ((local && local.notes) || [])
      .map((note) => note.id)
      .filter((id) => notes.has(id));
    const seen = new Set(localOrder);
    const extra = Array.from(notes.keys())
      .filter((id) => !seen.has(id))
      .sort((a, b) => notes.get(b).createdAt - notes.get(a).createdAt);
    const ordered = extra.concat(localOrder).map((id) => notes.get(id));

    const tombstones = {};
    for (const [id, timestamp] of deleted) {
      if (!notes.has(id)) tombstones[id] = timestamp;
    }

    return { notes: ordered, deleted: tombstones };
  }

  return { rowToNote, mergeState };
});
