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
} from "lucide-react";
import "./App.css";

const fs = window.require ? window.require("fs") : null;
const path = window.require ? window.require("path") : null;
const os = window.require ? window.require("os") : null;
const { execFile } = window.require
  ? window.require("child_process")
  : { execFile: null };

const FFMPEG_PATH = "D:\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe";
const WAVEFORM_WIDTH = 600;
const WAVEFORM_HEIGHT = 30;
const WAVEFORM_CACHE_VERSION = 2;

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
  const key = Buffer.from(audioPath.toLowerCase()).toString("base64url");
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
      metadata.size !== stats.size
    ) {
      return null;
    }

    return cache.png;
  } catch (error) {
    console.warn("[KOVOSFX] Could not read waveform cache:", error);
    return null;
  }
}

function generateWaveform(audioPath) {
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

    if (!fs.existsSync(FFMPEG_PATH)) {
      reject(new Error(`FFmpeg was not found at: ${FFMPEG_PATH}`));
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

    const tempPng = `${cache.png}.tmp.png`;
    const tempJson = `${cache.json}.tmp`;

    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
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
      FFMPEG_PATH,
      args,
      { windowsHide: true, timeout: 120000 },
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

          fs.writeFileSync(
            tempJson,
            JSON.stringify({
              version: WAVEFORM_CACHE_VERSION,
              modified: stats.mtimeMs,
              size: stats.size,
            }),
          );

          if (fs.existsSync(cache.png)) fs.unlinkSync(cache.png);
          if (fs.existsSync(cache.json)) fs.unlinkSync(cache.json);

          fs.renameSync(tempPng, cache.png);
          fs.renameSync(tempJson, cache.json);

          resolve(cache.png);
        } catch (cacheError) {
          reject(cacheError);
        }
      },
    );
  });
}

const waveformJobs = new Map();

function getOrCreateWaveformJob(audioPath) {
  const cached = readWaveformCache(audioPath);

  if (cached) return Promise.resolve(cached);
  if (waveformJobs.has(audioPath)) return waveformJobs.get(audioPath);

  const job = generateWaveform(audioPath).finally(() => {
    waveformJobs.delete(audioPath);
  });

  waveformJobs.set(audioPath, job);
  return job;
}

function scanAudioFolder(folderPath) {
  const results = [];

  function walk(directory) {
    let entries;

    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch (error) {
      console.warn("[KOVOSFX] Could not read folder:", directory, error);
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && isAudioFile(fullPath)) {
        try {
          const stats = fs.statSync(fullPath);

          results.push({
            path: fullPath,
            name: getFileName(fullPath),
            filename: entry.name,
            category: getCategory(fullPath, folderPath),
            size: stats.size,
            modified: stats.mtimeMs,
          });
        } catch (error) {
          console.warn("[KOVOSFX] Could not inspect file:", fullPath, error);
        }
      }
    }
  }

  walk(folderPath);

  return results.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toFileUrl(filePath) {
  return `file:///${filePath.replace(/\\/g, "/").replace(/^\/+/, "")}`;
}

