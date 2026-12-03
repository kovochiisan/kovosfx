<div align="center">

# ⚡ KOVOSFX — Sound Effects for Premiere Pro

[![Adobe Premiere Pro](https://img.shields.io/badge/Adobe-Premiere_Pro-9999FF?style=for-the-badge&logo=adobepremierepro&logoColor=white)](https://www.adobe.com/products/premiere.html)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
![CEP](https://img.shields.io/badge/Adobe-CEP-FF0000?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Prototype-A3E635?style=for-the-badge)

_Browse. Preview. Insert. Edit faster._

**A local sound effects manager built for video editors.**

</div>

---

## 🚀 About the Project

KOVOSFX is a custom Adobe Premiere Pro extension designed to
streamline the sound design and video editing workflow.

Built using Adobe's Common Extensibility Platform (CEP), it
allows editors to browse, organize, search, preview, and insert
sound effects directly within Premiere Pro without constantly
switching between external folders and applications.

Featuring a modern dark interface with lime-green accents,
KOVOSFX is designed for a fast, intuitive, and distraction-free
editing experience.

---

## ✨ Features

- **Local Sound Library:** Browse sound effects directly from
  your selected local folder.
- **Instant Search:** Quickly find sound effects by filename.
- **Category Filtering:** Organize and filter sounds based on
  their subfolder categories.
- **Audio Preview:** Listen to sound effects before adding
  them to your project.
- **Favorites:** Save frequently used sound effects for
  quicker access.
- **Timeline Integration:** Designed to insert selected sound
  effects at the current Premiere Pro playhead.
- **Modern Interface:** Clean dark UI with signature
  lime-green accents.
- **Offline Workflow:** Access your local sound library
  without cloud storage or internet connectivity.

---

## 🛠️ Built With

- **Extension Platform:** Adobe CEP
- **Frontend:** HTML5, CSS3 & JavaScript
- **Host Scripting:** Adobe ExtendScript (JSX)
- **Host Communication:** CSInterface.js
- **Local File Access:** Node.js
- **Target Application:** Adobe Premiere Pro

---

## 📁 Project Structure

```text
KOVOSFX/
├── CSXS/
│   └── manifest.xml
├── client/
│   ├── CSInterface.js
│   ├── index.html
│   ├── main.js
│   └── styles.css
├── host/
│   └── host.jsx
└── README.md
```

- **CSXS:** Extension configuration and host compatibility.
- **Client:** User interface, sound library management,
  search, filtering, favorites, and audio preview.
- **Host:** Premiere Pro integration and timeline operations.

---

## 📦 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/kovochiisan/kovosfx.git
```

### 2. Install the Extension

Close Adobe Premiere Pro and copy the entire `KOVOSFX`
folder into the following directory:

```text
%APPDATA%\Adobe\CEP\extensions\
```

The final directory should be:

```text
%APPDATA%\Adobe\CEP\extensions\KOVOSFX
```

### 3. Enable CEP Debug Mode

Open the Windows Registry Editor and navigate to:

```text
HKEY_CURRENT_USER\Software\Adobe\CSXS.<version>
```

Create or update the following string value:

```text
Name: PlayerDebugMode
Value: 1
```

Replace `<version>` with the CEP runtime version supported
by your Premiere Pro installation.

### 4. Launch KOVOSFX

Open Adobe Premiere Pro and navigate to:

**Window > Extensions (Legacy) > KOVOSFX**

Select your local sound effects folder to start browsing
your library.

---

## 🎬 Designed For

- Video Editors
- Filmmakers
- Content Creators
- Sound Designers
- Short-Form Video Editors
- YouTube Video Editors

---

## 🔒 Privacy & Local Workflow

KOVOSFX is designed to work entirely with local sound files.

- No cloud uploads.
- No external sound file storage.
- No account registration required.
- No internet connection required for library browsing.

Your sound effects remain on your own computer.

---

## 🚧 Development Status

KOVOSFX is currently an experimental prototype under development.

- Timeline insertion currently targets audio track A1.
- An active Premiere Pro sequence is required for insertion.
- Audio preview and timeline integration require further
  testing inside Premiere Pro.
- Compatibility depends on the installed Premiere Pro
  version and its CEP runtime.
- CEP is a legacy extension platform. Future development
  may explore migration to Adobe UXP.

---

## 🗺️ Roadmap

- [ ] Audio waveform visualization
- [ ] Adjustable audio preview volume
- [ ] Recent sound effects history
- [ ] Custom sound collections
- [ ] Multiple sound library folders
- [ ] Audio track selection
- [ ] Drag-and-drop timeline integration
- [ ] Enhanced search and filtering
- [ ] Extension installer
- [ ] Explore Adobe UXP migration

---

## 👨‍💻 Developer

**Seth Kovo I. Gonzales**

IT Graduate • Magna Cum Laude • Developer & Video Editor

[![GitHub](https://img.shields.io/badge/GitHub-kovochiisan-181717?style=for-the-badge&logo=github)](https://github.com/kovochiisan)
[![Portfolio](https://img.shields.io/badge/Portfolio-Visit_Website-A3E635?style=for-the-badge&logo=vercel&logoColor=black)](https://kovochiisan.vercel.app)

---

<div align="center">

**KOVOSFX**

_Built by an editor, for editors._

Made with passion for faster creative workflows.

⭐ Star this repository if you find this project useful!

</div>
