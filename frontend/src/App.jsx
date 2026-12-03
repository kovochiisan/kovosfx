import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  FolderOpen,
  Play,
  Pause,
  Heart,
  RefreshCw,
  Music2,
  AudioLines,
  Check,
  AlertCircle,
  X,
  ArrowUp,
  ChevronRight,
  HardDrive,
  Home,
  Plus,
} from "lucide-react";
import "./App.css";

const fs = window.require ? window.require("fs") : null;
const path = window.require ? window.require("path") : null;
const os = window.require ? window.require("os") : null;
const { execFile } = window.require
  ? window.require("child_process")
  : { execFile: null };

const nodeUrl = window.require ? window.require("url") : null;
const crypto = window.require ? window.require("crypto") : null;
const LEGACY_FFMPEG_PATH = "D:\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe";
const MAX_WAVEFORM_JOBS = 3;
const MAX_AUDIO_CACHE = 8;
const REFRESH_INTERVAL = 30000;
const VIRTUAL_ROW_HEIGHT = 122;
const VIRTUAL_HEADER_HEIGHT = 36;
const VIRTUAL_OVERSCAN = 4;
const CACHE_MAX_BYTES = 64 * 1024 * 1024;
const CACHE_MAX_ENTRIES = 3000;
const CACHE_CHECK_INTERVAL = 30000;

function virtualColumns(width) { return width <= 400 ? 1 : width < 850 ? 2 : 3; }

function buildVirtualRows(items, columns) {
  const groups = new Map();
  items.forEach((sound) => {
    const category = sound.category || "Sounds";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(sound);
  });
  const rows = [];
  let height = 0;
  groups.forEach((sounds, category) => {
    rows.push({ key: `heading:${category}`, top: height, height: VIRTUAL_HEADER_HEIGHT, category, total: sounds.length });
    height += VIRTUAL_HEADER_HEIGHT;
    for (let i = 0; i < sounds.length; i += columns) {
      rows.push({ key: `row:${sounds[i].path}`, top: height, height: VIRTUAL_ROW_HEIGHT, items: sounds.slice(i, i + columns) });
      height += VIRTUAL_ROW_HEIGHT;
    }
  });
  return { rows, height };
}

