<div align="center">

# ⚡ KOVOSFX — Sound Effects for Premiere Pro

[![Premiere Pro](https://img.shields.io/badge/Premiere_Pro-Adobe-9999FF?style=for-the-badge&logo=adobepremierepro&logoColor=white)](https://www.adobe.com/products/premiere.html)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-38B2AC?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-Waveforms-007808?style=for-the-badge&logo=ffmpeg&logoColor=white)](https://ffmpeg.org/)
[![Node.js](https://img.shields.io/badge/Node.js-CEP_Runtime-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
![Adobe CEP](https://img.shields.io/badge/Adobe-CEP-FF0000?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-In_Development-B7F36B?style=for-the-badge)

*Browse. Preview. Insert. Edit faster.*

A local sound effects library built by an editor, for editors.

</div>

---

## 🚀 About the Project

KOVOSFX is a custom Adobe Premiere Pro extension designed to streamline sound design and video editing. Built with React and Adobe CEP, it brings a local sound effects library directly into the editing workspace, allowing editors to find, audition, favorite, and place sounds without constantly switching between applications.

The panel features a compact dark interface with red accents, FFmpeg-generated waveforms, automatic library updates, and playhead-based timeline placement with audio overlap detection.

---

## ✨ Features

- **Local Sound Library:** Recursively index audio files from a selected folder and group them by top-level subfolder.
- **Custom Folder Picker:** Browse drives and folders directly inside Premiere, navigate using breadcrumbs, filter subfolders, paste a path, and reopen recent library folders. The picker shows direct audio file and subfolder counts; indexing includes nested folders.
- **Search & Filtering:** Find sounds by name, filename, or category using multiple search terms, with a dedicated favorites filter.
- **Large Library Browsing:** Continuous scrolling with virtualized, category-grouped rows. Only the visible rows plus a small buffer (and a focused row when needed) are mounted, with one, two or three columns based on panel width.
- **Automatic Refresh:** Detect filesystem changes and periodically rescan the library every 30 seconds as a fallback; manual refresh is also available.
- **Persistent Preferences:** Remember the selected library folder and favorite sounds across panel sessions using local storage.
- **Instant Auditioning:** Preview a sound by hovering over its card or using the playback button. Set a persistent preview volume, disable hover playback, stop the current preview from the footer, and seek within the waveform of the playing sound.
- **Audio Waveforms:** Generate waveform images with FFmpeg as cards approach the viewport, with a maximum of three concurrent waveform jobs and animated playback progress.
- **Waveform Caching:** Store waveform images and metadata locally in the system temporary directory. Idle maintenance checks every 30 seconds and trims older entries to a target of 64 MiB or 3,000 entries, whichever is reached first. Settings includes a cache size estimate and a Clear cache button. In-flight and queued jobs defer maintenance; limits are not hard realtime quotas.
- **Duration Labels:** Show estimated duration on loaded waveform cards using FFmpeg metadata, or the HTML audio duration when the sound is previewed. No separate process is launched to obtain the duration. Unsupported or unknown durations remain blank.
- **Timeline Integration:** Double-click a sound card or use its dedicated + button to attempt placement at the current Premiere Pro playhead.
- **Automatic Track Selection:** Find the first eligible audio track with no overlapping clips or transitions for the intended sound duration, skipping muted tracks and locked tracks when the host exposes the lock state. Verify placement before reporting success.
- **Project Organization:** Automatically create a `KOVOSFX` bin, reuse existing imported media without moving it from its original project bin.
- **Compact Interface:** Display filenames, file sizes, category counts, and library status in a responsive dark panel.

---

## 🛠️ Built With

- **Frontend:** [React](https://react.dev/) 19 & JavaScript
- **Build Tool:** [Vite](https://vite.dev/) 8
- **Styling:** Tailwind CSS 3 & custom CSS
- **Icons:** Lucide React
- **Audio Preview:** HTML Audio API
- **Waveform Generation:** FFmpeg (`showwavespic` filter)
- **Local Filesystem:** Node.js APIs provided by CEP
- **Host Integration:** Adobe CEP, CSInterface & ExtendScript (JSX)
- **Target Application:** Adobe Premiere Pro with a compatible legacy CEP runtime

---

## 📁 Project Structure

```text
KOVOSFX/
├── CSXS/
│   └── manifest.xml          # CEP configuration and entry points
├── client/
│   ├── dist/                 # Active production panel loaded by Premiere
│   │   ├── assets/           # Generated JavaScript and CSS bundles
│   │   ├── CSInterface.js
│   │   ├── favicon.svg
│   │   ├── icons.svg
│   │   └── index.html
│   ├── CSInterface.js        # Legacy panel bridge
│   ├── index.html            # Legacy panel UI
│   ├── main.js               # Legacy vanilla JavaScript
│   └── styles.css            # Legacy styles
├── frontend/
│   ├── public/               # Static assets and Adobe bridge
│   ├── src/
│   │   ├── App.jsx            # Library, preview, waveform and UI logic
│   │   ├── App.css            # Panel styles
│   │   ├── index.css          # Global styles and Tailwind directives
│   │   └── main.jsx           # React entry point
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── postcss.config.js
├── host/
│   └── host.jsx               # Premiere project and timeline operations
├── tests/                    # Smoke and UI helper tests
├── installer/                # Windows package builder and installer scripts
└── README.md
```

> The CEP manifest loads `client/dist/index.html`. Make frontend changes in `frontend/src/` and rebuild rather than editing the generated bundle or the legacy panel files.

---

## 📦 Getting Started

### Requirements

- Windows and Adobe Premiere Pro with CEP 11 or newer (declared minimum; not runtime-certified).
- A local folder of sound effects.
- FFmpeg for waveform generation; configure it in the panel Settings or add it to PATH.
- Node.js 22.13+ (22.x) or a compatible newer release (24+) and npm for frontend development. This is separate from the Node.js runtime embedded in CEP.

### 1. Clone the repository

```bash
git clone https://github.com/kovochiisan/kovosfx.git
cd kovosfx
```

### 2. Configure FFmpeg

Install [FFmpeg](https://ffmpeg.org/download.html). After building and opening the panel, use **Settings** to enter the full path to `ffmpeg.exe`, test it, and save it. Leave the field blank to use automatic detection (the previous local installation path if present, otherwise `ffmpeg` on PATH). The setting is saved locally.

If FFmpeg is unavailable, waveform generation may fail, but library browsing and supported audio previews do not depend on it.

### 3. Install dependencies and build

```bash
cd frontend
npm ci
npm run build
```

Vite writes the production panel to `../client/dist/`. Rebuild after applying source updates; the previously committed bundle does not contain these changes. FFmpeg settings can be changed without rebuilding once the new panel is loaded.

### 4. Install the CEP extension

Close Premiere Pro. Copy the complete project folder into the current user's CEP extensions directory, ensuring the extension manifest is at:

```text
%APPDATA%\Adobe\CEP\extensions\KOVOSFX\CSXS\manifest.xml
```

If working directly in that installed project folder, no additional copy is needed after rebuilding.

### Optional: Build a distributable Windows installer

From the project root on Windows, after installing the frontend dependencies:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\installer\Build-Installer.ps1
```

The script rebuilds the panel, runs both test suites and creates `KOVOSFX_Windows_Installer.zip` on your Desktop (or pass `-OutputDirectory` to choose another location). It packages only the runtime files and installer, not the development dependencies or source tree. Recipients extract the ZIP and run `Install-KOVOSFX.cmd` after inspecting the source and closing Premiere. The per-user installer backs up existing runtime files and preserves the frontend and `.git` directory. It does not change the registry, bundle FFmpeg, or require npm on the recipient's PC. The Windows installer scripts have not been tested on Windows here. This is an unsigned development package, not a signed marketplace release.

### 5. Enable unsigned CEP extensions for development

Open Windows Registry Editor and locate the `CSXS.<version>` key matching the CEP runtime actually installed with Premiere Pro:

```text
HKEY_CURRENT_USER\Software\Adobe\CSXS.<version>
```

Create a string value (`REG_SZ`) named `PlayerDebugMode` and set its value to `1`. This is a development-only setting for unsigned CEP extensions; use only the matching runtime key.

### 6. Open KOVOSFX

Restart Premiere Pro and navigate to **Window > Extensions (Legacy) > KovoSFX**. Menu wording and availability depend on the installed Premiere version.

---

## 🎧 How to Use

1. Click **Choose folder** or **Change** to open the in-panel picker. Browse drives, navigate via breadcrumbs, search subfolders or select a recent library. Click **Use folder** to index it recursively.
2. Search for a sound or filter by category or favorites.
3. Hover over a sound card or click Play to audition it. While playing, seek using the waveform; adjust preview volume or hover behavior in **Settings**.
4. Click the heart icon to save a favorite.
5. Open an active Premiere sequence and position the playhead.
6. Double-click the sound card or click its **+** button to attempt placement on the first available audio track.

The host script checks the intended insertion interval for overlapping clips and uses `overwriteClip()` to avoid intentional ripple edits. If no suitable track is found, add a compatible audio track and try again. Always verify placement in a test sequence before using it on important projects.

### Recognized audio extensions

`WAV` · `MP3` · `M4A` · `AAC` · `AIFF` · `AIF` · `OGG` · `WMA` · `OPUS`

Recognition by the library does not guarantee playback, FFmpeg decoding, or Premiere import support for every file or codec.

---

## 💻 Development

From the `frontend/` directory:

```bash
npm run dev      # Browser-based UI development
npm run build    # Generate the CEP production panel
npm run lint     # Run ESLint
npm run preview  # Preview the production build
```

The regular browser preview does not provide the CEP filesystem or Premiere host APIs. Test local library access, audio preview, and timeline operations inside Premiere Pro. Reload the panel or restart Premiere after rebuilding.

---

## 🔒 Privacy & Local Workflow

KOVOSFX is designed for local sound libraries. The active application does not implement cloud uploads, remote audio storage, or account registration. The selected folder path, up to six recent library paths, FFmpeg executable preference, preview volume, hover preference, and favorites are stored in local storage. Generated waveform images and cache metadata are saved under the system temporary directory in `kovosfx-waveforms/`.

---

## 🚧 Compatibility & Development Status

KOVOSFX is an experimental, unsigned CEP extension. The manifest now declares CEP 11.0 or newer, and Vite targets Chrome 88. This is a provisional target, not a verified compatibility range. The build and embedded runtime must still be tested in Premiere. Premiere Pro support depends on the installed version. CEP is a legacy platform.

- Waveform generation is lazy and limited to three concurrent processes, and results use virtualized scrolling. Unstarted waveform requests are skipped when no mounted card needs them. Cache maintenance runs when idle; usage can temporarily exceed the 64 MiB / 3,000-entry targets while work is pending. Clearing the cache removes generated files, not sounds; already displayed waveforms stay visible until remounted. Older metadata lacking duration is regenerated as needed.
- The audio preview cache retains at most eight audio objects. Folder indexing is asynchronous.
- Timeline placement has additional overlap and verification checks. Lock state may not be exposed in every host, and track channel compatibility, source duration and overwrite time units still require real Premiere testing. Test on a disposable sequence before editing important projects.
- The numeric seconds convention from the original host script is retained. If placement cannot be verified, inspect the timeline before retrying; no automatic retry or rollback is performed.
- A Windows ZIP installer builder is included. Windows setup, the new frontend build, and actual Premiere behavior still need verification. No signed installer or verified cross-platform release is included.

---

## 🧪 Smoke Tests

Run from the extension root with Node.js:

```bash
node tests/smoke.cjs
node tests/ui-helpers.cjs
```

The tests exercise local scanning, URL encoding, waveform concurrency, cache behavior (requires FFmpeg on PATH), and mocked Premiere track selection and placement checks. The UI helper tests cover folder breadcrumbs, search matching, preview volume limits, saved recent libraries, virtual row geometry, responsive column breakpoints and duration formatting. The smoke suite also checks cache eviction, clearing, queue cancellation and FFmpeg-derived duration. Neither suite tests live React rendering or actual Premiere host behavior.

---

## 👨‍💻 Developer

**Seth Kovo I. Gonzales**

Developer & Video Editor

[![GitHub](https://img.shields.io/badge/GitHub-kovochiisan-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/kovochiisan)
[![Portfolio](https://img.shields.io/badge/Portfolio-Visit_Website-B7F36B?style=for-the-badge&logo=vercel&logoColor=black)](https://kovochiisan.vercel.app)

---

<div align="center">

**KOVOSFX**

*Built for faster, more intuitive creative workflows.*

</div>
