function kovosfxResponse(data) {
  return JSON.stringify(data);
}

function kovosfxChooseFolder() {
  try {
    var folder = Folder.selectDialog(
      "Choose your KOVOSFX sound effects folder",
    );

    return folder ? folder.fsName : "";
  } catch (e) {
    return "";
  }
}

function kovosfxGetHostInfo() {
  try {
    if (!app.project) {
      return kovosfxResponse({
        ok: false,
        error: "Open a Premiere Pro project first.",
      });
    }

    var seq = app.project.activeSequence;

    return kovosfxResponse({
      ok: true,
      project: app.project.name || "",
      sequence: seq ? seq.name : "",
    });
  } catch (e) {
    return kovosfxResponse({
      ok: false,
      error: String(e),
    });
  }
}

/* Find the KOVOSFX bin, or create it once. */
function kovosfxGetBin() {
  var root = app.project.rootItem;
  var bin = null;

  for (var i = 0; i < root.children.numItems; i++) {
    var item = root.children[i];

    if (item.name === "KOVOSFX" && item.children !== undefined) {
      bin = item;
      break;
    }
  }

  if (!bin) {
    bin = root.createBin("KOVOSFX");
  }

  if (!bin) {
    throw new Error("Could not create the KOVOSFX project bin.");
  }

  return bin;
}

/* Find an imported media item anywhere in the project. */

function kovosfxNormalizePath(filePath) {
  return String(filePath || "")
    .split("/")
    .join("\\")
    .replace(/\\+$/, "")
    .toLowerCase();
}

function kovosfxFindItem(item, targetPath) {
  if (!item) return null;

  var normalizedTarget = kovosfxNormalizePath(targetPath);

  try {
    if (item.getMediaPath) {
      var mediaPath = item.getMediaPath();

      if (mediaPath && kovosfxNormalizePath(mediaPath) === normalizedTarget) {
        return item;
      }
    }
  } catch (e) {}

  try {
    var children = item.children;

    for (var i = 0; i < children.numItems; i++) {
      var found = kovosfxFindItem(children[i], targetPath);

      if (found) return found;
    }
  } catch (e2) {}

  return null;
}

/* Find or import the sound into the KOVOSFX bin. */

function kovosfxGetProjectItem(file, bin) {
  var targetPath = file.fsName;
  var root = app.project.rootItem;
  var projectItem = kovosfxFindItem(bin, targetPath);

  // Reuse the item if it is already in KOVOSFX.
  if (projectItem) {
    return projectItem;
  }

  // Look for the item elsewhere in the project.
  projectItem = kovosfxFindItem(root, targetPath);

  if (projectItem) {
    projectItem.moveBin(bin);

    projectItem = kovosfxFindItem(bin, targetPath);

    if (projectItem) {
      return projectItem;
    }

    throw new Error(
      "Could not move the SFX into the KOVOSFX bin: " + file.name,
    );
  }

  // Import into KOVOSFX.
  app.project.importFiles([targetPath], true, bin, false);

  // Give Premiere time to register the imported item.
  for (var attempt = 0; attempt < 15; attempt++) {
    projectItem = kovosfxFindItem(bin, targetPath);

    if (projectItem) {
      return projectItem;
    }

    $.sleep(200);
  }

  // It may have imported into another bin.
  projectItem = kovosfxFindItem(root, targetPath);

  if (projectItem) {
    projectItem.moveBin(bin);

    projectItem = kovosfxFindItem(bin, targetPath);

    if (projectItem) {
      return projectItem;
    }
  }

  throw new Error(
    "Premiere could not import or locate this audio file: " +
      file.name +
      ". The format may not be supported.",
  );
}

/* Get the duration of the source audio in seconds. */
function kovosfxGetDuration(projectItem) {
  var inPoint = projectItem.getInPoint();
  var outPoint = projectItem.getOutPoint();

  var duration = outPoint.seconds - inPoint.seconds;

  if (typeof duration !== "number" || !isFinite(duration) || duration <= 0) {
    throw new Error("Could not determine the audio duration.");
  }

  return duration;
}

/* Return true if any audio clip overlaps the proposed interval. */
function kovosfxTrackIsOccupied(track, startTime, endTime) {
  var clips = track.clips;

  for (var i = 0; i < clips.numItems; i++) {
    var clip = clips[i];

    try {
      var clipStart = clip.start.seconds;
      var clipEnd = clip.end.seconds;

      if (clipStart < endTime && clipEnd > startTime) {
        return true;
      }
    } catch (e) {
      /*
       * If clip timing cannot be read, treat the track
       * as occupied rather than risking replacement.
       */
      return true;
    }
  }

  return false;
}

/* Find the first audio track free for the entire SFX duration. */
function kovosfxFindFreeTrack(sequence, startTime, duration) {
  var endTime = startTime + duration;
  var tracks = sequence.audioTracks;

  for (var i = 0; i < tracks.numTracks; i++) {
    if (!kovosfxTrackIsOccupied(tracks[i], startTime, endTime)) {
      return i;
    }
  }

  return -1;
}

function kovosfxInsertAudio(filePath) {
  try {
    if (!app.project) {
      return kovosfxResponse({
        ok: false,
        error: "Open a Premiere Pro project first.",
      });
    }

    var sequence = app.project.activeSequence;

    if (!sequence) {
      return kovosfxResponse({
        ok: false,
        error: "Open or activate a sequence first.",
      });
    }

    if (!filePath) {
      return kovosfxResponse({
        ok: false,
        error: "No audio file was selected.",
      });
    }

    var file = new File(filePath);

    if (!file.exists) {
      return kovosfxResponse({
        ok: false,
        error: "Audio file could not be found.",
      });
    }

    var position = sequence.getPlayerPosition();
    var playheadSeconds = position.seconds;

    if (
      typeof playheadSeconds !== "number" ||
      !isFinite(playheadSeconds) ||
      playheadSeconds < 0
    ) {
      return kovosfxResponse({
        ok: false,
        error: "Could not read the playhead position.",
      });
    }

    var bin = kovosfxGetBin();
    var projectItem = kovosfxGetProjectItem(file, bin);
    var duration = kovosfxGetDuration(projectItem);

    var trackIndex = kovosfxFindFreeTrack(sequence, playheadSeconds, duration);

    if (trackIndex < 0) {
      return kovosfxResponse({
        ok: false,
        error:
          "No audio track is free for the full duration " +
          "of this sound. Add an audio track and try again.",
      });
    }

    var track = sequence.audioTracks[trackIndex];

    /*
     * Use overwriteClip only after confirming the complete
     * insertion interval is clear. This avoids insert-style
     * ripple behavior and protects existing audio.
     */
    if (typeof track.overwriteClip !== "function") {
      return kovosfxResponse({
        ok: false,
        error:
          "This Premiere version does not expose the " +
          "safe audio placement method required by KOVOSFX.",
      });
    }

    var inserted = track.overwriteClip(projectItem, playheadSeconds);

    if (inserted === false) {
      return kovosfxResponse({
        ok: false,
        error:
          "Premiere could not place the sound. " +
          "Your existing audio was not intentionally replaced.",
      });
    }

    return kovosfxResponse({
      ok: true,
      message: "Inserted on A" + (trackIndex + 1) + " at the playhead.",
      track: trackIndex,
      time: playheadSeconds,
      bin: "KOVOSFX",
    });
  } catch (err) {
    return kovosfxResponse({
      ok: false,
      error: String(err),
    });
  }
}
