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

The panel features a compact dark interface with lime-green accents, FFmpeg-generated waveforms, automatic library updates, and playhead-based timeline placement with audio overlap detection.

---

## ✨ Features

- **Local Sound Library:** Recursively index audio files from a selected folder and group them by top-level subfolder.
- **Search & Filtering:** Find sounds by name, filename, or category, with a dedicated favorites filter.
- **Automatic Refresh:** Detect filesystem changes and periodically rescan the library every five seconds; manual refresh is also available.
- **Persistent Preferences:** Remember the selected library folder and favorite sounds across panel sessions using local storage.
- **Instant Auditioning:** Preview a sound by hovering over its card or using the playback button; stop preview with the same button.
- **Audio Waveforms:** Generate waveform images with FFmpeg and display animated playback progress.
- **Waveform Caching:** Store generated waveform images and metadata locally in the system temporary directory.
- **Timeline Integration:** Double-click a sound card to attempt placement at the current Premiere Pro playhead.
- **Automatic Track Selection:** Find the first audio track with no overlapping clips for the intended sound duration; report an error when none is available.
- **Project Organization:** Automatically create a `KOVOSFX` bin, reuse imported media, and move matching project items into the bin when necessary.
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
└── README.md
```

> The CEP manifest loads `client/dist/index.html`. Make frontend changes in `frontend/src/` and rebuild rather than editing the generated bundle or the legacy panel files.

---

## 📦 Getting Started

### Requirements

- Windows and Adobe Premiere Pro with legacy CEP extension support.
- A local folder of sound effects.
- FFmpeg for waveform generation. The current implementation uses a fixed executable path; configure it as described below.
- Node.js 22.13+ (22.x) or a compatible newer release (24+) and npm for frontend development. This is separate from the Node.js runtime embedded in CEP.

### 1. Clone the repository

```bash
git clone https://github.com/kovochiisan/kovosfx.git
cd kovosfx
```

### 2. Configure FFmpeg

Install [FFmpeg](https://ffmpeg.org/download.html) and update the `FFMPEG_PATH` constant in `frontend/src/App.jsx` to point to the installed `ffmpeg.exe`.

The current default is:

```javascript
const FFMPEG_PATH = "D:\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe";
```

Waveforms will be unavailable if FFmpeg is missing from the configured location. The library and audio preview use separate functionality.

### 3. Install dependencies and build

```bash
cd frontend
npm ci
npm run build
```

Vite writes the production panel to `../client/dist/`. A prebuilt bundle is included in the repository, but rebuilding is necessary after changing the source or FFmpeg path.

### 4. Install the CEP extension

Close Premiere Pro. Copy the complete project folder into the current user's CEP extensions directory, ensuring the extension manifest is at:

```text
%APPDATA%\Adobe\CEP\extensions\KOVOSFX\CSXS\manifest.xml
```

If working directly in that installed project folder, no additional copy is needed after rebuilding.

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

1. Choose your local sound effects folder or enter the folder path manually.
2. Search for a sound or filter by category or favorites.
3. Hover over a sound card or click Play to audition it.
4. Click the heart icon to save a favorite.
5. Open an active Premiere sequence and position the playhead.
6. Double-click the sound card to attempt placement on the first available audio track.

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

KOVOSFX is designed for local sound libraries. The active application does not implement cloud uploads, remote audio storage, or account registration. The selected folder path and favorites are stored in local storage. Generated waveform images and cache metadata are saved under the system temporary directory in `kovosfx-waveforms/`.

---

## 🚧 Compatibility & Development Status

KOVOSFX is an experimental, unsigned CEP extension. The manifest declares CEP 9.0 or newer, but this is not a verified compatibility range: the modern React/Vite build and Node.js APIs may require a newer runtime and additional build adjustments. Premiere Pro support depends on the installed version. CEP is a legacy platform.

- FFmpeg currently requires a machine-specific executable path.
- Waveform generation and library scans may be resource-intensive for large collections.
- Timeline placement includes overlap detection, but locked-track handling, time argument compatibility, source duration, and insertion verification need further testing.
- Automatic bin organization may move previously imported media from existing project bins.
- No signed installer or verified cross-platform release is included.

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
