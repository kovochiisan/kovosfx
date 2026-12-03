function kovosfxChooseFolder() {
    try {
        var folder = Folder.selectDialog(
            "Choose your KOVOSFX sound effects folder"
        );

        return folder ? folder.fsName : "";
    } catch (e) {
        return "";
    }
}

function kovosfxGetHostInfo() {
    try {
        if (!app.project) {
            return JSON.stringify({
                ok: false,
                error: "Open a Premiere Pro project first."
            });
        }

        var seq = app.project.activeSequence;

        return JSON.stringify({
            ok: true,
            project: app.project.name || "",
            sequence: seq ? seq.name : ""
        });
    } catch (e) {
        return JSON.stringify({
            ok: false,
            error: String(e)
        });
    }
}

function kovosfxInsertAudio(filePath, trackIndex) {
    try {
        if (!app.project) {
            return JSON.stringify({
                ok: false,
                error: "Open a Premiere Pro project first."
            });
        }

        var seq = app.project.activeSequence;

        if (!seq) {
            return JSON.stringify({
                ok: false,
                error: "Open or activate a sequence first."
            });
        }

        if (!filePath) {
            return JSON.stringify({
                ok: false,
                error: "No audio file was selected."
            });
        }

        var file = new File(filePath);

        if (!file.exists) {
            return JSON.stringify({
                ok: false,
                error: "Audio file could not be found."
            });
        }

        var root = app.project.rootItem;
        var projectItem = null;
        var targetPath = file.fsName;

        function findItem(item) {
            if (!item) return null;

            try {
                if (
                    item.getMediaPath &&
                    item.getMediaPath() === targetPath
                ) {
                    return item;
                }
            } catch (e) {}

            try {
                var children = item.children;

                for (var i = 0; i < children.numItems; i++) {
                    var found = findItem(children[i]);

                    if (found) return found;
                }
            } catch (e2) {}

            return null;
        }

        projectItem = findItem(root);

        if (!projectItem) {
            app.project.importFiles(
                [targetPath],
                true,
                root,
                false
            );

            projectItem = findItem(root);

            if (!projectItem) {
                return JSON.stringify({
                    ok: false,
                    error: "Premiere could not locate the imported audio. Try importing it manually."
                });
            }
        }

        var tracks = seq.audioTracks;
        var index = parseInt(trackIndex, 10);

        if (isNaN(index) || index < 0) {
            index = 0;
        }

        if (index >= tracks.numTracks) {
            return JSON.stringify({
                ok: false,
                error: "The selected audio track does not exist."
            });
        }

        var playheadSeconds = 0;

        try {
            var position = seq.getPlayerPosition();
            playheadSeconds = position.seconds;
        } catch (e3) {
            return JSON.stringify({
                ok: false,
                error: "Could not read the playhead position."
            });
        }

        if (
            typeof playheadSeconds !== "number" ||
            !isFinite(playheadSeconds) ||
            playheadSeconds < 0
        ) {
            return JSON.stringify({
                ok: false,
                error: "The playhead position is invalid."
            });
        }

        tracks[index].insertClip(projectItem, playheadSeconds);

        return JSON.stringify({
            ok: true,
            message: "Inserted audio on A" + (index + 1) + ".",
            track: index,
            time: playheadSeconds
        });

    } catch (err) {
        return JSON.stringify({
            ok: false,
            error: String(err)
        });
    }
}
