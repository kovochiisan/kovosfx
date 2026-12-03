(function () {
    'use strict';

    // =========================================
    // KOVOSFX - Main JavaScript
    // =========================================

    var $ = function (id) {
        return document.getElementById(id);
    };

    var fs = null;
    var path = null;
    var csInterface = null;

    var rootFolder = '';
    var sounds = [];
    var favorites = loadFavorites();
    var selectedSound = null;
    var activeSound = null;
    var currentFilter = 'all';
    var currentCategory = 'all';
    var searchQuery = '';
    var toastTimer = null;

    var supported = /\.(wav|mp3|m4a|aac|aiff|aif|ogg|flac|wma)$/i;

    // =========================================
    // INITIALIZATION
    // =========================================

    function init() {
        try {
            if (typeof CSInterface !== 'undefined') {
                csInterface = new CSInterface();
            }
        } catch (e) {
            console.error('KOVOSFX: CSInterface unavailable.', e);
        }

        try {
            if (typeof require === 'function') {
                fs = require('fs');
                path = require('path');
            }
        } catch (e) {
            console.error('KOVOSFX: Node.js unavailable.', e);
        }

        createAudioPlayer();
        bindEvents();
        render();
        updateFooter();
        checkNodeAccess();
    }

    function checkNodeAccess() {
        if (!fs || !path) {
            setStatus('Node.js access unavailable');
            showToast(
                'Node.js is unavailable. Check your CEP manifest settings.'
            );
            return;
        }

        setStatus('No library selected');
    }

    // =========================================
    // AUDIO PLAYER
    // =========================================

    var audio = null;

    function createAudioPlayer() {
        audio = document.createElement('audio');
        audio.preload = 'none';
        audio.style.display = 'none';
        document.body.appendChild(audio);

        audio.addEventListener('ended', function () {
            activeSound = null;
            updateFooter();
        });

        audio.addEventListener('error', function () {
            if (activeSound) {
                showToast('Unable to preview this audio file.');
                $('nowPlayingStatus').textContent = 'Preview failed';
            }

            updateFooter();
        });

        audio.addEventListener('play', updateFooter);
        audio.addEventListener('pause', updateFooter);
    }

    function toFileUrl(filePath) {
        var normalized = String(filePath).replace(/\\/g, '/');

        // Encode individual path segments without encoding separators.
        normalized = normalized.split('/').map(function (segment, index) {
            if (index === 0 && /^[A-Za-z]:$/.test(segment)) {
                return segment;
            }

            try {
                return encodeURIComponent(decodeURIComponent(segment));
            } catch (e) {
                return encodeURIComponent(segment);
            }
        }).join('/');

        if (/^[A-Za-z]:\//.test(normalized)) {
            return 'file:///' + normalized;
        }

        if (normalized.indexOf('//') === 0) {
            return 'file:' + normalized;
        }

        return 'file:///' + normalized.replace(/^\/+/, '');
    }

    function previewSound(sound) {
        if (!sound || !audio) return;

        selectedSound = sound;
        activeSound = sound;

        try {
            audio.pause();
            audio.src = toFileUrl(sound.path);
            audio.load();

            audio.play().then(function () {
                updateFooter();
            }).catch(function (error) {
                console.error('KOVOSFX preview error:', error);
                activeSound = null;
                updateFooter();
                showToast('Preview failed. Check file access and format.');
            });

            $('nowPlayingName').textContent = sound.name;
            $('nowPlayingStatus').textContent = 'Loading preview...';
            updateFooter();
            render();
        } catch (error) {
            console.error('KOVOSFX preview error:', error);
            activeSound = null;
            showToast('Could not preview this sound.');
            updateFooter();
        }
    }

    function stopPreview() {
        if (!audio) return;

        audio.pause();

        try {
            audio.currentTime = 0;
        } catch (e) {}

        activeSound = null;
        updateFooter();
    }

    // =========================================
    // FOLDER SELECTION
    // =========================================

    function chooseFolder() {
        if (!fs || !path) {
            showToast(
                'CEP Node access is unavailable. Check your manifest.'
            );
            return;
        }

        if (!csInterface) {
            showToast('Premiere CEP interface is unavailable.');
            return;
        }

        setStatus('Choose a sound library...');

        csInterface.evalScript(
            'kovosfxChooseFolder()',
            function (result) {
                var folder = String(result || '').trim();

                if (
                    !folder ||
                    folder === 'null' ||
                    folder === 'undefined' ||
                    folder === 'EvalScript error.'
                ) {
                    setStatus(rootFolder ? rootFolder : 'No library selected');
                    return;
                }

                // Remove surrounding quotes if returned by ExtendScript.
                if (
                    folder.length >= 2 &&
                    folder.charAt(0) === '"' &&
                    folder.charAt(folder.length - 1) === '"'
                ) {
                    folder = folder.slice(1, -1);
                }

                folder = folder.replace(/\0/g, '');

                try {
                    if (!fs.existsSync(folder)) {
                        setStatus('Folder could not be accessed');
                        showToast('The selected folder could not be accessed.');
                        return;
                    }

                    if (!fs.statSync(folder).isDirectory()) {
                        showToast('Please select a folder.');
                        return;
                    }
                } catch (error) {
                    console.error('KOVOSFX folder error:', error);
                    setStatus('Folder access failed');
                    showToast('Unable to access the selected folder.');
                    return;
                }

                rootFolder = folder;
                selectedSound = null;
                activeSound = null;

                if (audio) {
                    audio.pause();
                    audio.removeAttribute('src');
                    audio.load();
                }

                $('libraryStatus').textContent = folder;
                $('statusDot').classList.add('ready');

                scanFolder(folder);
            }
        );
    }

    // =========================================
    // RECURSIVE SUBFOLDER SCANNING
    // =========================================

    function scanFolder(folder) {
        if (!fs || !path) {
            showToast('Node.js access is unavailable.');
            return;
        }

        var counter = 0;
        var scanErrors = 0;
        var previousFolder = rootFolder;

        rootFolder = folder;
        sounds = [];

        function walk(directory) {
            var entries;

            try {
                entries = fs.readdirSync(directory, {
                    withFileTypes: true
                });
            } catch (error) {
                scanErrors++;
                console.error(
                    'KOVOSFX could not read folder:',
                    directory,
                    error
                );
                return;
            }

            entries.forEach(function (entry) {
                var fullPath = path.join(directory, entry.name);

                if (entry.isDirectory()) {
                    // Ignore hidden folders.
                    if (entry.name.charAt(0) !== '.') {
                        walk(fullPath);
                    }
                    return;
                }

                if (!entry.isFile() || !supported.test(entry.name)) {
                    return;
                }

                var relativePath = path.relative(rootFolder, fullPath);
                var parts = relativePath.split(path.sep);
                var folders = parts.slice(0, -1);

                sounds.push({
                    id: fullPath,
                    path: fullPath,
                    name: path.basename(
                        entry.name,
                        path.extname(entry.name)
                    ).replace(/[_-]+/g, ' '),
                    filename: entry.name,
                    category: folders.length
                        ? folders.join(' / ')
                        : 'Uncategorized',
                    size: safeSize(fullPath),
                    added: counter++
                });
            });
        }

        try {
            walk(folder);

            refreshCategories();
            render();
            updateFooter();

            if (sounds.length > 0) {
                setStatus(sounds.length + ' sounds loaded');
                showToast('Loaded ' + sounds.length + ' sound effects.');
            } else if (scanErrors > 0) {
                setStatus('Unable to read some folders');
                showToast(
                    'Folder access failed. Check the CEP console for errors.'
                );
            } else {
                setStatus('No supported audio files found');
                showToast(
                    'No WAV, MP3, M4A, AAC, AIFF, OGG, FLAC, or WMA files found.'
                );
            }
        } catch (error) {
            console.error('KOVOSFX scan failed:', error);

            // Keep the chosen folder so the user can retry.
            rootFolder = folder || previousFolder;

            setStatus('Folder scan failed');
            showToast('Scan error: ' + String(error));
        }
    }

    function safeSize(filePath) {
        try {
            return fs.statSync(filePath).size;
        } catch (e) {
            return 0;
        }
    }

    // =========================================
    // CATEGORIES
    // =========================================

    function refreshCategories() {
        var select = $('categorySelect');
        if (!select) return;

        var previousValue = currentCategory;
        var categories = {};

        sounds.forEach(function (sound) {
            categories[sound.category] = true;
        });

        select.innerHTML = '';

        var allOption = document.createElement('option');
        allOption.value = 'all';
        allOption.textContent = 'All Categories';
        select.appendChild(allOption);

        Object.keys(categories).sort().forEach(function (category) {
            var option = document.createElement('option');
            option.value = category;
            option.textContent = category;
            select.appendChild(option);
        });

        if (
            previousValue !== 'all' &&
            categories[previousValue]
        ) {
            select.value = previousValue;
            currentCategory = previousValue;
        } else {
            select.value = 'all';
            currentCategory = 'all';
        }
    }

    // =========================================
    // SEARCH AND FILTERS
    // =========================================

    function getVisibleSounds() {
        var query = searchQuery.toLowerCase().trim();

        return sounds.filter(function (sound) {
            var matchesSearch = !query ||
                sound.name.toLowerCase().indexOf(query) !== -1 ||
                sound.filename.toLowerCase().indexOf(query) !== -1 ||
                sound.category.toLowerCase().indexOf(query) !== -1;

            var matchesCategory =
                currentCategory === 'all' ||
                sound.category === currentCategory;

            var matchesFilter =
                currentFilter !== 'favorites' ||
                favorites.indexOf(sound.path) !== -1;

            return matchesSearch && matchesCategory && matchesFilter;
        });
    }

    function bindEvents() {
        var selectFolderBtn = $('selectFolderBtn');
        var emptySelectFolderBtn = $('emptySelectFolderBtn');
        var searchInput = $('searchInput');
        var clearSearchBtn = $('clearSearchBtn');
        var categorySelect = $('categorySelect');
        var stopButton = $('stopPreviewBtn');
        var insertButton = $('insertBtn');
        var settingsButton = $('settingsBtn');

        if (selectFolderBtn) {
            selectFolderBtn.addEventListener('click', chooseFolder);
        }

        if (emptySelectFolderBtn) {
            emptySelectFolderBtn.addEventListener('click', chooseFolder);
        }

        if (searchInput) {
            searchInput.addEventListener('input', function () {
                searchQuery = searchInput.value || '';
                render();
            });
        }

        if (clearSearchBtn) {
            clearSearchBtn.addEventListener('click', function () {
                if (searchInput) {
                    searchInput.value = '';
                    searchQuery = '';
                    searchInput.focus();
                }
                render();
            });
        }

        if (categorySelect) {
            categorySelect.addEventListener('change', function () {
                currentCategory = categorySelect.value;
                render();
            });
        }

        document.querySelectorAll('.tab[data-filter]').forEach(function (tab) {
            tab.addEventListener('click', function () {
                currentFilter = tab.getAttribute('data-filter') || 'all';

                document.querySelectorAll('.tab[data-filter]').forEach(
                    function (otherTab) {
                        otherTab.classList.toggle(
                            'active',
                            otherTab === tab
                        );
                    }
                );

                render();
            });
        });

        if (stopButton) {
            stopButton.addEventListener('click', stopPreview);
        }

        if (insertButton) {
            insertButton.addEventListener('click', function () {
                insertSound(selectedSound);
            });
        }

        if (settingsButton) {
            settingsButton.addEventListener('click', function () {
                showToast(
                    'Choose a library folder to load your sound effects.'
                );
            });
        }

        // Handle sound cards, preview, and favorite buttons.
        var soundList = $('soundList');

        if (soundList) {
            soundList.addEventListener('click', function (event) {
                var favoriteButton = event.target.closest('[data-favorite]');
                var previewButton = event.target.closest('[data-preview]');
                var soundRow = event.target.closest('[data-sound-id]');

                if (favoriteButton) {
                    event.stopPropagation();
                    toggleFavorite(favoriteButton.getAttribute('data-favorite'));
                    return;
                }

                if (previewButton) {
                    event.stopPropagation();
                    selectSoundById(
                        previewButton.getAttribute('data-preview'),
                        true
                    );
                    return;
                }

                if (soundRow) {
                    selectSoundById(
                        soundRow.getAttribute('data-sound-id'),
                        false
                    );
                }
            });

            soundList.addEventListener('dblclick', function (event) {
                var soundRow = event.target.closest('[data-sound-id]');

                if (soundRow) {
                    var sound = findSound(
                        soundRow.getAttribute('data-sound-id')
                    );

                    if (sound) {
                        selectedSound = sound;
                        insertSound(sound);
                    }
                }
            });
        }
    }

    function selectSoundById(id, shouldPreview) {
        var sound = findSound(id);
        if (!sound) return;

        selectedSound = sound;

        if (shouldPreview) {
            previewSound(sound);
        } else {
            render();
            updateFooter();
        }
    }

    function findSound(id) {
        for (var i = 0; i < sounds.length; i++) {
            if (sounds[i].id === id || sounds[i].path === id) {
                return sounds[i];
            }
        }

        return null;
    }

    // =========================================
    // FAVORITES
    // =========================================

    function loadFavorites() {
        try {
            var saved = localStorage.getItem('kovosfx_favorites');
            var parsed = saved ? JSON.parse(saved) : [];

            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function saveFavorites() {
        try {
            localStorage.setItem(
                'kovosfx_favorites',
                JSON.stringify(favorites)
            );
        } catch (e) {
            console.error('KOVOSFX could not save favorites:', e);
        }
    }

    function toggleFavorite(filePath) {
        var index = favorites.indexOf(filePath);

        if (index === -1) {
            favorites.push(filePath);
        } else {
            favorites.splice(index, 1);
        }

        saveFavorites();
        render();
    }

    // =========================================
    // RENDER SOUND LIST
    // =========================================

    function render() {
        var list = $('soundList');
        if (!list) return;

        var visibleSounds = getVisibleSounds();

        list.innerHTML = '';

        var resultsCount = $('resultsCount');
        if (resultsCount) {
            resultsCount.textContent =
                visibleSounds.length +
                (visibleSounds.length === 1 ? ' sound' : ' sounds');
        }

        var resultsLabel = $('resultsLabel');
        if (resultsLabel) {
            resultsLabel.textContent =
                currentFilter === 'favorites'
                    ? 'FAVORITE SOUNDS'
                    : 'SOUND EFFECTS';
        }

        updateTabCounts();

        if (!visibleSounds.length) {
            var empty = document.createElement('div');
            empty.className = 'empty-state';

            var icon = document.createElement('div');
            icon.className = 'empty-icon';
            icon.textContent = '♫';

            var heading = document.createElement('h2');
            var paragraph = document.createElement('p');

            if (!sounds.length) {
                heading.textContent = 'Your library starts here';
                paragraph.textContent =
                    'Select a folder containing your sound effects to get started.';

                var browseButton = document.createElement('button');
                browseButton.className = 'primary-button';
                browseButton.textContent = 'Browse Sound Library';
                browseButton.addEventListener('click', chooseFolder);

                empty.appendChild(icon);
                empty.appendChild(heading);
                empty.appendChild(paragraph);
                empty.appendChild(browseButton);
            } else {
                heading.textContent = 'No sounds found';
                paragraph.textContent =
                    currentFilter === 'favorites'
                        ? 'You have no matching favorites.'
                        : 'Try a different search or category.';

                empty.appendChild(icon);
                empty.appendChild(heading);
                empty.appendChild(paragraph);
            }

            list.appendChild(empty);
            return;
        }

        visibleSounds.forEach(function (sound) {
            var row = document.createElement('div');
            row.className = 'sound-item';
            row.setAttribute('data-sound-id', sound.id);
            row.title = sound.path;

            if (selectedSound && selectedSound.id === sound.id) {
                row.classList.add('selected');
            }

            var main = document.createElement('div');
            main.className = 'sound-main';

            var icon = document.createElement('div');
            icon.className = 'sound-icon';
            icon.textContent = '♫';

            var details = document.createElement('div');
            details.className = 'sound-details';

            var name = document.createElement('strong');
            name.className = 'sound-name';
            name.textContent = sound.name;

            var metadata = document.createElement('span');
            metadata.className = 'sound-category';
            metadata.textContent =
                sound.category + ' · ' + formatSize(sound.size);

            var actions = document.createElement('div');
            actions.className = 'sound-actions';

            var favoriteButton = document.createElement('button');
            favoriteButton.className = 'icon-button favorite-button';
            favoriteButton.setAttribute('data-favorite', sound.path);
            favoriteButton.title = 'Toggle favorite';
            favoriteButton.textContent =
                favorites.indexOf(sound.path) !== -1 ? '★' : '☆';

            if (favorites.indexOf(sound.path) !== -1) {
                favoriteButton.classList.add('is-favorite');
            }

            var previewButton = document.createElement('button');
            previewButton.className = 'preview-button';
            previewButton.setAttribute('data-preview', sound.id);
            previewButton.title = 'Preview sound';
            previewButton.textContent =
                activeSound && activeSound.id === sound.id && !audio.paused
                    ? 'Ⅱ'
                    : '▶';

            details.appendChild(name);
            details.appendChild(metadata);

            main.appendChild(icon);
            main.appendChild(details);

            actions.appendChild(favoriteButton);
            actions.appendChild(previewButton);

            row.appendChild(main);
            row.appendChild(actions);

            list.appendChild(row);
        });
    }

    function updateTabCounts() {
        var allTab = document.querySelector('.tab[data-filter="all"]');
        var favoritesTab = document.querySelector(
            '.tab[data-filter="favorites"]'
        );

        if (allTab) {
            allTab.textContent = 'All Sounds (' + sounds.length + ')';
        }

        if (favoritesTab) {
            var count = sounds.filter(function (sound) {
                return favorites.indexOf(sound.path) !== -1;
            }).length;

            favoritesTab.textContent = 'Favorites (' + count + ')';
        }
    }

    function formatSize(bytes) {
        if (!bytes || bytes < 0) return 'Unknown size';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) {
            return (bytes / 1024).toFixed(1) + ' KB';
        }

        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    // =========================================
    // INSERT AUDIO INTO PREMIERE
    // =========================================

    function insertSound(sound) {
        if (!sound) {
            showToast('Select a sound effect first.');
            return;
        }

        if (!csInterface) {
            showToast('Premiere CEP interface is unavailable.');
            return;
        }

        if (!fs || !fs.existsSync(sound.path)) {
            showToast('The selected audio file could not be found.');
            return;
        }

        showToast('Sending audio to Premiere Pro...');

        var escapedPath = sound.path
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '')
            .replace(/\n/g, '');

        var script =
            "kovosfxInsertAudio('" + escapedPath + "', 0)";

        csInterface.evalScript(script, function (result) {
            var response;

            try {
                response = JSON.parse(result);
            } catch (e) {
                console.error('KOVOSFX insertion response:', result);
                showToast(
                    'Premiere did not return a valid insertion response.'
                );
                return;
            }

            if (response && response.ok) {
                showToast(response.message || 'Audio inserted.');
            } else {
                showToast(
                    response && response.error
                        ? response.error
                        : 'Could not insert the audio.'
                );
            }
        });
    }

    // =========================================
    // UI HELPERS
    // =========================================

    function setStatus(message) {
        var status = $('libraryStatus');

        if (status) {
            status.textContent = message;
            status.title = message;
        }
    }

    function updateFooter() {
        var nowPlayingName = $('nowPlayingName');
        var nowPlayingStatus = $('nowPlayingStatus');
        var playingIndicator = $('playingIndicator');
        var stopButton = $('stopPreviewBtn');
        var insertButton = $('insertBtn');

        if (activeSound && audio && !audio.paused) {
            if (nowPlayingName) {
                nowPlayingName.textContent = activeSound.name;
            }

            if (nowPlayingStatus) {
                nowPlayingStatus.textContent = 'Playing preview';
            }

            if (playingIndicator) {
                playingIndicator.classList.add('playing');
            }
        } else {
            if (nowPlayingName) {
                nowPlayingName.textContent = selectedSound
                    ? selectedSound.name
                    : 'Nothing playing';
            }

            if (nowPlayingStatus) {
                nowPlayingStatus.textContent = selectedSound
                    ? 'Selected · ' + selectedSound.category
                    : 'Preview a sound to listen';
            }

            if (playingIndicator) {
                playingIndicator.classList.remove('playing');
            }
        }

        if (stopButton) {
            stopButton.disabled = !(
                audio &&
                audio.src &&
                !audio.paused
            );
        }

        if (insertButton) {
            insertButton.disabled = !selectedSound;
        }
    }

    function showToast(message) {
        var toast = $('toast');
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add('visible');

        if (toastTimer) {
            clearTimeout(toastTimer);
        }

        toastTimer = setTimeout(function () {
            toast.classList.remove('visible');
        }, 3500);
    }

    // =========================================
    // START
    // =========================================

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
