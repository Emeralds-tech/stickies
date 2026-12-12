# Stickies

**Live app:** <https://emeralds-tech.github.io/stickies/>

A pocket-sized sticky-note app for your phone. Tap the **+**, write, pick a color — it saves automatically on your device. No account, no sync, no tracking.

Built as a tiny installable web app (PWA), so it opens full-screen from your home screen and works offline.

![Stickies on a phone](screenshots/mobile.png)

## Features

- Unlimited sticky notes with six paper colors
- Autosave to your device, with delete + undo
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

## Where your notes live

Notes are stored in your browser's `localStorage` on the device where you use the app.

- They are **not** uploaded anywhere and do **not** sync between devices.
- Clearing the browser's site data, resetting the phone, or uninstalling the browser removes them.
- For the safest home on iOS, install the app to your home screen and leave it there.
- To use it on a second device, open the site there too — each device gets its own notes.

## Customize

- **Colors:** edit the `COLORS` array in `app.js`.
- **Look and feel:** edit `styles.css`.
- **Welcome note:** edit `seedNote()` in `app.js`.
- **Icons:** replace the PNGs in `icons/` (the SVGs are the sources).
- **App name:** update `index.html` and `manifest.webmanifest`.

After changing deployed files, the service worker refreshes them in the background. If you make a big change and want to force a fresh cache, bump `CACHE_NAME` in `sw.js`.

## Files

```
index.html            App shell
styles.css            All styles
app.js                Notes, autosave, undo, interactions
serve.js              Tiny local preview server
manifest.webmanifest  PWA metadata
sw.js                 Offline cache
icons/                App icons and favicon
fonts/                Caveat handwriting font + OFL license
```

## License

The app code is free to use and modify. The Caveat font is licensed under the SIL Open Font License; see `fonts/OFL.txt`.
