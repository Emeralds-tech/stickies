# Stickies

**Live app:** <https://emeralds-tech.github.io/stickies/>

A pocket-sized sticky-note app for your phone. Tap the **+**, write, pick a color — it saves automatically on your device and works offline. Optional sync keeps the same notes on your phone and computer.

Built as a tiny installable web app (PWA), so it opens full-screen from your home screen and works offline.

![Stickies on a phone](screenshots/mobile.png)

## Features

- Unlimited sticky notes with six paper colors
- Autosave to your device, with delete + undo
- Share a note to WhatsApp, email, or any other app through your device's share sheet
- Hide notes from your board and bring them back from the Hidden notes tray
- Optional passcode lock for Hidden notes on each device
- Optional cross-device sync with email sign-in
- Local-first: notes work offline; sync starts only when you sign in
- Deletions sync too, with undo on the device where you deleted
- Hidden notes passcode stays device-local and is not synced
- Mobile-first layout, light and dark themes
- Installable to your home screen (iPhone and Android)
- Works offline after the first load
- Local handwriting font, no external requests

## Try it on this computer

You need Node.js for the included zero-dependency server:

```bash
node serve.js
```

Then open <http://localhost:8080>.

To preview on your phone over the same Wi-Fi, open the network address that `serve.js` prints. This is only a quick look — the full install/offline experience needs HTTPS.

## Install on your phone

Stickies is already published at the live link above — open it on your phone and follow the install steps below. To publish your own copy instead, host this folder on any static HTTPS host (GitHub Pages, Netlify, Cloudflare Pages, Vercel, etc.). GitHub Pages is free and works well:

1. Create a new **public** GitHub repository called `stickies`.
2. Upload these files to the repository's root.
3. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then **main** and **/ (root)**, and save.
4. After a minute, open `https://YOUR-USERNAME.github.io/stickies/` on your phone.
5. Install it:
   - **iPhone (Safari):** Share button → **Add to Home Screen**.
   - **Android (Chrome):** ⋮ menu → **Add to Home screen** (or **Install app**).

It will appear with the yellow sticky-note icon, open without browser chrome, and keep working offline.

### Deploy from the command line

```bash
cd sticky-notes
git init
git add .
git commit -m "Add Stickies"
gh auth login
gh repo create stickies --public --source=. --push
```

Then enable GitHub Pages in the repo's **Settings → Pages** (choose branch `main`, folder `/ (root)`).

## Sync across devices

Sync is optional. Without it, notes stay on the device where you write them.

1. On the first device, tap the **cloud icon** in the header and choose **Create account**.
2. Use an email and a password with at least 8 characters.
3. On your other device, open Stickies, tap the cloud icon, and **Sign in** with the same email and password.
4. Notes from both devices merge. New edits and deletions sync automatically when online.

The email is only used as your account name. This project has email confirmation turned off, so there is no confirmation email or code. Use a password you will remember — the app does not have a password-reset screen yet.

The first-run welcome note is local-only. It disappears once your account has real notes, so it is not duplicated on every device.

## Share and hide notes

- Every note has **Share**, **Hide**, and **Delete** buttons in its top-right corner.
- **Share** opens your phone's or computer's share sheet, so you can send the note through WhatsApp, email, messages, or any other app. If the browser has no share sheet, Stickies shows a small share dialog with **WhatsApp**, **Email**, and **Copy text** instead. In the floating Android app, Share opens Android's share sheet.
- **Hide** tucks a note away from the main board. The **Hidden notes** bar at the top shows how many notes are hidden; tap it to preview them and **Unhide** any note. Right after hiding, **Undo** in the toast brings the note back too.
- Hiding is local to each device. The note itself (text and color) still syncs as usual, but whether it is hidden is not uploaded, so a note hidden on one device can still be visible on another.
- **Lock Hidden notes with a passcode.** Open **Hidden notes** and tap **Set a passcode**, then choose a 4–8 digit code and confirm it. After that, opening Hidden notes asks for the code; it locks again every time the dialog closes, the page is reloaded, or the app goes to the background. You can **Change passcode** or **Remove passcode** from the unlocked Hidden notes list.
- The passcode is stored only on this device as a salted PBKDF2 hash (not plain text) and is never synced or uploaded. There is no way to reset it from the app — if you forget it, you can only get back into Hidden notes by clearing Stickies' site data, which also removes local notes unless they are synced.
- The passcode gates the Hidden notes list in the app. It does not encrypt the notes themselves — the text stays in local storage and sync so the rest of the app keeps working. With the passcode on, the Hidden notes bar stays visible with a lock icon so you can open it even when no notes are hidden.