function visibleVirtualRows(rows, top, viewport, overscan = VIRTUAL_OVERSCAN) {
  const edge = (value) => {
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (rows[mid].top + rows[mid].height <= value) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return { start: Math.max(0, edge(top) - overscan), end: Math.min(rows.length, edge(top + Math.max(1, viewport)) + overscan + 1) };
}

function parseAudioDuration(text) {
  const match = String(text || "").match(/Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!match) return null;
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "";
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const rounded = Math.floor(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

function previewVolume(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0.8;
}

function normalizeSearch(value) {
  return String(value).toLowerCase().replace(/[_-]+/g, " ").trim().split(/\s+/).filter(Boolean);
}

function matchesSearch(sound, query) {
  const text = normalizeSearch([sound.name, sound.filename, sound.category].join(" ")).join(" ");
  return normalizeSearch(query).every((word) => text.includes(word));
}

function folderBreadcrumbs(folderPath, pathApi = path) {
  if (!folderPath || !pathApi) return [];
  const root = pathApi.parse(folderPath).root;
  if (!root) return [];
  const parts = folderPath.slice(root.length).split(pathApi.sep).filter(Boolean);
  let current = root;
  return [{ name: root, path: root }, ...parts.map((name) => {
    current = pathApi.join(current, name);
    return { name, path: current };
  })];
}

function readRecentFolders() {
  try {
    const items = JSON.parse(readSetting("kovosfx-recent-folders", "[]"));
    return Array.isArray(items) ? items.filter((item) => typeof item === "string" && item).slice(0, 6) : [];
  } catch (_) { return []; }
}

function rememberFolder(folderPath) {
  try {
    const items = [folderPath, ...readRecentFolders().filter((item) => item !== folderPath)].slice(0, 6);
    window.localStorage.setItem("kovosfx-recent-folders", JSON.stringify(items));
  } catch (_) {}
}

function readSetting(key, fallback = "") {
  try { return window.localStorage.getItem(key) || fallback; }
  catch (_) { return fallback; }
}

function ffmpegCommand(override) {
  if (override) return override;
  return fs && fs.existsSync(LEGACY_FFMPEG_PATH) ? LEGACY_FFMPEG_PATH : "ffmpeg";
}

function fsCall(method, ...args) {
  return new Promise((resolve, reject) => {
    fs[method](...args, (error, result) => error ? reject(error) : resolve(result));
  });
}
const WAVEFORM_WIDTH = 600;
const WAVEFORM_HEIGHT = 30;
const WAVEFORM_CACHE_VERSION = 3;

const AUDIO_EXTENSIONS = new Set([
  ".wav",
  ".mp3",
  ".m4a",
  ".aac",
  ".aiff",
  ".aif",
  ".ogg",
  ".wma",
  ".opus",
]);

const CACHE_ROOT =
  fs && path && os ? path.join(os.tmpdir(), "kovosfx-waveforms") : "";

function isAudioFile(filePath) {
  return AUDIO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function getFileName(filePath) {
  return path.basename(filePath, path.extname(filePath));
}

function getCategory(filePath, rootFolder) {
  const relative = path.relative(rootFolder, path.dirname(filePath));
  return relative.split(path.sep).filter(Boolean)[0] || "Sounds";
}

function ensureDirectory(directory) {
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }
}

function getWaveformCachePaths(audioPath) {
  const key = crypto.createHash("sha256").update(audioPath).digest("hex");
  const folder = path.join(CACHE_ROOT, `v${WAVEFORM_CACHE_VERSION}`);

  return {
    folder,
    png: path.join(folder, `${key}.png`),
    json: path.join(folder, `${key}.json`),
  };
}

function readWaveformCache(audioPath) {
  try {
    const cache = getWaveformCachePaths(audioPath);

    if (!fs.existsSync(cache.png) || !fs.existsSync(cache.json)) {
      return null;
    }

    const metadata = JSON.parse(fs.readFileSync(cache.json, "utf8"));
    const stats = fs.statSync(audioPath);

    if (
      metadata.version !== WAVEFORM_CACHE_VERSION ||
      metadata.modified !== stats.mtimeMs ||
      metadata.size !== stats.size ||
      !Object.prototype.hasOwnProperty.call(metadata, "duration")
    ) {
      return null;
    }

    // Touch only periodically to avoid writes on every visible-card refresh.
    const pngStats = fs.statSync(cache.png);
    if (Date.now() - pngStats.mtimeMs > 60000) {
      try { const now = new Date(); fs.utimesSync(cache.png, now, now); } catch (_) {}
    }
    return cache.png;
  } catch (error) {
    console.warn("[KOVOSFX] Could not read waveform cache:", error);
    return null;
  }
}

function generateWaveform(audioPath, command) {
  return new Promise((resolve, reject) => {
    if (!fs || !path || !execFile) {
      reject(new Error("Filesystem access is unavailable."));
      return;
    }

    const cached = readWaveformCache(audioPath);

    if (cached) {
      resolve(cached);
      return;
    }


    let stats;
    let cache;

    try {
      stats = fs.statSync(audioPath);
      ensureDirectory(CACHE_ROOT);
      cache = getWaveformCachePaths(audioPath);
      ensureDirectory(cache.folder);
    } catch (error) {
      reject(error);
      return;
    }

    const nonce = crypto.randomBytes(8).toString("hex");
    const tempPng = `${cache.png}.${nonce}.tmp.png`;
    const tempJson = `${cache.json}.${nonce}.tmp`;

    const args = [
      "-hide_banner",
      "-loglevel",
      "info",
      "-nostats",
      "-y",
      "-i",
      audioPath,
      "-filter_complex",
      `aformat=channel_layouts=mono,showwavespic=s=${WAVEFORM_WIDTH}x${WAVEFORM_HEIGHT}:colors=0x92929f`,
      "-frames:v",
      "1",
      tempPng,
    ];

    execFile(
      command,
      args,
      { windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          try {
            if (fs.existsSync(tempPng)) fs.unlinkSync(tempPng);
          } catch (_) {}

          reject(
            new Error(
              stderr?.trim() || error.message || "Could not generate waveform.",
            ),
          );
          return;
        }

        try {
          if (!fs.existsSync(tempPng)) {
            throw new Error("FFmpeg did not create a waveform image.");
          }

          const latest = fs.statSync(audioPath);
          if (latest.mtimeMs !== stats.mtimeMs || latest.size !== stats.size) {
            throw new Error("Audio changed while its waveform was being generated.");
          }
          fs.writeFileSync(
            tempJson,
            JSON.stringify({
              version: WAVEFORM_CACHE_VERSION,
              modified: stats.mtimeMs,
              size: stats.size,
              duration: parseAudioDuration(stderr),
            }),
          );

          if (fs.existsSync(cache.png)) fs.unlinkSync(cache.png);
          if (fs.existsSync(cache.json)) fs.unlinkSync(cache.json);

          fs.renameSync(tempPng, cache.png);
          fs.renameSync(tempJson, cache.json);

          resolve(cache.png);
        } catch (cacheError) {
          [tempPng, tempJson].forEach((file) => { try { fs.unlinkSync(file); } catch (_) {} });
          reject(cacheError);
        }
      },
    );
  });
}

// Only manage our own cache filenames, never the selected audio library.
async function maintainWaveformCache({ clear = false, maxBytes = CACHE_MAX_BYTES, maxEntries = CACHE_MAX_ENTRIES } = {}) {
  if (!fs || !CACHE_ROOT) return { bytes: 0, entries: 0, removed: 0 };
  const folder = path.join(CACHE_ROOT, `v${WAVEFORM_CACHE_VERSION}`);
  for (const directory of [CACHE_ROOT, folder]) {
    try { const st = await fsCall("lstat", directory); if (!st.isDirectory() || st.isSymbolicLink()) throw new Error("Unsafe waveform cache location."); }
    catch (err) { if (err.code === "ENOENT") return { bytes: 0, entries: 0, removed: 0 }; throw err; }
  }
  const names = await fsCall("readdir", folder);
  const entries = new Map();
  for (const name of names) {
    const match = name.match(/^([a-f0-9]{64})\.(png|json)$/);
    const temp = /^[a-f0-9]{64}\.(?:png\.[a-f0-9]{16}\.tmp\.png|json\.[a-f0-9]{16}\.tmp)$/.test(name);
    if (!match && !temp) continue;
    const file = path.join(folder, name);
    let stats;
    try { stats = await fsCall("lstat", file); } catch (err) { if (err.code === "ENOENT") continue; throw err; }
    if (!stats.isFile() || stats.isSymbolicLink()) continue;
    if (temp) {
      if (Date.now() - stats.mtimeMs > 3600000) { try { await fsCall("unlink", file); } catch (err) { if (err.code !== "ENOENT") throw err; } }
      continue;
    }
    const item = entries.get(match[1]) || { files: [], bytes: 0, lastUsed: 0 };
    item.files.push({ file, size: stats.size }); item.bytes += stats.size;
    item.lastUsed = Math.max(item.lastUsed, stats.mtimeMs); entries.set(match[1], item);
  }
  const ordered = Array.from(entries.values()).sort((a, b) => a.lastUsed - b.lastUsed);
  let bytes = ordered.reduce((n, entry) => n + entry.bytes, 0), count = ordered.length, removed = 0;
  for (const entry of ordered) {
    if (!clear && bytes <= maxBytes && count <= maxEntries && entry.files.length === 2) continue;
    let deleted = 0;
    for (const item of entry.files) {
      try { await fsCall("unlink", item.file); deleted++; bytes -= item.size; }
      catch (err) { if (err.code === "ENOENT") { deleted++; bytes -= item.size; } else throw err; }
    }
    if (deleted === entry.files.length) { count--; removed++; }
  }
  return { bytes, entries: count, removed };
}

function cachedWaveformDisplay(audioPath, pngPath) {
  const meta = JSON.parse(fs.readFileSync(getWaveformCachePaths(audioPath).json, "utf8"));
  return { url: `data:image/png;base64,${fs.readFileSync(pngPath).toString("base64")}`, duration: meta.duration };
}

const waveformJobs = new Map();
const waveformQueue = [];
let runningWaveforms = 0;
let cacheMaintenance = false;

async function runCacheMaintenance(clear = false) {
  if (cacheMaintenance || runningWaveforms || waveformQueue.length) return null;
  cacheMaintenance = true;
  try { return await maintainWaveformCache({ clear }); }
  finally { cacheMaintenance = false; drainWaveforms(); }
}

function drainWaveforms() {
  if (cacheMaintenance) return;
  while (runningWaveforms < MAX_WAVEFORM_JOBS && waveformQueue.length) {
    const task = waveformQueue.shift();
    if (!task.consumers.some((isCurrent) => isCurrent())) { task.reject(new Error("Waveform request cancelled.")); continue; }
    runningWaveforms++;
    generateWaveform(task.audioPath, task.command)
      .then(task.resolve, task.reject)
      .finally(() => { runningWaveforms--; drainWaveforms(); });
  }
}

function getOrCreateWaveformJob(audioPath, command, modified, size, isCurrent = () => true) {
  const cached = !cacheMaintenance && readWaveformCache(audioPath);
  if (cached) return Promise.resolve(cached);
  const key = JSON.stringify([audioPath, command, modified, size]);
  const existing = waveformJobs.get(key);
  if (existing) { existing.consumers.push(isCurrent); return existing.job; }
  const consumers = [isCurrent];
  const job = new Promise((resolve, reject) => {
    waveformQueue.push({ audioPath, command, resolve, reject, consumers });
  }).finally(() => waveformJobs.delete(key));
  waveformJobs.set(key, { job, consumers });
  drainWaveforms();
  return job;
}

async function scanAudioFolder(folderPath, isCurrent = () => true) {
  const results = [];
  const pending = [folderPath];
  while (pending.length && isCurrent()) {
    const directory = pending.pop();
    let entries;
    try {
      entries = await fsCall("readdir", directory, { withFileTypes: true });
    } catch (error) {
      if (directory === folderPath) throw error;
      console.warn("[KOVOSFX] Could not read folder:", directory, error);
      continue;
    }
    for (const entry of entries) {
      if (!isCurrent()) return [];
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) pending.push(fullPath);
      else if (entry.isFile() && isAudioFile(fullPath)) {
        try {
          const stats = await fsCall("stat", fullPath);
          results.push({ path: fullPath, name: getFileName(fullPath),
            filename: entry.name, category: getCategory(fullPath, folderPath),
            size: stats.size, modified: stats.mtimeMs });
        } catch (error) {
          console.warn("[KOVOSFX] Could not inspect file:", fullPath, error);
        }
      }
    }
  }
  return results.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.path.localeCompare(b.path));
}