function SoundWaveform({ sound, active, audio }) {
  const containerRef = useRef(null);
  const playedRef = useRef(null);
  const playheadRef = useRef(null);

  const [waveformUrl, setWaveformUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    setWaveformUrl("");
    setFailed(false);

    if (!fs || !path || !sound?.path) return undefined;

    getOrCreateWaveformJob(sound.path)
      .then((pngPath) => {
        if (!cancelled) setWaveformUrl(toFileUrl(pngPath));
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
  }, [sound?.path]);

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

      if (active && audio && !audio.paused && !audio.ended) {
        rafId = requestAnimationFrame(update);
      } else {
        rafId = null;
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
        rafId = requestAnimationFrame(update);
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
        </>
      ) : (
        <div className="kovosfx-waveform-placeholder">
          <AudioLines size={15} />
          {failed ? "Waveform unavailable" : "Generating waveform..."}
        </div>
      )}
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
  const [playing, setPlaying] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");

  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(
        window.localStorage.getItem("kovosfx-favorites") || "[]",
      );
    } catch (_) {
      return [];
    }
  });

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [folderInput, setFolderInput] = useState(folder);

  const audioRef = useRef(null);
  const audioCacheRef = useRef(new Map());
  const scanRequestRef = useRef(0);
  const hoverTimerRef = useRef(null);

  useEffect(() => {
    const handleSpacebar = (event) => {
      if (event.code !== "Space") return;

      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (isEditable) return;

      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener("keydown", handleSpacebar, true);

    return () => {
      window.removeEventListener("keydown", handleSpacebar, true);
    };
  }, []);

  const getAudio = useCallback((filePath) => {
    const cache = audioCacheRef.current;

    if (cache.has(filePath)) return cache.get(filePath);

    const audio = new Audio();
    audio.preload = "auto";
    audio.src = toFileUrl(filePath);

    cache.set(filePath, audio);

    return audio;
  }, []);

  const stopPreview = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }

    const audio = audioRef.current;

    if (audio) {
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
        currentAudio.pause();

        try {
          currentAudio.currentTime = 0;
        } catch (_) {}
      }

      const audio = getAudio(sound.path);

      audioRef.current = audio;
      setPlaying(sound.path);

      try {
        audio.currentTime = 0;
      } catch (_) {}

      audio.onended = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlaying("");
        }
      };

      audio.onerror = () => {
        if (audioRef.current === audio) {
          setError(`Could not preview "${sound.filename}".`);
          audioRef.current = null;
          setPlaying("");
        }
      };

      audio.play().catch((playError) => {
        console.warn("[KOVOSFX] Audio preview failed:", playError);

        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlaying("");
        }
      });
    },
    [getAudio],
  );

  const schedulePreview = useCallback(
    (sound) => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }

      hoverTimerRef.current = setTimeout(() => {
        startPreviewSound(sound);
      }, 180);
    },
    [startPreviewSound],
  );

  const loadFolder = useCallback((folderPath) => {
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

    setLoading(true);
    setError("");
    setStatus("Scanning sound effects...");

    window.setTimeout(() => {
      try {
        const result = scanAudioFolder(trimmed);

        if (requestId !== scanRequestRef.current) return;

        setFolder(trimmed);
        setFolderInput(trimmed);
        setSounds(result);
        setLoading(false);
        setShowFolderInput(false);

        try {
          window.localStorage.setItem("kovosfx-folder", trimmed);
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
      }
    }, 20);
  }, []);

  const chooseFolder = useCallback(() => {
    try {
      const csInterface = new window.CSInterface();

      csInterface.evalScript("kovosfxChooseFolder()", (result) => {
        if (
          result &&
          result !== "undefined" &&
          result !== "EvalScript error."
        ) {
          loadFolder(result);
        } else {
          setShowFolderInput(true);
        }
      });
    } catch (_) {
      setShowFolderInput(true);
    }
  }, [loadFolder]);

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
    if (!sound?.path) return;

    try {
      const csInterface = new window.CSInterface();
      const encodedPath = JSON.stringify(sound.path);

      setStatus(`Inserting ${sound.filename}...`);
      setError("");

      csInterface.evalScript(`kovosfxInsertAudio(${encodedPath})`, (result) => {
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
      console.error("[KOVOSFX] Insert failed:", insertError);

      setError(
        "Premiere insertion is unavailable. Check the CEP bridge and JSX functions.",
      );
      setStatus("");
    }
  }, []);

  useEffect(() => {
    if (folder && fs && fs.existsSync(folder)) {
      loadFolder(folder);
    }

    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (audioRef.current) audioRef.current.pause();

      audioCacheRef.current.forEach((audio) => {
        audio.pause();
        audio.src = "";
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

    const getSignature = (items) =>
      items
        .map((sound) => `${sound.path}|${sound.size}|${sound.modified}`)
        .join("\n");

    let lastSignature = "";

    const refreshIfChanged = () => {
      if (!active) return;

      try {
        if (!fs.existsSync(folder)) return;

        const updatedSounds = scanAudioFolder(folder);
        const signature = getSignature(updatedSounds);

        if (signature === lastSignature) return;

        lastSignature = signature;
        setSounds(updatedSounds);

        setStatus(
          `Library updated · ${updatedSounds.length} sound${
            updatedSounds.length === 1 ? "" : "s"
          }`,
        );
      } catch (refreshError) {
        console.warn("[KOVOSFX] Automatic refresh failed:", refreshError);
      }
    };

    const scheduleRefresh = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      debounceTimer = window.setTimeout(refreshIfChanged, 400);
    };

    try {
      lastSignature = getSignature(scanAudioFolder(folder));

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

    const intervalId = window.setInterval(refreshIfChanged, 5000);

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

  const categories = Array.from(
    new Set(sounds.map((sound) => sound.category || "Sounds")),
  ).sort((a, b) => a.localeCompare(b));

  const query = search.trim().toLowerCase();

  const filteredSounds = React.useMemo(() => {
    return sounds.filter((sound) => {
      if (
        categoryFilter === "__favorites__" &&
        !favorites.includes(sound.path)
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

      if (!query) return true;

      const searchableText = [sound.name, sound.filename, sound.category]
        .join(" ")
        .replace(/[_-]+/g, " ")
        .toLowerCase();

      return searchableText.includes(query);
    });
  }, [sounds, favorites, categoryFilter, query]);

  const groupedSounds = React.useMemo(() => {
    return filteredSounds.reduce((groups, sound) => {
      const category = sound.category || "Sounds";

      if (!groups[category]) groups[category] = [];

      groups[category].push(sound);

      return groups;
    }, {});
  }, [filteredSounds]);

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

        <button
          type="button"
          className="kovosfx-icon-button"
          onClick={() => folder && loadFolder(folder)}
          title="Refresh sound library"
          disabled={loading || !folder}
        >
          <RefreshCw size={17} className={loading ? "kovosfx-spinning" : ""} />
        </button>
      </header>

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
                  sounds.some((sound) => sound.path === favorite),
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

      {showFolderInput && (
        <section className="kovosfx-folder-dialog">
          <div className="kovosfx-folder-dialog-heading">
            <FolderOpen size={18} />
            <span>Sound library folder</span>
          </div>

          <input
            value={folderInput}
            onChange={(event) => setFolderInput(event.target.value)}
            placeholder="D:\\Sound Effects"
            spellCheck={false}
          />

          <div className="kovosfx-folder-actions">
            <button
              type="button"
              className="kovosfx-secondary-button"
              onClick={() => setShowFolderInput(false)}
            >
              Cancel
            </button>

            <button
              type="button"
              className="kovosfx-primary-button"
              onClick={() => loadFolder(folderInput)}
            >
              Load folder
            </button>
          </div>
        </section>
      )}

      {!showFolderInput && !folder && (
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
          >
            <FolderOpen size={16} />
            Choose folder
          </button>

          <button
            type="button"
            className="kovosfx-text-button"
            onClick={() => setShowFolderInput(true)}
          >
            Enter folder path manually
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
        <section className="kovosfx-results">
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

              {Object.entries(groupedSounds).map(([category, items]) => (
                <section className="kovosfx-category" key={category}>
                  <h2 className="kovosfx-category-title">
                    {category}
                    <span>{items.length}</span>
                  </h2>

                  <div className="kovosfx-sound-list">
                    {items.map((sound) => {
                      const isPlaying = playing === sound.path;
                      const isFavorite = favorites.includes(sound.path);

                      return (
                        <article
                          key={sound.path}
                          className={`kovosfx-sound-card ${isPlaying ? "is-playing" : ""}`}
                          onMouseEnter={() => schedulePreview(sound)}
                          onMouseLeave={() => {
                            if (hoverTimerRef.current) {
                              clearTimeout(hoverTimerRef.current);
                              hoverTimerRef.current = null;
                            }
                          }}
                          onDoubleClick={(event) => {
                            if (event.target.closest("button")) return;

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
                          </div>

                          <SoundWaveform
                            sound={sound}
                            active={isPlaying}
                            audio={isPlaying ? audioRef.current : null}
                          />
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </>
          )}
        </section>
      )}

      <footer className="kovosfx-footer">
        <span>KOVOSFX</span>
        <span>Premiere Pro</span>

        <span>
          <Check size={12} />
          {sounds.length} indexed
        </span>
      </footer>
    </main>
  );
}

export default App;