## Where your notes live

**Without signing in:** notes are stored in your browser's `localStorage` on that device. They are not uploaded anywhere. Clearing site data, resetting the phone, or uninstalling the browser removes them.

**With sync:** notes are still saved locally first, and also stored in your private Supabase account. Row-level security means only your signed-in account can read or write its notes. The public anon key in `config.js` cannot read other accounts.

- Offline edits wait on the device and sync when you reconnect.
- Deleting a note leaves a small tombstone so the deletion reaches your other devices.
- On a new phone, install or open Stickies, sign in, and your notes download.
- Signing out stops syncing but keeps the local copy on that device.
- Clearing site data or uninstalling removes the local copy; signing in again restores it from your account.
- Free Supabase projects can pause after a period of inactivity (currently about a week). The notes are kept — restore the project in the Supabase dashboard to resume sync.

## Sync setup (for your own deployment)

The checked-in `config.js` points at the project used by the live app. To use your own Supabase project:

1. Create a free project at <https://supabase.com>.
2. Open the SQL editor and run [`supabase/schema.sql`](supabase/schema.sql).
3. In **Authentication → URL Configuration**, set the Site URL to your deployed URL and add any local/preview origins.
4. In **Authentication → Providers → Email**, turn off **Confirm email** (or keep it on and confirm each account once).
5. Copy the **Project URL** and the **anon public** key from **Settings → API** into `config.js`.
6. Bump `CACHE_NAME` in `sw.js` after changing `config.js`, then redeploy.

Never put the `service_role` key in `config.js` or any file served to the browser.

### How the sync works

- Each note has an `updatedAt` timestamp; the newest version wins. Deletes are tombstones with a timestamp, so they propagate and can be undone.
- `sync.js` signs in, refreshes sessions, pulls, merges, and pushes after edits, on reconnect, on focus, and periodically while open.
- `sync_notes()` in `supabase/schema.sql` performs the server-side last-write-wins write. It is the only write path; the table is select-only for signed-in users.
- The welcome note is marked `seed` and is never uploaded.

## Customize

- **Colors:** edit the `COLORS` array in `app.js`.
- **Look and feel:** edit `styles.css`.
- **Welcome note:** edit `seedNote()` in `app.js`.
- **Icons:** replace the PNGs in `icons/` (the SVGs are the sources).
- **App name:** update `index.html` and `manifest.webmanifest`.
- **Sync project:** edit `config.js` (see the setup section above).

After changing deployed files, the service worker refreshes them in the background. If you make a big change and want to force a fresh cache, bump `CACHE_NAME` in `sw.js`.

## Files

```
index.html            App shell
styles.css            All styles
app.js                Notes, autosave, undo, share, hide, interactions
config.js             Supabase URL + public anon key
sync-core.js          Local/remote merge logic
sync.js               Sign-in and background sync
serve.js              Tiny local preview server
manifest.webmanifest  PWA metadata
sw.js                 Offline cache
supabase/schema.sql   Database table, RLS, and sync function
icons/                App icons and favicon
fonts/                Caveat handwriting font + OFL license
```

## License

The app code is free to use and modify. The Caveat font is licensed under the SIL Open Font License; see `fonts/OFL.txt`.