function librarySignature(items) {
  return JSON.stringify(items.map(({ path, size, modified }) => [path, size, modified]));
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toFileUrl(filePath) {
  if (nodeUrl && nodeUrl.pathToFileURL) return nodeUrl.pathToFileURL(filePath).href;
  return `file:///${filePath.replace(/\\/g, "/").replace(/^\/+/, "").split("/").map((part, i) => i === 0 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)).join("/")}`;
}

function SoundWaveform({ sound, active, audio, command }) {
  const containerRef = useRef(null);
  const playedRef = useRef(null);
  const playheadRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [waveformUrl, setWaveformUrl] = useState("");
  const [duration, setDuration] = useState(null);
  const seekRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "120px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const shouldLoad = visible;

  useEffect(() => {
    let cancelled = false;

    setWaveformUrl("");
    setDuration(null);
    setFailed(false);

    if (!shouldLoad || !fs || !path || !sound?.path) return undefined;

    getOrCreateWaveformJob(sound.path, command, sound.modified, sound.size, () => !cancelled)
      .then((pngPath) => {
        if (!cancelled) {
          const display = cachedWaveformDisplay(sound.path, pngPath);
          setWaveformUrl(display.url);
          setDuration(display.duration);
        }
      })
      .catch((error) => {
        if (cancelled) return;

        console.warn(
          "[KOVOSFX] Waveform generation failed:",
          sound.path,
          error,
        );

        setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, sound?.path, sound?.modified, sound?.size, command]);

  useEffect(() => {
    const container = containerRef.current;
    const played = playedRef.current;
    const playhead = playheadRef.current;

    if (!container || !played || !playhead) return undefined;

    let rafId = null;
    let cancelled = false;

    const resetProgress = () => {
      played.style.clipPath = "inset(0 100% 0 0)";
      playhead.style.transform = "translate3d(0, 0, 0)";
      playhead.style.opacity = "0";
      if (seekRef.current) seekRef.current.value = "0";
    };

    const update = () => {
      if (cancelled) return;

      const duration = audio?.duration;
      const currentTime = audio?.currentTime;

      let amount = 0;

      if (
        active &&
        audio &&
        Number.isFinite(duration) &&
        duration > 0 &&
        Number.isFinite(currentTime)
      ) {
        amount = Math.max(0, Math.min(1, currentTime / duration));
      }

      const width = container.clientWidth;

      played.style.clipPath = `inset(0 ${(1 - amount) * 100}% 0 0)`;
      playhead.style.transform = `translate3d(${amount * width}px, 0, 0)`;
      playhead.style.opacity = active ? "1" : "0";
      if (seekRef.current) seekRef.current.value = String(Math.round(amount * 1000));

    };

    const tick = () => {
      rafId = null;
      if (cancelled) return;
      update();
      if (active && audio && !audio.paused && !audio.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const stopAnimation = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startAnimation = () => {
      stopAnimation();

      if (active && audio) {
        update();
        if (!audio.paused && !audio.ended) rafId = requestAnimationFrame(tick);
      } else {
        resetProgress();
      }
    };

    const handlePause = () => {
      stopAnimation();

      if (!audio || audio.ended) {
        resetProgress();
      } else if (active) {
        update();
      }
    };

    if (active && audio) {
      audio.addEventListener("playing", startAnimation);
      audio.addEventListener("pause", handlePause);
      audio.addEventListener("ended", handlePause);
      audio.addEventListener("seeked", startAnimation);
      audio.addEventListener("loadedmetadata", startAnimation);
      audio.addEventListener("timeupdate", update);

      if (!audio.paused) {
        startAnimation();
      } else {
        update();
      }
    } else {
      resetProgress();
    }

    return () => {
      cancelled = true;
      stopAnimation();

      if (audio) {
        audio.removeEventListener("playing", startAnimation);
        audio.removeEventListener("pause", handlePause);
        audio.removeEventListener("ended", handlePause);
        audio.removeEventListener("seeked", startAnimation);
        audio.removeEventListener("loadedmetadata", startAnimation);
        audio.removeEventListener("timeupdate", update);
      }
    };
  }, [active, audio, waveformUrl]);

  useEffect(() => {
    if (!active || !audio) return undefined;
    const updateDuration = () => { if (Number.isFinite(audio.duration) && audio.duration >= 0) setDuration(audio.duration); };
    updateDuration();
    audio.addEventListener("loadedmetadata", updateDuration);
    return () => audio.removeEventListener("loadedmetadata", updateDuration);
  }, [active, audio]);

  return (
    <div
      ref={containerRef}
      className="kovosfx-waveform"
      aria-label="Audio waveform"
    >
      {waveformUrl && !failed ? (
        <>
          <img
            src={waveformUrl}
            alt=""
            draggable="false"
            className="kovosfx-waveform-base"
            onError={() => setFailed(true)}
          />

          <div
            ref={playedRef}
            className="kovosfx-waveform-played"
            style={{
              clipPath: "inset(0 100% 0 0)",
              backgroundImage: `url("${waveformUrl}")`,
            }}
          />

          <div
            ref={playheadRef}
            className="kovosfx-waveform-playhead"
            style={{
              left: 0,
              opacity: 0,
              transform: "translate3d(0, 0, 0)",
            }}
          />
          {active && audio && <input ref={seekRef} className="kovosfx-waveform-seek" type="range" min="0" max="1000" defaultValue="0" aria-label={`Seek preview of ${sound.name}`} title="Click to seek while previewing" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onInput={(event) => { if (Number.isFinite(audio.duration) && audio.duration > 0) { try { audio.currentTime = Number(event.currentTarget.value) / 1000 * audio.duration; } catch (_) {} } }}/>}
        </>
      ) : (
        <div className="kovosfx-waveform-placeholder">
          <AudioLines size={15} />
          {failed ? "Waveform unavailable" : shouldLoad ? "Generating waveform..." : "Waveform"}
        </div>
      )}
      {formatDuration(duration) && <span className="kovosfx-duration" title="Audio duration">{formatDuration(duration)}</span>}
    </div>
  );
}

function FolderPicker({ currentFolder, loading, error, onClearError, onCancel, onSelect }) {
  const initialFolder = currentFolder || (os ? os.homedir() : "");
  const [location, setLocation] = useState(initialFolder);
  const [address, setAddress] = useState(initialFolder);
  const [entries, setEntries] = useState([]);
  const [ready, setReady] = useState(false);
  const [reading, setReading] = useState(true);
  const [browseError, setBrowseError] = useState("");
  const [folderSearch, setFolderSearch] = useState("");
  const [directAudioCount, setDirectAudioCount] = useState(0);
  const [recentFolders] = useState(readRecentFolders);
  const crumbs = React.useMemo(() => folderBreadcrumbs(location), [location]);
  const visibleEntries = entries.filter((entry) => entry.name.toLowerCase().includes(folderSearch.trim().toLowerCase()));
  const dialogRef = useRef(null);
  const addressRef = useRef(null);
  const breadcrumbsRef = useRef(null);
  useEffect(() => { if (breadcrumbsRef.current) breadcrumbsRef.current.scrollLeft = breadcrumbsRef.current.scrollWidth; }, [location]);
  const windows = os && os.platform() === "win32";

  const navigate = (target) => {
    onClearError();
    setBrowseError("");
    setReady(false);
    setReading(true);
    setEntries([]);
    setFolderSearch("");
    setDirectAudioCount(0);
    setAddress(target);
    // A repeated location is already handled by the reload button / address submit.
    setLocation(target);
    setRevision((value) => value + 1);
    if (addressRef.current) addressRef.current.focus();
  };
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const previous = document.activeElement;
    if (addressRef.current) addressRef.current.focus();
    return () => {
      if (previous && previous.isConnected && typeof previous.focus === "function") previous.focus();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function listFolders() {
      setReading(true);
      setReady(false);
      setEntries([]);
      setBrowseError("");
      try {
        if (!fs || !path) throw new Error("Local folder access is unavailable outside CEP.");
        let folders;
        let directCount = 0;
        if (!location && windows) {
          const drives = Array.from({ length: 26 }, (_, i) => `${String.fromCharCode(65 + i)}:\\`);
          const found = await Promise.all(drives.map(async (drive) => {
            try { const stat = await fsCall("stat", drive); return stat.isDirectory() ? { name: drive, path: drive } : null; }
            catch (_) { return null; }
          }));
          folders = found.filter(Boolean);
        } else {
          if (!location || !path.isAbsolute(location)) throw new Error("Enter an absolute folder path.");
          const children = await fsCall("readdir", location, { withFileTypes: true });
          directCount = children.filter((entry) => entry.isFile() && isAudioFile(entry.name)).length;
          folders = children.filter((entry) => entry.isDirectory()).map((entry) => ({ name: entry.name, path: path.join(location, entry.name) }));
          folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
        }
        if (!active) return;
        setEntries(folders);
        setDirectAudioCount(directCount);
        setReady(Boolean(location));
      } catch (err) {
        if (active) setBrowseError(err.code === "EACCES" || err.code === "EPERM" ? "Access denied. Choose another folder." : err.code === "ENOENT" ? "Folder not found. Check the path." : err.message || "Could not open this folder.");
      } finally {
        if (active) setReading(false);
      }
    }
    listFolders();
    return () => { active = false; };
  }, [location, revision, windows]);

  const openAddress = () => {
    const value = address.trim().replace(/^"(.*)"$/, "$1");
    if (!path || !path.isAbsolute(value)) { setBrowseError("Enter a complete folder path, such as D:\\Sound Effects."); return; }
    navigate(path.normalize(value));
  };
  const up = () => {
    if (!path || !location) return;
    const parent = path.dirname(location);
    if (parent !== location) navigate(parent);
    else if (windows) navigate("");
  };
  const canSelect = ready && !reading && !loading && address === location;
  return (
    <div className="kovosfx-picker-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onCancel(); }}>
      <section ref={dialogRef} className="kovosfx-picker" role="dialog" aria-modal="true" aria-labelledby="kovosfx-picker-title" tabIndex={-1} onKeyDown={(event) => {
        if (event.key === "Escape" && !loading) { event.preventDefault(); event.stopPropagation(); onCancel(); }
        if (event.key === "Tab") {
          const controls = Array.from(dialogRef.current.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])'));
          const first = controls[0], last = controls[controls.length - 1];
          if (!first) { event.preventDefault(); dialogRef.current.focus(); }
          else if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) { event.preventDefault(); first.focus(); }
        }
      }}>
        <header className="kovosfx-picker-header">
          <div className="kovosfx-picker-symbol"><FolderOpen size={21} /></div>
          <div className="kovosfx-picker-title"><h2 id="kovosfx-picker-title">Select sound library</h2><p>Choose a folder to index your sound effects.</p></div>
          <button type="button" className="kovosfx-icon-button" aria-label="Close folder picker" disabled={loading} onClick={onCancel}><X size={17}/></button>
        </header>
        <div className="kovosfx-picker-tools">
          <div className="kovosfx-picker-shortcuts">
            {windows && <button type="button" className="kovosfx-secondary-button" disabled={loading} onClick={() => navigate("")}><HardDrive size={14}/> Drives</button>}
            <button type="button" className="kovosfx-secondary-button" disabled={loading || !os} onClick={() => navigate(os.homedir())}><Home size={14}/> Home</button>
            {currentFolder && <button type="button" className="kovosfx-secondary-button" disabled={loading} onClick={() => navigate(currentFolder)}><FolderOpen size={14}/> Current</button>}
          </div>
          <form className="kovosfx-picker-address" onSubmit={(event) => { event.preventDefault(); openAddress(); }}>
            <button type="button" className="kovosfx-icon-button" title="Parent folder" aria-label="Parent folder" disabled={loading || !location || (!windows && path && path.dirname(location) === location)} onClick={up}><ArrowUp size={17}/></button>
            <input ref={addressRef} aria-label="Folder path" placeholder={windows ? "This PC / enter a folder path" : "Enter a folder path"} value={address} disabled={loading} spellCheck={false} onChange={(event) => setAddress(event.target.value)}/>
            <button type="submit" className="kovosfx-secondary-button" disabled={loading || !address.trim()}>Go</button>
          </form>
          {crumbs.length > 0 && <nav ref={breadcrumbsRef} className="kovosfx-picker-breadcrumbs" aria-label="Folder location">
            {crumbs.map((crumb, index) => <React.Fragment key={crumb.path}>
              {index > 0 && <ChevronRight size={12}/>}
              <button type="button" disabled={loading || index === crumbs.length - 1} title={crumb.path} aria-current={index === crumbs.length - 1 ? "location" : undefined} onClick={() => navigate(crumb.path)}>{crumb.name}</button>
            </React.Fragment>)}
          </nav>}
          <div className="kovosfx-picker-filter-row">
            <div className="kovosfx-picker-filter"><Search size={14}/><input aria-label="Filter folders" placeholder="Filter folders…" value={folderSearch} disabled={loading || reading} onChange={(event) => setFolderSearch(event.target.value)}/>{folderSearch && <button type="button" aria-label="Clear folder filter" onClick={() => setFolderSearch("")}><X size={13}/></button>}</div>
            {recentFolders.length > 0 && <select aria-label="Recent library folders" title="Recent library folders" value="" disabled={loading} onChange={(event) => { if (event.target.value) navigate(event.target.value); }}><option value="">Recent</option>{recentFolders.map((item) => <option key={item} value={item}>{item}</option>)}</select>}
          </div>
        </div>
        <div className="kovosfx-picker-list-head"><span>{location ? "Folders" : "Available drives"}</span><span>{reading ? "Reading…" : `${visibleEntries.length}${folderSearch ? ` / ${entries.length}` : ""} found`}</span></div>
        <div className="kovosfx-picker-list" aria-busy={reading}>
          {reading ? <div className="kovosfx-picker-empty"><RefreshCw size={18} className="kovosfx-spinning"/> Reading folders…</div> : visibleEntries.length ? visibleEntries.map((entry) => (
            <button type="button" key={entry.path} className="kovosfx-picker-row" disabled={loading} onClick={() => navigate(entry.path)} title={entry.path}>
              {location ? <FolderOpen size={17}/> : <HardDrive size={17}/>}<span>{entry.name}</span><ChevronRight size={15}/>
            </button>
          )) : <div className="kovosfx-picker-empty"><FolderOpen size={22}/><span>{browseError ? "Choose another location." : folderSearch ? "No matching folders." : "No subfolders here."}</span>{!browseError && location && <small>You can still select this folder.</small>}</div>}
        </div>
        {(browseError || error) && <div className="kovosfx-picker-error" role="alert"><AlertCircle size={15}/><span>{browseError || error}</span></div>}
        <div className="kovosfx-picker-footer">
          <div className="kovosfx-picker-selected"><FolderOpen size={15}/><span title={location}>{location || "Select a drive to continue"}</span></div>
          <div className="kovosfx-picker-actions">
            <span className="kovosfx-picker-summary" title="Direct files only. Subfolders are indexed when you choose Use folder.">{ready ? `${directAudioCount} direct audio files · ${entries.length} subfolders` : ""}</span>
            <div className="kovosfx-picker-confirm">
              <button type="button" className="kovosfx-secondary-button" disabled={loading} onClick={onCancel}>Cancel</button>
              <button type="button" className="kovosfx-primary-button" disabled={!canSelect} onClick={() => onSelect(location)}>{loading ? <RefreshCw size={15} className="kovosfx-spinning"/> : <Check size={15}/>} {loading ? "Scanning…" : "Use folder"}</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function App() {
  const [folder, setFolder] = useState(() => {
    try {
      return window.localStorage.getItem("kovosfx-folder") || "";
    } catch (_) {
      return "";
    }
  });

  const [sounds, setSounds] = useState([]);
  const [search, setSearch] = useState("");
  const [viewport, setViewport] = useState({ top: 0, height: 400, width: window.innerWidth || 360 });
  const [focusedRow, setFocusedRow] = useState(null);
  const [cacheInfo, setCacheInfo] = useState(null);
  const [cacheBusy, setCacheBusy] = useState(false);
  const virtualRef = useRef(null);
  const [hoverPreview, setHoverPreview] = useState(() => readSetting("kovosfx-hover-preview", "true") !== "false");
  const [volume, setVolume] = useState(() => previewVolume(readSetting("kovosfx-preview-volume", "0.8")));
  const resultsRef = useRef(null);
  const [playing, setPlaying] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");

  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem("kovosfx-favorites") || "[]");
      return Array.isArray(saved) ? saved.filter((value) => typeof value === "string") : [];
    } catch (_) {
      return [];
    }
  });

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [showFolderInput, setShowFolderInput] = useState(false);

  const [ffmpegPath, setFfmpegPath] = useState(() => readSetting("kovosfx-ffmpeg"));
  const [ffmpegInput, setFfmpegInput] = useState(ffmpegPath);
  const [showSettings, setShowSettings] = useState(false);
  const command = React.useMemo(() => ffmpegCommand(ffmpegPath), [ffmpegPath]);
  const signatureRef = useRef("");
  const manualScanRef = useRef(false);
  const insertBusyRef = useRef(false);
  const previewRequestRef = useRef(0);
  const audioRef = useRef(null);
  const audioCacheRef = useRef(new Map());
  const scanRequestRef = useRef(0);
  const hoverTimerRef = useRef(null);

  const getAudio = useCallback((filePath) => {
    const cache = audioCacheRef.current;

    if (cache.has(filePath)) {
      const existing = cache.get(filePath);
      cache.delete(filePath);
      cache.set(filePath, existing);
      return existing;
    }
    while (cache.size >= MAX_AUDIO_CACHE) {
      const oldest = cache.keys().next().value;
      const oldAudio = cache.get(oldest);
      oldAudio.onended = null;
      oldAudio.onerror = null;
      oldAudio.pause();
      oldAudio.removeAttribute("src");
      oldAudio.load();
      cache.delete(oldest);
    }

    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = toFileUrl(filePath);

    cache.set(filePath, audio);

    return audio;
  }, []);

  const stopPreview = useCallback(() => {
    previewRequestRef.current++;
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }

    const audio = audioRef.current;

    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();

      try {
        audio.currentTime = 0;
      } catch (_) {}
    }

    audioRef.current = null;
    setPlaying("");
  }, []);

  const startPreviewSound = useCallback(
    (sound) => {
      if (!sound?.path) return;

      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }

      const currentAudio = audioRef.current;

      if (currentAudio) {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.pause();

        try {
          currentAudio.currentTime = 0;
        } catch (_) {}
      }

      const requestId = ++previewRequestRef.current;
      const audio = getAudio(sound.path);
      audio.volume = volume;

      audioRef.current = audio;
      setPlaying(sound.path);

      try {
        audio.currentTime = 0;
      } catch (_) {}

      audio.onended = () => {
        if (audioRef.current === audio && previewRequestRef.current === requestId) {
          audioRef.current = null;
          setPlaying("");
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio && previewRequestRef.current === requestId) {
          setError(`Could not preview "${sound.filename}".`);
          audioRef.current = null;
          setPlaying("");
        }
      };

      audio.play().catch((playError) => {
        console.warn("[KOVOSFX] Audio preview failed:", playError);

        if (audioRef.current === audio && previewRequestRef.current === requestId) {
          audioRef.current = null;
          setPlaying("");
        }
      });
    },
    [getAudio, volume],
  );

  const schedulePreview = useCallback(
    (sound) => {
      if (!hoverPreview || playing === sound.path) return;
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }

      hoverTimerRef.current = setTimeout(() => {
        startPreviewSound(sound);
      }, 180);
    },
    [startPreviewSound, hoverPreview, playing],
  );

  const loadFolder = useCallback(async (folderPath) => {
    if (!fs || !path) {
      setError("Filesystem access is unavailable in this CEP panel.");
      return;
    }

    const trimmed = folderPath.trim();

    if (!trimmed) {
      setError("Choose a sound-effects folder first.");
      return;
    }

    if (!fs.existsSync(trimmed)) {
      setError("That folder does not exist.");
      return;
    }

    const requestId = ++scanRequestRef.current;
    manualScanRef.current = true;
    stopPreview();

    setLoading(true);
    setError("");
    setStatus("Scanning sound effects...");

    try {
        const result = await scanAudioFolder(trimmed, () => requestId === scanRequestRef.current);

        if (requestId !== scanRequestRef.current) return;

        signatureRef.current = librarySignature(result);
        setFolder(trimmed);
        if (trimmed !== folderPath || trimmed !== readSetting("kovosfx-folder")) setCategoryFilter("All categories");
        setSounds(result);
        if (resultsRef.current) resultsRef.current.scrollTop = 0;
        setLoading(false);
        setShowFolderInput(false);

        try {
          window.localStorage.setItem("kovosfx-folder", trimmed);
          rememberFolder(trimmed);
        } catch (_) {}

        setStatus(
          result.length
            ? `${result.length} sound${result.length === 1 ? "" : "s"} loaded`
            : "No audio files found in this folder",
        );
      } catch (scanError) {
        if (requestId !== scanRequestRef.current) return;

        console.error("[KOVOSFX] Folder scan failed:", scanError);

        setLoading(false);
        setError(scanError.message || "Could not scan that folder.");
        setStatus("");
      } finally {
        if (requestId === scanRequestRef.current) manualScanRef.current = false;
      }
  }, [stopPreview]);

  const chooseFolder = useCallback(() => {
    stopPreview();
    setError("");
    setShowSettings(false);
    setShowFolderInput(true);
  }, [stopPreview]);

  const toggleFavorite = useCallback((filePath) => {
    setFavorites((current) => {
      const updated = current.includes(filePath)
        ? current.filter((item) => item !== filePath)
        : [...current, filePath];

      try {
        window.localStorage.setItem(
          "kovosfx-favorites",
          JSON.stringify(updated),
        );
      } catch (_) {}

      return updated;
    });
  }, []);

  const insertIntoPremiere = useCallback((sound) => {
    if (!sound?.path || insertBusyRef.current) return;
    insertBusyRef.current = true;

    try {
      const csInterface = new window.CSInterface();
      const encodedPath = JSON.stringify(sound.path).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

      setStatus(`Inserting ${sound.filename}...`);
      setError("");

      csInterface.evalScript(`kovosfxInsertAudio(${encodedPath})`, (result) => {
        insertBusyRef.current = false;
        if (
          result === "undefined" ||
          result === "EvalScript error." ||
          result === "EvalScript error"
        ) {
          setError(
            "Premiere could not insert the sound. Check that the KOVOSFX JSX bridge is loaded.",
          );
          setStatus("");
          return;
        }

        let response;

        try {
          response = JSON.parse(result);
        } catch (_) {
          setError(
            typeof result === "string" && result.trim()
              ? result
              : "Premiere returned an unexpected response.",
          );
          setStatus("");
          return;
        }

        if (!response.ok) {
          setError(response.error || "Premiere could not insert the sound.");
          setStatus("");
          return;
        }

        setStatus(response.message || `Inserted ${sound.filename}`);
      });
    } catch (insertError) {
      insertBusyRef.current = false;
      console.error("[KOVOSFX] Insert failed:", insertError);

      setError(
        "Premiere insertion is unavailable. Check the CEP bridge and JSX functions.",
      );
      setStatus("");
    }
  }, []);

  useEffect(() => {
    if (folder && fs) {
      if (fs.existsSync(folder)) loadFolder(folder);
      else { setFolder(""); setError("Saved library folder was not found. Choose it again."); }
    }

    return () => {
      scanRequestRef.current++;
      previewRequestRef.current++;
      manualScanRef.current = false;
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (audioRef.current) audioRef.current.pause();

      audioCacheRef.current.forEach((audio) => {
        audio.pause();
        audio.onended = null;
        audio.onerror = null;
        audio.removeAttribute("src");
        audio.load();
      });

      audioCacheRef.current.clear();
    };
    // Load the saved folder once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically detect additions, removals, and file changes.
  // A periodic scan is also used as a fallback for missed watcher events.
  useEffect(() => {
    if (!folder || !fs || !path || !fs.existsSync(folder)) {
      return undefined;
    }

    let watcher = null;
    let debounceTimer = null;
    let active = true;

    let refreshing = false;
    let refreshAgain = false;
    const refreshIfChanged = async () => {
      if (!active || manualScanRef.current) return;
      if (refreshing) { refreshAgain = true; return; }
      const generation = scanRequestRef.current;
      const valid = () => active && generation === scanRequestRef.current && !manualScanRef.current;
      refreshing = true;
      try {
        const updatedSounds = await scanAudioFolder(folder, valid);
        if (!valid()) return;
        const signature = librarySignature(updatedSounds);
        if (signature === signatureRef.current) return;
        signatureRef.current = signature;
        setSounds(updatedSounds);
        setStatus(`Library updated · ${updatedSounds.length} sound${updatedSounds.length === 1 ? "" : "s"}`);
      } catch (refreshError) {
        if (valid()) console.warn("[KOVOSFX] Automatic refresh failed:", refreshError);
      } finally {
        refreshing = false;
        if (refreshAgain && active) { refreshAgain = false; refreshIfChanged(); }
      }
    };

    const scheduleRefresh = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      debounceTimer = window.setTimeout(refreshIfChanged, 400);
    };

    try {
      watcher = fs.watch(folder, { recursive: true }, scheduleRefresh);

      watcher.on("error", (watchError) => {
        console.warn(
          "[KOVOSFX] Folder watcher error; periodic scanning will continue:",
          watchError,
        );
      });
    } catch (watchError) {
      console.warn(
        "[KOVOSFX] Could not watch folder; periodic scanning will continue:",
        watchError,
      );
    }

    const intervalId = window.setInterval(refreshIfChanged, REFRESH_INTERVAL);

    return () => {
      active = false;

      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }

      window.clearInterval(intervalId);

      if (watcher) {
        watcher.close();
      }
    };
  }, [folder]);

  useEffect(() => {
    try { window.localStorage.setItem("kovosfx-preview-volume", String(volume)); } catch (_) {}
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);
  useEffect(() => {
    try { window.localStorage.setItem("kovosfx-hover-preview", String(hoverPreview)); } catch (_) {}
    if (!hoverPreview && hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null; }
  }, [hoverPreview]);

  const favoriteSet = React.useMemo(() => new Set(favorites), [favorites]);
  const soundPaths = React.useMemo(() => new Set(sounds.map((sound) => sound.path)), [sounds]);
  const categories = Array.from(
    new Set(sounds.map((sound) => sound.category || "Sounds")),
  ).sort((a, b) => a.localeCompare(b));

  const query = search.trim().toLowerCase();

  const filteredSounds = React.useMemo(() => {
    return sounds.filter((sound) => {
      if (
        categoryFilter === "__favorites__" &&
        !favoriteSet.has(sound.path)
      ) {
        return false;
      }

      const category = sound.category || "Sounds";

      if (
        categoryFilter !== "All categories" &&
        categoryFilter !== "__favorites__" &&
        category !== categoryFilter
      ) {
        return false;
      }

      return matchesSearch(sound, query);
    }).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
  }, [sounds, favoriteSet, categoryFilter, query]);

  const columns = virtualColumns(viewport.width);
  const layout = React.useMemo(() => buildVirtualRows(filteredSounds, columns), [filteredSounds, columns]);
  const range = visibleVirtualRows(layout.rows, viewport.top, viewport.height);
  const renderedRows = layout.rows.slice(range.start, range.end);
  if (focusedRow && !renderedRows.some((row) => row.key === focusedRow)) {
    const row = layout.rows.find((item) => item.key === focusedRow);
    if (row) renderedRows.push(row);
  }
  renderedRows.sort((a, b) => a.top - b.top);
  const measureViewport = useCallback(() => {
    const results = resultsRef.current;
    const list = virtualRef.current;
    if (!results) return;
    const top = list ? Math.max(0, results.getBoundingClientRect().top - list.getBoundingClientRect().top) : 0;
    const next = { top, height: results.clientHeight, width: window.innerWidth || 360 };
    setViewport((old) => old.top === next.top && old.height === next.height && old.width === next.width ? old : next);
  }, []);
  useEffect(() => {
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
    setFocusedRow(null);
    stopPreview();
    measureViewport();
  }, [query, categoryFilter, folder, stopPreview, measureViewport]);
  useEffect(() => {
    const el = resultsRef.current;
    if (!el) return undefined;
    measureViewport();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measureViewport);
    if (observer) observer.observe(el);
    window.addEventListener("resize", measureViewport);
    return () => { if (observer) observer.disconnect(); window.removeEventListener("resize", measureViewport); };
  }, [folder, loading, filteredSounds.length, measureViewport]);
  const checkCache = useCallback(async (clear = false) => {
    if (!fs) return;
    if (clear) setCacheBusy(true);
    try {
      const result = await runCacheMaintenance(clear);
      if (result) { setCacheInfo(result); if (clear) { setError(""); setStatus(`Cleared ${result.removed} waveform cache entries.`); } }
      else if (clear) setError("Waveforms are still generating. Try clearing the cache again in a moment.");
    } catch (err) { if (clear) setError(`Could not clear waveform cache: ${err.message}`); else console.warn("[KOVOSFX] Cache maintenance failed", err); }
    finally { if (clear) setCacheBusy(false); }
  }, []);
  useEffect(() => {
    checkCache();
    const timer = window.setInterval(() => checkCache(), CACHE_CHECK_INTERVAL);
    return () => window.clearInterval(timer);
  }, [checkCache]);

  return (
    <main className="kovosfx-app">
      <header className="kovosfx-header">
        <div className="kovosfx-brand">
          <div className="kovosfx-logo">
            <AudioLines size={22} />
          </div>

          <div>
            <h1>KOVOSFX</h1>
            <p>Sound effects library</p>
          </div>
        </div>

        <div className="kovosfx-header-actions">
        <button
          type="button"
          className="kovosfx-icon-button"
          onClick={() => folder && loadFolder(folder)}
          title="Refresh sound library"
          disabled={loading || !folder}
        >
          <RefreshCw size={17} className={loading ? "kovosfx-spinning" : ""} />
        </button>
        <button type="button" className="kovosfx-text-button" onClick={() => { stopPreview(); setShowSettings((open) => !open); }} aria-expanded={showSettings}>Settings</button>
        </div>
      </header>
      {showSettings && (
        <section className="kovosfx-folder-dialog">
          <div className="kovosfx-folder-dialog-heading">Preview settings</div>
          <label className="kovosfx-preview-option"><span>Preview on hover</span><input type="checkbox" checked={hoverPreview} onChange={(event) => setHoverPreview(event.target.checked)}/></label>
          <label className="kovosfx-preview-option" htmlFor="kovosfx-volume"><span>Preview volume</span><strong>{Math.round(volume * 100)}%</strong></label>
          <input className="kovosfx-volume-slider" id="kovosfx-volume" type="range" min="0" max="100" value={Math.round(volume * 100)} onChange={(event) => setVolume(Number(event.target.value) / 100)}/>
          <div className="kovosfx-folder-dialog-heading">FFmpeg settings</div>
          <label htmlFor="kovosfx-ffmpeg">Executable path (blank = automatic)</label>
          <input id="kovosfx-ffmpeg" value={ffmpegInput} onChange={(event) => setFfmpegInput(event.target.value)} placeholder="Path to ffmpeg.exe or leave blank" spellCheck={false} />
          <div className="kovosfx-folder-actions">
            <button type="button" className="kovosfx-secondary-button" onClick={() => {
              if (!execFile) { setError("FFmpeg is unavailable outside CEP."); return; }
              execFile(ffmpegCommand(ffmpegInput.trim()), ["-version"], { windowsHide: true, timeout: 10000 }, (err) => {
                if (err) setError("Could not run FFmpeg. Check the executable path or PATH.");
                else { setError(""); setStatus("FFmpeg is available."); }
              });
            }}>Test</button>
            <button type="button" className="kovosfx-primary-button" onClick={() => {
              const value = ffmpegInput.trim();
              try { window.localStorage.setItem("kovosfx-ffmpeg", value); } catch (_) {}
              setFfmpegPath(value); setShowSettings(false); setError("");
            }}>Save</button>
          </div>
          <div className="kovosfx-folder-dialog-heading">Waveform cache</div>
          <div className="kovosfx-cache-controls"><span>{cacheInfo ? `${formatFileSize(cacheInfo.bytes)} · ${cacheInfo.entries} entries (last check)` : "Waiting for idle cache check"}<small>Automatic cleanup: 64 MiB / 3,000 entries</small></span><button type="button" className="kovosfx-secondary-button" disabled={cacheBusy || !fs} onClick={() => checkCache(true)}>{cacheBusy ? "Clearing…" : "Clear cache"}</button></div>
        </section>
      )}

      <section className="kovosfx-toolbar">
        <div className="kovosfx-search">
          <Search size={16} />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search sound effects..."
            aria-label="Search sound effects"
          />

          {search && (
            <button
              type="button"
              className="kovosfx-clear-search"
              onClick={() => setSearch("")}
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="kovosfx-category-filter">
          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter by category"
            title="Filter by category"
          >
            <option value="All categories">All sounds</option>
            <option value="__favorites__">
              Favorites (
              {
                favorites.filter((favorite) =>
                  soundPaths.has(favorite),
                ).length
              }
              )
            </option>

            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </section>

      {!folder && (
        <section className="kovosfx-empty-state">
          <div className="kovosfx-empty-icon">
            <FolderOpen size={30} />
          </div>

          <h2>Choose your sound library</h2>

          <p>
            Open the folder containing your sound effects to start browsing.
          </p>

          <button
            type="button"
            className="kovosfx-primary-button"
            onClick={chooseFolder}
            disabled={loading}
          >
            <FolderOpen size={16} />
            Choose folder
          </button>

          <button
            type="button"
            className="kovosfx-text-button"
            onClick={chooseFolder}
            disabled={loading}
          >
            Enter folder path
          </button>
        </section>
      )}

      {folder && (
        <div className="kovosfx-library-heading">
          <div className="kovosfx-library-path" title={folder}>
            <FolderOpen size={14} />
            <span>{path ? path.basename(folder) : folder}</span>
          </div>

          <button
            type="button"
            className="kovosfx-text-button"
            onClick={chooseFolder}
            disabled={loading}
          >
            Change
          </button>
        </div>
      )}

      {error && (
        <div className="kovosfx-message kovosfx-error">
          <AlertCircle size={16} />
          <span>{error}</span>

          <button type="button" onClick={() => setError("")}>
            <X size={14} />
          </button>
        </div>
      )}

      {status && !error && (
        <div className="kovosfx-status" role="status">
          {status}
        </div>
      )}

      {folder && (
        <section className="kovosfx-results" ref={resultsRef} tabIndex={0} aria-label="Sound results, scroll to browse" onScroll={() => { if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null; } measureViewport(); }}>
          {loading ? (
            <div className="kovosfx-loading-state">
              <RefreshCw size={20} className="kovosfx-spinning" />
              <span>Scanning sound effects...</span>
            </div>
          ) : filteredSounds.length === 0 ? (
            <div className="kovosfx-empty-results">
              <Music2 size={25} />

              <p>
                {sounds.length === 0
                  ? "No audio files found in this folder."
                  : categoryFilter === "__favorites__"
                    ? "No favorited sounds found. Click the heart on any sound to save it here."
                    : categoryFilter !== "All categories" && !query
                      ? `No sounds found in "${categoryFilter}".`
                      : "No sounds match your filters."}
              </p>

              {(categoryFilter !== "All categories" || query) && (
                <button
                  type="button"
                  className="kovosfx-text-button"
                  onClick={() => {
                    setCategoryFilter("All categories");
                    setSearch("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="kovosfx-results-count">
                <span>
                  {filteredSounds.length}{" "}
                  {filteredSounds.length === 1 ? "sound" : "sounds"}
                </span>
                {categoryFilter === "__favorites__" && <span>Favorites</span>}
              </div>
              <div className="kovosfx-virtual-list" ref={virtualRef} style={{ height: layout.height }}>
              {renderedRows.map((row) => row.items ? (
                <div key={row.key} className="kovosfx-virtual-row kovosfx-sound-list" style={{ top: row.top, height: row.height, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} onFocusCapture={() => setFocusedRow(row.key)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedRow((key) => key === row.key ? null : key); }}>
                    {row.items.map((sound) => {
                      const isPlaying = playing === sound.path;
                      const isFavorite = favoriteSet.has(sound.path);

                      return (
                        <article
                          key={sound.path}
                          className={`kovosfx-sound-card ${isPlaying ? "is-playing" : ""}`}
                          onMouseEnter={() => { if (!showSettings && !showFolderInput) schedulePreview(sound); }}
                          onMouseLeave={() => {
                            if (hoverTimerRef.current) {
                              clearTimeout(hoverTimerRef.current);
                              hoverTimerRef.current = null;
                            }
                          }}
                          onDoubleClick={(event) => {
                            if (event.target.closest("button, input, select")) return;

                            event.preventDefault();
                            stopPreview();
                            insertIntoPremiere(sound);
                          }}
                          title="Double-click the card to insert into Premiere Pro"
                        >
                          <div className="kovosfx-sound-top">
                            <button
                              type="button"
                              className={`kovosfx-play-button ${isPlaying ? "is-playing" : ""}`}
                              title={
                                isPlaying ? "Stop preview" : "Preview sound"
                              }
                              aria-label={
                                isPlaying ? "Stop preview" : "Preview sound"
                              }
                              onClick={(event) => {
                                event.stopPropagation();

                                if (isPlaying) {
                                  stopPreview();
                                } else {
                                  startPreviewSound(sound);
                                }
                              }}
                            >
                              {isPlaying ? (
                                <Pause size={14} fill="currentColor" />
                              ) : (
                                <Play size={14} fill="currentColor" />
                              )}
                            </button>

                            <div className="kovosfx-sound-info">
                              <div
                                className="kovosfx-sound-name"
                                title={sound.filename}
                              >
                                {sound.name}
                              </div>

                              <div
                                className="kovosfx-sound-meta"
                                title={sound.path}
                              >
                                <span>{sound.filename}</span>
                                <span className="kovosfx-meta-dot">·</span>
                                <span>{formatFileSize(sound.size)}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              className={`kovosfx-favorite-button ${isFavorite ? "is-favorite" : ""}`}
                              title={
                                isFavorite
                                  ? "Remove from favorites"
                                  : "Add to favorites"
                              }
                              aria-label={
                                isFavorite
                                  ? "Remove from favorites"
                                  : "Add to favorites"
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleFavorite(sound.path);
                              }}
                            >
                              <Heart
                                size={14}
                                fill={isFavorite ? "currentColor" : "none"}
                              />
                            </button>
                            <button type="button" className="kovosfx-insert-button" title="Insert at playhead" aria-label={`Insert ${sound.name} at playhead`} onClick={(event) => { event.stopPropagation(); stopPreview(); insertIntoPremiere(sound); }}><Plus size={14}/></button>
                          </div>

                          <SoundWaveform
                            sound={sound}
                            command={command}
                            active={isPlaying}
                            audio={isPlaying ? audioRef.current : null}
                          />
                        </article>
                      );
                    })}
                </div>
              ) : <h2 key={row.key} className="kovosfx-category-title kovosfx-virtual-heading" style={{ top: row.top, height: row.height }}>{row.category}<span>{row.total}</span></h2>)}
              </div>
            </>
          )}
        </section>
      )}

      <footer className="kovosfx-footer">
        <span>KOVOSFX</span>
        {playing ? <button type="button" className="kovosfx-text-button kovosfx-stop-preview" onClick={stopPreview}><Pause size={12}/> Stop preview</button> : <span>Premiere Pro</span>}

        <span>
          <Check size={12} />
          {sounds.length} indexed
        </span>
      </footer>
      {showFolderInput && <FolderPicker currentFolder={folder} loading={loading} error={error}
        onClearError={() => setError("")} onCancel={() => { setShowFolderInput(false); setError(""); }} onSelect={loadFolder}/>}
    </main>
  );
}

export default App;
