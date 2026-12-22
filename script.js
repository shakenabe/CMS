const defaultSettings = {
    deviceName:'このPC・ブラウザ', displaySettingsScope:'device', librarySettingsScope:'account',
    theme: 'modern', bgPosition: 'center', bgSize: 'cover', bgOpacity: 50, nicoBoost: 1.0, settingAssist: false, artworkBackgroundMode: null, artworkBlur: null,
    baseFontSize: 100, pcLeftWidth: 350, desktopLeftRatio: 36, desktopFolderWidth: 260, desktopPlayerWidth: 480, desktopPlayerHeight: 360, desktopControlsHeight: 200, desktopTrackHeight: 76, showClock: true, clockFeatureV1: true, clockType: 'digital1', pocketClockType: 'digital1', showThumbnails: true,
    performanceMode: false, dataSaverMode: false, colorMode: 'system',
    customColorEnabled: false, customColorScope: 'main', customPanelColorEnabled: false, customWindowColorEnabled: false, customAccentColor: '#00aaff', customBorderColor: '#ffffff', blurBaseColor: '#000000',
    pocketAlwaysOn: false, pocketSwipeUnlock: true, pocketUseBackground: false, pocketBgDim: 35, pocketFullscreenMode: 'browser', pocketVolume: 100, pocketPanelOpacity: 28, settingsSchemaVersion: 2,
    pocketBgManual: false, pocketBgX: 50, pocketBgY: 50, pocketBgScale: 100,
    pocketShowClock: true, pocketShowArt: true, pocketShowTitle: true, pocketShowProgress: true, pocketShowControls: true, pocketShowUnlock: true,
    pocketLayout: {}, pocketLayoutScale: {}, forcePcLayout: false,
    musicMode: false, showRecommendationLauncher: true, autoScrollActiveTrack: true, vocaloidCollectionEnabled: false, vocaloidGroupMode: 'videos',
    recommendationEnabled: true, recommendationLaunchBehavior: 'panel', recommendationLaunchScope: 'library', recommendationProfile: 'standard', recommendationLength: 20, recommendationMode: 'smartRandom', recommendationConfirmBeforePlay: true, recommendationExcludedTags: [], recommendationExcludedFolders: [],
    windowMode: false, windowPositions: {}, windowStates: {}, windowColorsLinked: true,
    windowPanelColor: '#000000', windowPanelAlpha: 55, windowTitleColor: '#1f4f8f', windowTitleAlpha: 100,
    defaultSortOrder: 'newest', useFirebase: false, resumeLastPlayback: true, desktopPanelHeights: {}
};
const MOBILE_LAYOUT_MAX = 900;
const TABLET_LAYOUT_MAX = 1100;
let appSettings = { ...defaultSettings };

let allItems = [];
let folderSettings = [];
let folderSettingsByName = new Map();
let musicLibrary =[];
let currentFolderId = null;
let currentSortOrder = 'newest';
let currentSearchQuery = "";
let excludeNico = false;
let currentVocaloidGroup = null;

let currentPlaylist =[];
let currentIndex = 0;
let isPlaying = false;
let playbackIntent = 'stopped';
let playbackMediaState = 'idle';
let currentPlayingItem = null;
let currentPlaybackContext = null;
let restoringRankedSession = null;
let recommendationAttempt = null;
let recommendationLoadSerial = 0;
let completionInFlight = false;
let activeRecommendationQueue = null;

let ytPlayer = null;
let isTransitioning = false;

let nicoDuration = 0;
let nicoCurrentTime = 0;
let nicoEndedFlag = false;
let nicoPlayerReady = false;
let nicoPlaybackStarted = false;
let nicoPendingSeekSeconds = null;
let nicoSeekAttemptCount = 0;
let nicoSeekLastSentAt = 0;

let resizeTimer;
let progressInterval;
let windowZCounter = 200;
let pendingTouchTrackTimer = null;
let suppressNextTouchTrackClick = false;
let lastTrackPointerType = 'mouse';
let userTrackScrollHoldUntil = 0;

let currentRenderedCount = 0;
const RENDER_CHUNK_SIZE = 50;
const TRACK_VIRTUAL_THRESHOLD = 300;
const TRACK_VIRTUAL_OVERSCAN = 30;
let currentRenderSongs =[];
let trackVirtualStart = -1;
let trackVirtualEnd = -1;
let trackVirtualRowHeight = 76;
let trackVirtualFrame = 0;
let searchRenderTimer = 0;
let marqueeUpdateTimer = 0;
let marqueeResizeObserver = null;
let marqueeUpdateGeneration = 0;
let statsHistoryPlaylist = [];
let statsTopPlaylist = [];
let latestStatsHistoryData = { events: [], source: 'library', days: 90 };
let analysisExportDirectoryHandle = null;
let analysisExportWriteInProgress = false;
let analysisExportAutoTimer = 0;
let analysisExportNextAttemptAt = 0;
const ANALYSIS_EXPORT_FILE_NAME = 'cms_analysis_export.json';
const ANALYSIS_EXPORT_INTERVAL_MS = 60 * 60 * 1000;
const ANALYSIS_EXPORT_DB_NAME = 'cms-analysis-export';
const ANALYSIS_EXPORT_DB_STORE = 'destinations';
const ANALYSIS_EXPORT_LAST_SAVED_KEY = 'cms_analysis_export_last_saved_at';
let lastPlaybackStateSavedAt = 0;
let suppressSessionSave = false;
let hasCustomBackgroundImage = false;
const CMS_PLAYER_SESSION_KEY = 'cms_player_last_playback_v2';
const CMS_PLAYER_SESSION_LEGACY_KEY = 'cms_player_last_playback_v1';

// 編集モード管理
let isEditMode = false;
let selectedItems = new Set();
let pendingLibraryDeletedIds = new Set();

const importScreen = document.getElementById('import-screen');
const readyScreen = document.getElementById('ready-screen');
const mainApp = document.getElementById('main-app');
const folderListEl = document.getElementById('widget-folder-list');
const trackListEl = document.getElementById('widget-track-list');

function markUserTrackScrollHold(duration = 1800) {
    if (Date.now() < (window.__cmsAutoTrackScrollUntil || 0)) return;
    userTrackScrollHoldUntil = Date.now() + duration;
}

function canAutoScrollActiveTrack() {
    return appSettings.autoScrollActiveTrack !== false && Date.now() >= userTrackScrollHoldUntil;
}

// 無音オーディオ
let silentAudio = null;
let playbackRecoveryTimers = [];
let playbackWatchdogWorker = null;
let playbackWatchdogTimer = 0;
let playbackWatchdogToken = '';
let playbackExpectedEndAt = 0;
let playbackWatchdogLastRefreshAt = 0;
let playbackWatchdogLastClockTime = 0;
let playbackWatchdogLastDuration = 0;
let playbackWatchdogLastRate = 1;
let playbackDeadlineTrusted = false;
let backgroundPlaybackSetup = false;
const PLAYBACK_WATCHDOG_RETRY_MS = 5000;
const PLAYBACK_BUFFERING_MAX_GRACE_MS = 45000;
function setupBackgroundPlayback() {
    if (!silentAudio) {
        const silentWav = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
        silentAudio = new Audio(silentWav); silentAudio.loop = true; silentAudio.volume = 0.01;
    }
    if (backgroundPlaybackSetup) return;
    backgroundPlaybackSetup = true;
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === 'visible') {
            reconcilePlaybackDeadline('visibility-return');
            updateProgress();
            if (playbackIntent === 'playing') schedulePlaybackRecovery();
        } else if (playbackIntent === 'playing' && currentPlayingItem) {
            // Capture a fresh end deadline before Chrome starts throttling this tab.
            armPlaybackWatchdog(true);
            startSilentAudio();
        }
    });
    window.addEventListener('focus', () => reconcilePlaybackDeadline('window-focus'));
    window.addEventListener('pageshow', () => reconcilePlaybackDeadline('page-show'));
    window.addEventListener('online', () => reconcilePlaybackDeadline('online'));
    document.addEventListener('resume', () => reconcilePlaybackDeadline('document-resume'));
    window.addEventListener('pagehide', () => {
        if (playbackIntent === 'playing' && currentPlayingItem) {
            armPlaybackWatchdog(true);
            savePlaybackState({ force: true, currentTime: getPlaybackClock().currentTime });
        }
    });
    ensurePlaybackWatchdogWorker();
}
function startSilentAudio() { if (silentAudio && silentAudio.paused) silentAudio.play().catch(e => {}); }
function stopSilentAudio() { if (silentAudio && !silentAudio.paused) silentAudio.pause(); }

function resumeCurrentPlayback() {
    if (playbackIntent !== 'playing' || !currentPlayingItem) return;
    if (currentPlayingItem.site === 'youtube' && ytPlayer && typeof ytPlayer.playVideo === 'function') {
        try { if (typeof ytPlayer.getPlayerState !== 'function' || ytPlayer.getPlayerState() !== 1) ytPlayer.playVideo(); } catch (_) {}
    } else if (currentPlayingItem.site === 'niconico') {
        const iframe = document.getElementById('nico-player');
        if (iframe?.contentWindow) iframe.contentWindow.postMessage({ sourceConnectorType: 1, playerId: "1", eventName: "play" }, 'https://embed.nicovideo.jp');
    }
    startSilentAudio();
}

function schedulePlaybackRecovery() {
    playbackRecoveryTimers.forEach(clearTimeout); playbackRecoveryTimers = [];
    [250, 900, 1800].forEach(delay => playbackRecoveryTimers.push(setTimeout(resumeCurrentPlayback, delay)));
}

function ensurePlaybackWatchdogWorker() {
    if (playbackWatchdogWorker || typeof Worker === 'undefined') return playbackWatchdogWorker;
    try {
        playbackWatchdogWorker = new Worker('playback-watchdog.js');
        playbackWatchdogWorker.onmessage = event => {
            if (event.data?.type === 'deadline') reconcilePlaybackDeadline('worker', event.data.token);
        };
    } catch (_) {
        playbackWatchdogWorker = null;
    }
    return playbackWatchdogWorker;
}

function cancelPlaybackWatchdog() {
    clearTimeout(playbackWatchdogTimer);
    playbackWatchdogTimer = 0;
    playbackExpectedEndAt = 0;
    playbackWatchdogLastRefreshAt = 0;
    playbackWatchdogLastClockTime = 0;
    playbackWatchdogLastDuration = 0;
    playbackWatchdogLastRate = 1;
    playbackDeadlineTrusted = false;
    if (playbackWatchdogWorker) playbackWatchdogWorker.postMessage({ type: 'cancel', token: playbackWatchdogToken });
}

function getPlaybackClock() {
    if (!currentPlayingItem) return { currentTime: 0, duration: 0, playbackRate: 1, valid: false, ended: false };
    if (currentPlayingItem.site === 'youtube' && ytPlayer) {
        try {
            const currentTime = Number(ytPlayer.getCurrentTime?.()) || 0;
            const liveDuration = Number(ytPlayer.getDuration?.()) || 0;
            const duration = liveDuration || Number(currentPlayingItem.duration) || 0;
            const playbackRate = Math.max(0.1, Number(ytPlayer.getPlaybackRate?.()) || 1);
            const state = Number(ytPlayer.getPlayerState?.());
            return { currentTime, duration, playbackRate, playerState: state, valid: duration > 5, liveDuration: liveDuration > 5, ended: Boolean(window.YT && state === YT.PlayerState.ENDED) };
        } catch (_) {}
    }
    if (currentPlayingItem.site === 'niconico') {
        const hasLiveDuration = nicoDuration > 5;
        const duration = hasLiveDuration ? nicoDuration : (Number(currentPlayingItem.duration) || 0);
        return { currentTime: Math.max(0, nicoCurrentTime), duration, playbackRate: 1, valid: duration > 5, liveDuration: hasLiveDuration, ended: nicoEndedFlag };
    }
    return { currentTime: 0, duration: Number(currentPlayingItem.duration) || 0, playbackRate: 1, valid: false, ended: false };
}

function isYouTubePlayerState(state, name) {
    return Boolean(window.YT?.PlayerState) && state === window.YT.PlayerState[name];
}

function schedulePlaybackWatchdogWake(deadline, token = playbackWatchdogToken) {
    if (!token || !Number.isFinite(Number(deadline))) return;
    clearTimeout(playbackWatchdogTimer);
    playbackWatchdogTimer = setTimeout(() => reconcilePlaybackDeadline('page-timer', token), Math.max(1000, Number(deadline) - Date.now()));
    ensurePlaybackWatchdogWorker()?.postMessage({ type: 'arm', token, deadline: Number(deadline) });
}

function armPlaybackWatchdog(force = false) {
    if (playbackIntent !== 'playing' || !currentPlayingItem || !playbackWatchdogToken) return;
    const now = Date.now();
    if (!force && now - playbackWatchdogLastRefreshAt < 5000) return;
    const clock = getPlaybackClock();
    if (!clock.valid || clock.duration <= clock.currentTime) return;
    const clockAdvanced = clock.currentTime > playbackWatchdogLastClockTime + 0.2;
    const durationChanged = Math.abs(clock.duration - playbackWatchdogLastDuration) > 1;
    const rateChanged = Math.abs(clock.playbackRate - playbackWatchdogLastRate) > 0.01;
    const playerJustConfirmed = currentPlayingItem.site === 'youtube'
        && isYouTubePlayerState(clock.playerState, 'PLAYING')
        && !playbackDeadlineTrusted;
    // A hidden iframe can expose the same frozen currentTime on every timer tick.
    // Do not slide the expected end farther into the future unless its clock moved.
    if (!force && !clockAdvanced && !durationChanged && !rateChanged && !playerJustConfirmed) return;
    playbackWatchdogLastRefreshAt = now;
    playbackWatchdogLastClockTime = clock.currentTime;
    playbackWatchdogLastDuration = clock.duration;
    playbackWatchdogLastRate = clock.playbackRate;
    playbackDeadlineTrusted = currentPlayingItem.site === 'niconico'
        ? Boolean(clock.liveDuration)
        : isYouTubePlayerState(clock.playerState, 'PLAYING');
    playbackExpectedEndAt = now + ((clock.duration - clock.currentTime) / clock.playbackRate) * 1000;
    const deadline = playbackExpectedEndAt + (currentPlayingItem.site === 'niconico' ? 10000 : 6000);
    const token = playbackWatchdogToken;
    schedulePlaybackWatchdogWake(deadline, token);
}

async function completeWebPlayback(reason, token = playbackWatchdogToken) {
    if (!currentPlayingItem || token !== playbackWatchdogToken || isTransitioning || completionInFlight) return;
    const completed = currentPlayingItem;
    const serial = recommendationLoadSerial;
    const attempt = recommendationAttempt;
    completionInFlight = true;
    try {
    sampleWebListening();
    const uncertain=/deadline|timeout|unreachable/i.test(reason);
    try {
        if(uncertain) await markPlaybackPartial(completed,attempt); else await markPlaybackCompleted(completed, attempt);
    } catch (error) { console.warn('[playback] history not saved', error); }
    if (serial !== recommendationLoadSerial || token !== playbackWatchdogToken || completed !== currentPlayingItem) return;
    cancelPlaybackWatchdog();
    stopProgressTimer();
    if (currentPlayingItem.site === 'niconico') nicoEndedFlag = true;
    playNextVideo(reason);
    } catch (error) { console.error('[recommendation] count failed', error); }
    finally { completionInFlight = false; }
}

let playbackErrorSkipTimer = 0, consecutivePlaybackFailures = 0;
function schedulePlaybackErrorSkip(delay = 5000) {
    if (delay < 45000) playbackMediaState = 'error';
    const serial = recommendationLoadSerial;
    clearTimeout(playbackErrorSkipTimer);
    playbackErrorSkipTimer = setTimeout(() => {
        if (serial !== recommendationLoadSerial || !currentPlayingItem || playbackIntent !== 'playing' || playbackMediaState === 'playing') return;
        consecutivePlaybackFailures++;
        if (consecutivePlaybackFailures >= Math.max(1,currentPlaylist.length)) {
            playbackIntent = 'paused'; playbackMediaState = 'error'; isPlaying = false;
            stopProgressTimer(); stopSilentAudio(); cancelPlaybackWatchdog(); updatePlayPauseIcon();
            window.CmsUI?.notify?.('再生できない曲が続いたため停止しました。接続状態を確認して再生してください。',{type:'warning'});
            return;
        }
        window.CmsUI?.notify?.('この曲を再生できないため、次の曲へ進みます。',{type:'warning'});
        playNextVideo();
    }, delay);
}

function reconcilePlaybackDeadline(reason = 'reconcile', token = playbackWatchdogToken) {
    if (playbackIntent !== 'playing' || !currentPlayingItem || !playbackWatchdogToken || token !== playbackWatchdogToken) return;
    const clock = getPlaybackClock();
    const nearEnd = clock.valid && clock.currentTime >= Math.max(0, clock.duration - 1.2);
    if (clock.ended || nearEnd) {
        completeWebPlayback(reason, token);
        return;
    }
    const now = Date.now();
    if (!playbackExpectedEndAt) {
        armPlaybackWatchdog(true);
        return;
    }
    if (now < playbackExpectedEndAt) {
        schedulePlaybackWatchdogWake(playbackExpectedEndAt + (currentPlayingItem.site === 'niconico' ? 10000 : 6000), token);
        return;
    }
    if (currentPlayingItem.site === 'niconico' && clock.liveDuration) {
        // The iframe's play-time events can stop while this tab is throttled.
        // Its persisted deadline is therefore the recovery source of truth.
        completeWebPlayback(`${reason}-nico-deadline`, token);
        return;
    } else if (currentPlayingItem.site === 'niconico') {
        // An old saved duration is not sufficient evidence to cut a video.
        // Wait for the iframe's live duration or its formal ended event.
        armPlaybackWatchdog(true);
        return;
    }
    if (currentPlayingItem.site === 'youtube') {
        const playerIsPlaying = isYouTubePlayerState(clock.playerState, 'PLAYING');
        const playerIsBuffering = isYouTubePlayerState(clock.playerState, 'BUFFERING');
        if (playbackDeadlineTrusted && playbackIntent === 'playing' && !playerIsBuffering) {
            // A trusted deadline was captured while the player was actually
            // advancing. Hidden tabs and sleeping devices may later report a
            // frozen PAUSED/CUED state, so finish exactly once by token.
            completeWebPlayback(`${reason}-youtube-background-deadline`, token);
            return;
        }
        if (playerIsBuffering && playbackDeadlineTrusted
            && now >= playbackExpectedEndAt + PLAYBACK_BUFFERING_MAX_GRACE_MS) {
            completeWebPlayback(`${reason}-youtube-buffering-timeout`, token);
            return;
        }
        if (playerIsPlaying && !playbackDeadlineTrusted) {
            armPlaybackWatchdog(true);
            return;
        }
        if (document.visibilityState === 'visible' && clock.valid) {
            armPlaybackWatchdog(true);
            return;
        }
        // BUFFERING, CUED and hidden-unstarted states are not completion evidence.
        schedulePlaybackRecovery();
        schedulePlaybackWatchdogWake(now + PLAYBACK_WATCHDOG_RETRY_MS, token);
        return;
    }
    if (clock.valid) armPlaybackWatchdog(true);
    else if (now >= playbackExpectedEndAt + 15000) completeWebPlayback(`${reason}-unreachable`, token);
}

// IndexedDB (背景画像保存処理)
const DB_NAME = 'cms_player_db_v3'; const STORE_NAME = 'bg_images';
function setCustomBackgroundImageState(present) {
    hasCustomBackgroundImage = Boolean(present);
    document.body.classList.toggle('has-custom-background', hasCustomBackgroundImage);
}
function saveBgImageToDB(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = e => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas'); let width = img.width; let height = img.height; const MAX = 1920;
                if (width > height) { if (width > MAX) { height *= MAX / width; width = MAX; } } else { if (height > MAX) { width *= MAX / height; height = MAX; } }
                canvas.width = width; canvas.height = height; canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                const base64 = canvas.toDataURL('image/jpeg', 0.8);
                const req = indexedDB.open(DB_NAME, 1);
                req.onupgradeneeded = ev => {
                    const db = ev.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) { db.createObjectStore(STORE_NAME, { keyPath: 'id' }); }
                };
                req.onsuccess = ev => { 
                    try {
                        const tx = ev.target.result.transaction(STORE_NAME, 'readwrite');
                        tx.objectStore(STORE_NAME).put({ id: 'bg1', data: base64 });
                        tx.oncomplete = () => { document.documentElement.style.setProperty('--bg-image', `url(${base64})`); setCustomBackgroundImageState(true); resolve(); };
                        tx.onerror = () => resolve();
                    } catch (err) { resolve(); }
                };
                req.onerror = () => resolve();
            };
            img.onerror = () => resolve();
            img.src = e.target.result;
        };
        reader.onerror = () => resolve();
        reader.readAsDataURL(file);
    });
}
function loadBgImageFromDB() {
    return new Promise(resolve => {
        const req = indexedDB.open(DB_NAME, 1); 
        req.onupgradeneeded = ev => {
            const db = ev.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) { db.createObjectStore(STORE_NAME, { keyPath: 'id' }); }
        };
        req.onsuccess = ev => { 
            try { 
                const tx = ev.target.result.transaction(STORE_NAME, 'readonly');
                const getReq = tx.objectStore(STORE_NAME).get('bg1'); 
                getReq.onsuccess = () => {
                    const data = getReq.result?.data;
                    document.documentElement.style.setProperty('--bg-image', data ? `url(${data})` : 'none');
                    setCustomBackgroundImageState(Boolean(data));
                    resolve();
                };
                getReq.onerror = () => { setCustomBackgroundImageState(false); resolve(); };
            } catch(err) { setCustomBackgroundImageState(false); resolve(); }
        }; 
        req.onerror = () => { setCustomBackgroundImageState(false); resolve(); };
    });
}
function clearBgImageDB() { 
    document.documentElement.style.setProperty('--bg-image', 'none');
    setCustomBackgroundImageState(false);
    const req = indexedDB.open(DB_NAME, 1); 
    req.onsuccess = ev => { try { ev.target.result.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete('bg1'); } catch(e){} };
}

document.addEventListener('DOMContentLoaded', async () => {
    window.CmsUI?.init();
    window.CmsUI?.installAlertBridge();
    folderListEl.setAttribute('role', 'listbox');
    folderListEl.setAttribute('aria-label', 'フォルダ一覧');
    trackListEl.setAttribute('role', 'listbox');
    trackListEl.setAttribute('aria-label', '動画一覧');
    loadSettings();
    setupSystemPreferenceListeners();
    currentSortOrder = appSettings.defaultSortOrder || 'newest';
    document.getElementById('widget-sort-select').value = currentSortOrder;
    document.getElementById('vocaloid-group-mode').value = normalizeVocaloidGroupMode(appSettings.vocaloidGroupMode);
    
    updateLayoutMode(); applyThemeSettings(); await loadBgImageFromDB();

    loadYouTubeAPI();

    window.addEventListener('resize', () => { 
        clearTimeout(resizeTimer); 
        resizeTimer = setTimeout(() => {
            updateLayoutMode();
            if (appSettings.windowMode) clampAllWindowPanels();
            scheduleMarqueeUpdate();
        }, 200); 
    });

    // リスト追加読込
    trackListEl.addEventListener('scroll', () => { 
        markUserTrackScrollHold();
        if (trackVirtualFrame) return;
        trackVirtualFrame = requestAnimationFrame(() => {
            trackVirtualFrame = 0;
            renderTrackWindow();
        });
    });
    setupMobileTrackListFocus();
    setupMarqueeResizeObserver();

    document.getElementById('import-json').addEventListener('change', handleFileImport);
    document.getElementById('btn-user-start').addEventListener('click', startGame);
    const widgetSearchBox = document.getElementById('widget-search-box');
    const pcSearchBox = document.getElementById('pc-search-box');
    widgetSearchBox.addEventListener('input', (event) => {
        if (pcSearchBox && pcSearchBox.value !== event.target.value) pcSearchBox.value = event.target.value;
        handleSearch(event);
    });
    pcSearchBox?.addEventListener('input', (event) => {
        if (widgetSearchBox.value === event.target.value) return;
        widgetSearchBox.value = event.target.value;
        widgetSearchBox.dispatchEvent(new Event('input', { bubbles: true }));
    });
    document.getElementById('pc-stats-button')?.addEventListener('click', () => document.getElementById('btn-open-stats')?.click());
    document.getElementById('pc-settings-button')?.addEventListener('click', () => document.getElementById('btn-open-settings')?.click());
    document.getElementById('widget-sort-select').addEventListener('change', handleSortChange);
    document.getElementById('exclude-nico').addEventListener('change', handleNicoFilterChange);
    document.getElementById('vocaloid-group-mode').addEventListener('change', (event) => {
        appSettings.vocaloidGroupMode = normalizeVocaloidGroupMode(event.target.value);
        currentVocaloidGroup = null;
        saveSettings();
        if (currentFolderId === '__vocaloid') selectFolder('__vocaloid');
    });
    document.getElementById('vocaloid-group-back').addEventListener('click', () => {
        currentVocaloidGroup = null;
        selectFolder('__vocaloid');
    });
    document.getElementById('progress-container').addEventListener('click', handleProgressClick);
    document.getElementById('pocket-progress-container')?.addEventListener('click', handleProgressClick);

    // モバイル用フォルダ切り替え
    const mobileFolderModal = document.getElementById('mobile-folder-modal');
    document.getElementById('btn-open-mobile-folder').addEventListener('click', () => {
        window.CmsUI?.openDialog(mobileFolderModal, { labelledBy: 'mobile-folder-title', initialFocus: mobileFolderModal.querySelector('.m-f-item'), onEscape: () => window.CmsUI?.closeDialog(mobileFolderModal) });
    });
    document.getElementById('btn-close-folder-modal').addEventListener('click', () => window.CmsUI?.closeDialog(mobileFolderModal));
    window.CmsUI?.makeInteractive(document.querySelector('.m-play-btn-circle'), { label: '再生・一時停止' });
    window.CmsUI?.makeInteractive(document.getElementById('btn-open-mobile-folder'), { label: 'フォルダを選択' });
    
    // フィルタ・ソートメニューのトグル
    document.getElementById('btn-toggle-mobile-nav').addEventListener('click', () => { 
        document.body.classList.toggle('show-mobile-nav'); 
    });

    // フィルタメニュー内のフォルダ変更
    const folderSelect = document.getElementById('widget-folder-select');
    if (folderSelect) folderSelect.addEventListener('change', (e) => {
        selectFolder(e.target.value);
    });

    setupPlayerControls(); setupSettingsModal(); setupStatsModal(); setupUrlAdd(); window.addEventListener('message', handleNicoMessage); setupPocketMode(); setupPocketLayoutDrag(); setupClockUI(); setupTrackListReturnGesture(); setupControlsReturnGesture();
    setupEditMode();
    applyWindowMode(); 
    // A pending registration is recoverable even when the external Firebase SDK
    // cannot load. No JSON import or network authentication is required to view it.
    try {
        const policy = await import('./shared/library-sync-policy.mjs');
        const entries = policy.readAdditionOutbox(localStorage).entries;
        if (entries.length && !allItems.length) {
            processImportData(policy.overlayAdditions({ mediaItems: [], folderSettings: [] }, entries));
            importScreen.classList.add('hidden'); readyScreen.classList.remove('hidden');
        }
    } catch (error) { console.error('[library-additions] local recovery unavailable', error); }
});

function loadYouTubeAPI() { if (!window.YT) { const tag = document.createElement('script'); tag.src = "https://www.youtube.com/iframe_api"; document.getElementsByTagName('script')[0].parentNode.insertBefore(tag, document.getElementsByTagName('script')[0]); } }

function loadSettings() {
    try {
        const saved = localStorage.getItem('cms_player_settings_v23');
        if (saved) {
            const parsed = CmsStatePolicy.migrateSettings(JSON.parse(saved)); appSettings = { ...defaultSettings, ...parsed };
            appSettings.clockFeatureV1 = true;
        } else {
            const isMobile = window.innerWidth <= 900; if (isMobile) appSettings.performanceMode = true;
        }
        appSettings.theme = ({ toyota: 'sf', niconico: 'nerv' })[appSettings.theme] || appSettings.theme;
        if (!['sf', 'modern', 'nerv'].includes(appSettings.theme)) appSettings.theme = defaultSettings.theme;
        if (!['dark', 'light', 'system'].includes(appSettings.colorMode)) appSettings.colorMode = defaultSettings.colorMode;
        // motionMode was a separate setting until 2026-09. Keep old saved data readable,
        // but make the lightweight flag the single source of truth from now on.
        delete appSettings.motionMode;
        appSettings.recommendationExcludedTags = window.CMSRecommendationEngine.normalizeExcludedTags(appSettings.recommendationExcludedTags);
        appSettings.recommendationExcludedFolders = window.CMSRecommendationEngine.normalizeExcludedFolders(appSettings.recommendationExcludedFolders);
    } catch (e) {}
    // The shared recommendation UI can mount before DOMContentLoaded restores settings.
    window.dispatchEvent(new Event('cms-recommendation-settings-change'));
}
function saveSettings() { localStorage.setItem('cms_player_settings_v23', JSON.stringify(appSettings)); window.dispatchEvent(new Event('cms-state-change')); }

function getResolvedColorMode() {
    if (appSettings.colorMode === 'dark' || appSettings.colorMode === 'light') return appSettings.colorMode;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getResolvedMotionMode() {
    return appSettings.performanceMode ? 'off' : 'full';
}

function applyColorAndMotionModeClasses() {
    const colorMode = getResolvedColorMode();
    const motionMode = getResolvedMotionMode();
    document.body.classList.remove('theme-dark', 'theme-light', 'motion-full', 'motion-reduced', 'motion-off');
    document.body.classList.add(`theme-${colorMode}`, `motion-${motionMode}`);
    document.body.dataset.colorMode = colorMode;
    document.body.dataset.motionMode = motionMode;
}

function setupSystemPreferenceListeners() {
    if (window.__cmsSystemPreferenceListenersReady) return;
    window.__cmsSystemPreferenceListenersReady = true;
    const refresh = () => {
        if (appSettings.colorMode === 'system') {
            applyColorAndMotionModeClasses();
            scheduleMarqueeUpdate();
        }
    };
    ['(prefers-color-scheme: light)'].forEach(query => {
        const media = window.matchMedia?.(query);
        if (media?.addEventListener) media.addEventListener('change', refresh);
        else if (media?.addListener) media.addListener(refresh);
    });
}
function saveCurrentSession(extra = {}) {
    const now = Date.now();
    if (suppressSessionSave && !extra.force) return;
    if (!extra.force && now - lastPlaybackStateSavedAt < 5000) return;
    lastPlaybackStateSavedAt = now;
    const item = extra.item || currentPlayingItem || null;
    const folderId = extra.folderId || currentPlaybackContext?.folderId || currentFolderId || '__all';
    const itemIndex = item ? currentRenderSongs.findIndex(song => isSameMediaItem(song, item)) : -1;
    const playlistIndex = item ? currentPlaylist.findIndex(song => CmsStatePolicy.sameQueueItem(song, item)) : -1;
    // Never persist the previous song with the identity of a new in-flight queue.
    if (item && currentPlaybackContext?.queueId && playlistIndex < 0) return;
    const session = {
        folderId,
        targetFolderId: currentFolderId || folderId,
        playbackContext: currentPlaybackContext,
        recommendationAttempt,
        activeRecommendationQueue: compactRecommendation(activeRecommendationQueue),
        rankedItems: currentPlaybackContext?.sortOrder === 'recommended' && !currentPlaybackContext.finite
            ? currentPlaylist.map(song => [song.id,window.CMSRecommendationEngine.normalizeContentKey(song)]) : null,
        finiteItems: currentPlaybackContext?.finite ? currentPlaylist.map(item => ({ id: item.id, contentKey: window.CMSRecommendationEngine.normalizeContentKey(item), _cmsPlayContext: item._cmsPlayContext || null, _cmsQueueId: item._cmsQueueId, _cmsQueueItemId: item._cmsQueueItemId })) : null,
        queueItemId: item?._cmsQueueItemId || null,
        itemId: item?.id || null,
        url: item?.url || null,
        site: item?.site || null,
        index: playlistIndex >= 0 ? playlistIndex : currentIndex,
        renderIndex: itemIndex,
        currentTime: extra.currentTime ?? (item ? getPlaybackClock().currentTime : 0),
        playbackIntent,
        playbackMediaState,
        playbackExpectedEndAt,
        playbackDeadlineTrusted,
        sortOrder: currentSortOrder,
        searchQuery: currentSearchQuery,
        excludeNico,
        updatedAt: now
    };
    try { localStorage.setItem(CMS_PLAYER_SESSION_KEY, JSON.stringify(session)); }
    catch (error) { console.warn('[playback] session storage unavailable', error); }
}

function compactRecommendation(queue) {
    if (!queue) return null;
    // Full diagnostics and candidate snapshots already live in the recommendation store.
    const {inputSnapshot, diagnostics, ...summary} = queue;
    return summary;
}

function savePlaybackState(extra = {}) {
    if (!currentPlayingItem) return;
    saveCurrentSession(extra);
}

function getSavedPlaybackState() {
    try {
        return JSON.parse(localStorage.getItem(CMS_PLAYER_SESSION_KEY) || localStorage.getItem(CMS_PLAYER_SESSION_LEGACY_KEY) || 'null');
    } catch (_) { return null; }
}

function isSameMediaItem(a, b) {
    return CmsStatePolicy.sameMedia(a, b);
}

function findSongIndex(songs, saved) {
    if (!Array.isArray(songs) || !saved) return -1;
    if (saved.itemId) {
        const byId = songs.findIndex(song => song.id === saved.itemId);
        if (byId >= 0) return byId;
    }
    if (saved.url) {
        const byUrl = songs.findIndex(song => song.url === saved.url);
        if (byUrl >= 0) return byUrl;
    }
    if (!saved.itemId && !saved.url && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < songs.length) return saved.index;
    return -1;
}

function resolveSavedPlayback(saved) {
    if (!saved || !musicLibrary.length) return null;
    const allFolder = musicLibrary.find(f => f.id === '__all') || musicLibrary[0];
    const candidates = [
        saved.playbackContext?.folderId,
        saved.folderId,
        saved.targetFolderId,
        currentFolderId,
        '__all'
    ].filter(Boolean);
    for (const folderId of [...new Set(candidates)]) {
        const folder = musicLibrary.find(f => f.id === folderId);
        if (!folder?.songs?.length) continue;
        const index = findSongIndex(folder.songs, saved);
        if (index >= 0) return { folder, index, song: folder.songs[index] };
    }
    if (allFolder?.songs?.length) {
        const index = findSongIndex(allFolder.songs, saved);
        if (index >= 0) return { folder: allFolder, index, song: allFolder.songs[index] };
    }
    return null;
}

function resolveSavedPlaybackWithFallback(saved) {
    let restored = resolveSavedPlayback(saved);
    if (restored || !saved?.itemId && !saved?.url) return restored;
    const hadFilter = Boolean(currentSearchQuery) || Boolean(excludeNico);
    if (!hadFilter) return null;
    currentSearchQuery = "";
    excludeNico = false;
    const searchBox = document.getElementById('widget-search-box'); if (searchBox) searchBox.value = "";
    const nicoCheck = document.getElementById('exclude-nico'); if (nicoCheck) nicoCheck.checked = false;
    buildLibrary(); renderFolders();
    return resolveSavedPlayback(saved);
}

function restoreViewStateFromSession(saved) {
    restoringRankedSession = saved;
    if (!saved || appSettings.resumeLastPlayback === false) return;
    // The configured startup order takes precedence over the last session's temporary sort.
    currentSearchQuery = saved.searchQuery || "";
    excludeNico = Boolean(saved.excludeNico);
    const sortSelect = document.getElementById('widget-sort-select'); if (sortSelect) sortSelect.value = currentSortOrder;
    const searchBox = document.getElementById('widget-search-box'); if (searchBox) searchBox.value = currentSearchQuery;
    const nicoCheck = document.getElementById('exclude-nico'); if (nicoCheck) nicoCheck.checked = excludeNico;
}

function seekSavedPlaybackTime(saved) {
    const time = Number(saved?.currentTime) || 0;
    if (time <= 3) return;
    const serial = recommendationLoadSerial;
    setTimeout(() => {
        if (serial !== recommendationLoadSerial || !currentPlayingItem || !isSameMediaItem(currentPlayingItem,{id:saved.itemId,url:saved.url})) return;
        if (currentPlayingItem?.site === 'youtube' && ytPlayer?.seekTo) ytPlayer.seekTo(time, true);
        else if (currentPlayingItem?.site === 'niconico') requestNicoSeek(time);
    }, 1800);
}
async function markPlaybackCompleted(item, attempt = recommendationAttempt) {
    if (!item?.id) return;
    const result=await window.CmsRecommendationStore.recordCountedPlay(item, attempt, attempt?.playContext || { source: 'unknown' });
    if (result.item) for (const record of allItems) if (record.id===item.id) {
        record.playCount=result.item.playCount; record.safePlayCount=result.item.playCount;
        record.lastPlayedAt=result.item.lastPlayedAt; record._cmsRecommendationCountManaged=true;
    }
    if (attempt && ['applied','alreadyApplied'].includes(result.status)) attempt.counted=true;
    return result;
}

function sampleWebListening() {
    if (!recommendationAttempt || recommendationAttempt.counted) return;
    const clock=getPlaybackClock();
    recommendationAttempt.listening=window.CmsListeningHistory.sample(recommendationAttempt.listening,clock.currentTime,
        playbackMediaState==='playing' && isPlaying);
}
async function markPlaybackPartial(item=currentPlayingItem,attempt=recommendationAttempt) {
    if(!item || !attempt || attempt.counted || !(Number(attempt.listening?.seconds)>=30))return;
    const result=await window.CmsRecommendationStore.recordCountedPlay(item,attempt,attempt.playContext||{source:'unknown'},true);
    if(['applied','alreadyApplied'].includes(result.status))attempt.counted=true;
}

function updateLayoutMode() {
    const mobile = !appSettings.windowMode && window.innerWidth <= MOBILE_LAYOUT_MAX && !appSettings.forcePcLayout;
    document.body.classList.toggle('is-mobile', mobile);
    document.body.classList.toggle('is-pc', !mobile);
    document.body.classList.toggle('is-tablet', !mobile && window.innerWidth <= TABLET_LAYOUT_MAX);
    if (appSettings.windowMode) {
        document.body.classList.add('is-pc');
        document.body.classList.remove('mobile-list-focus', 'show-mobile-nav');
        document.getElementById('mobile-list-fullscreen-header')?.classList.add('hidden');
        document.body.classList.toggle('show-clock', Boolean(appSettings.showClock));
        updateMobileBackgroundStart();
        window.dispatchEvent(new Event('cms-state-change'));
        return;
    }
    if (window.innerWidth <= MOBILE_LAYOUT_MAX && !appSettings.forcePcLayout) {
        document.body.classList.add('is-mobile');
    } else {
        document.body.classList.add('is-pc');
        if (window.innerWidth <= TABLET_LAYOUT_MAX) document.body.classList.add('is-tablet');
        document.body.classList.remove('mobile-list-focus', 'show-mobile-nav');
        document.getElementById('mobile-list-fullscreen-header')?.classList.add('hidden');
    }
    document.body.classList.toggle('show-clock', Boolean(appSettings.showClock) && document.body.classList.contains('is-pc'));
    updateMobileBackgroundStart();
    window.dispatchEvent(new Event('cms-state-change'));
}

function updateMobileBackgroundStart() {
    if (!document.body.classList.contains('is-mobile')) {
        document.documentElement.style.removeProperty('--mobile-bg-start');
        return;
    }
    requestAnimationFrame(() => {
        const controls = document.getElementById('widget-controls');
        if (!controls) return;
        document.documentElement.style.setProperty('--mobile-bg-start', `${Math.max(0, Math.round(controls.getBoundingClientRect().top))}px`);
    });
}

function setupMobileTrackListFocus() {
    const header = document.getElementById('mobile-list-fullscreen-header');
    const closeButton = document.getElementById('mobile-list-close-btn');
    const pullDownCloseDistance = 12;
    const listTopTolerance = 16;
    let pointerStart = null;
    let touchStart = null;
    const open = () => {
        if (!document.body.classList.contains('is-mobile')) return;
        document.body.classList.add('mobile-list-focus'); header?.classList.remove('hidden');
        scheduleMarqueeUpdate();
    };
    const close = () => {
        document.body.classList.remove('mobile-list-focus');
        header?.classList.add('hidden');
        scheduleMarqueeUpdate();
    };
    const isListAtStart = () => Boolean(trackListEl && trackListEl.scrollTop <= listTopTolerance);
    const closeFromPull = () => {
        if (!document.body.classList.contains('mobile-list-focus')) return;
        clearTimeout(pendingTouchTrackTimer); pendingTouchTrackTimer = null;
        suppressNextTouchTrackClick = true;
        pointerStart = null;
        touchStart = null;
        close();
    };
    const isDownwardCloseGesture = (start, x, y) => {
        if (!start?.wasFocused || !start.startedAtTop || !isListAtStart()) return false;
        const deltaX = x - start.x;
        const deltaY = y - start.y;
        return deltaY >= pullDownCloseDistance && deltaY > Math.abs(deltaX) * 1.05;
    };
    trackListEl.addEventListener('wheel', () => { markUserTrackScrollHold(); open(); }, { passive: true });
    trackListEl.addEventListener('pointerdown', (e) => {
        pointerStart = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            type: e.pointerType,
            wasFocused: document.body.classList.contains('mobile-list-focus'),
            startedAtTop: isListAtStart()
        };
    }, { passive: true });
    trackListEl.addEventListener('pointermove', (e) => {
        if (!pointerStart || pointerStart.id !== e.pointerId) return;
        const deltaX = e.clientX - pointerStart.x;
        const deltaY = e.clientY - pointerStart.y;
        const distance = Math.hypot(deltaX, deltaY);
        if (distance >= (pointerStart.type === 'mouse' ? 5 : 10)) { markUserTrackScrollHold(); open(); }
        if (pointerStart.type !== 'mouse' && isDownwardCloseGesture(pointerStart, e.clientX, e.clientY)) closeFromPull();
    }, { passive: true });
    const clearPointer = () => { pointerStart = null; };
    trackListEl.addEventListener('pointerup', clearPointer, { passive: true });
    trackListEl.addEventListener('pointercancel', clearPointer, { passive: true });
    trackListEl.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { touchStart = null; return; }
        const touch = e.touches[0];
        touchStart = {
            x: touch.clientX,
            y: touch.clientY,
            wasFocused: document.body.classList.contains('mobile-list-focus'),
            startedAtTop: isListAtStart()
        };
    }, { passive: true });
    trackListEl.addEventListener('touchmove', (e) => {
        if (!touchStart || e.touches.length !== 1) return;
        const touch = e.touches[0];
        if (isDownwardCloseGesture(touchStart, touch.clientX, touch.clientY)) closeFromPull();
    }, { passive: true });
    const clearTouch = () => { touchStart = null; };
    trackListEl.addEventListener('touchend', clearTouch, { passive: true });
    trackListEl.addEventListener('touchcancel', clearTouch, { passive: true });
    header?.addEventListener('pointerdown', (e) => { e.stopPropagation(); close(); });
    header?.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('mobile-list-focus')) close(); });
}

function returnToCurrentTrack() {
    if (!currentPlayingItem || !currentPlaybackContext) return;
    window.__cmsFollowPlaybackView=true;
    appSettings.autoScrollActiveTrack=true;
    userTrackScrollHoldUntil=0;
    clearTimeout(pendingTouchTrackTimer); pendingTouchTrackTimer = null;
    currentSearchQuery = ''; excludeNico = false;
    document.getElementById('widget-search-box').value = '';
    document.getElementById('pc-search-box').value = '';
    document.getElementById('exclude-nico').checked = false;
    buildLibrary(); renderFolders();
    const source = musicLibrary.find(folder => folder.id === currentPlaybackContext.folderId) || musicLibrary.find(folder=>folder.id==='__all');
    if (!source) { window.CmsUI?.notify?.('再生元フォルダが見つかりません。', { type: 'info' }); return; }
    if (source.id === '__vocaloid') appSettings.vocaloidGroupMode = 'videos';
    selectFolder(source.id, { preserveScroll: true, followPlayback:true });
    const index = CmsStatePolicy.activeIndex(currentRenderSongs, currentPlayingItem, currentPlaybackContext, currentFolderId);
    if (index < 0) return;
    scrollTrackIndexIntoView(index, { force: true });
    const activeEl = trackListEl.querySelector(`.w-t-item[data-index="${index}"]`);
    if (activeEl) scrollActiveTrackInList(activeEl, { force: true });
}

function setupTrackListReturnGesture() {
    let lastTapAt = 0; let start = null;
    trackListEl.addEventListener('pointerdown', (e) => {
        lastTrackPointerType = e.pointerType || 'mouse';
        if (e.pointerType === 'touch' || e.pointerType === 'pen') start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }, { passive: true });
    trackListEl.addEventListener('pointerup', (e) => {
        if (!start || start.id !== e.pointerId || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) { start = null; return; }
        const now = Date.now();
        if (now - lastTapAt < 340) {
            clearTimeout(pendingTouchTrackTimer); pendingTouchTrackTimer = null;
            suppressNextTouchTrackClick = true; returnToCurrentTrack(); lastTapAt = 0;
        } else lastTapAt = now;
        start = null;
    }, { passive: true });
    trackListEl.addEventListener('dblclick', (e) => { if (isEditMode || e.target.closest('input, button, a, select')) return; e.preventDefault(); clearTimeout(pendingTouchTrackTimer); pendingTouchTrackTimer = null; returnToCurrentTrack(); });
}

function setupControlsReturnGesture() {
    const controls = document.getElementById('widget-controls');
    if (!controls || controls.dataset.returnGestureReady === '1') return;
    controls.dataset.returnGestureReady = '1';
    let lastTapAt = 0; let start = null;
    const isControlButton = (target) => Boolean(target?.closest?.('button, a, input, select, textarea, .progress-container, .control-tool-btn'));
    controls.addEventListener('pointerdown', (e) => {
        if (isControlButton(e.target)) return;
        start = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType || 'mouse' };
    }, { passive: true });
    controls.addEventListener('pointerup', (e) => {
        if (!start || start.id !== e.pointerId || isControlButton(e.target)) { start = null; return; }
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) { start = null; return; }
        const now = Date.now();
        if (now - lastTapAt < 360) { returnToCurrentTrack(); lastTapAt = 0; }
        else lastTapAt = now;
        start = null;
    }, { passive: true });
    controls.addEventListener('dblclick', (e) => {
        if (isControlButton(e.target)) return;
        e.preventDefault(); returnToCurrentTrack();
    });
}

const WINDOW_PANEL_IDS = ['widget-player', 'widget-controls', 'widget-clock', 'widget-folder-list-wrapper', 'widget-track-list-wrapper', 'library-nav-wrapper', 'cms-next-preview'];
const WINDOW_PANEL_TITLES = {
    'widget-player': 'Player', 'widget-controls': 'Now Playing', 'widget-clock': 'Clock', 'widget-folder-list-wrapper': 'Folders',
    'widget-track-list-wrapper': 'Tracks', 'library-nav-wrapper': 'Library Tools', 'cms-next-preview': 'Next Tracks'
};

function applyWindowMode() {
    appSettings.windowPositions = appSettings.windowPositions || {};
    appSettings.windowStates = appSettings.windowStates || {};
    if (appSettings.windowMode) {
        document.body.classList.add('window-mode');
        ensureWindowTaskbar();
        WINDOW_PANEL_IDS.forEach((id, index) => {
            const el = document.getElementById(id);
            if (el) {
                setupWindowPanel(el);
                if (!appSettings.windowPositions[id]) appSettings.windowPositions[id] = getDefaultWindowRect(id, index);
                if (!appSettings.windowStates[id]) appSettings.windowStates[id] = { mode: 'normal' };
                applyWindowPanelState(el);
            }
        });
        updateWindowTaskbar();
        window.CmsWindowTypography?.refresh();
    } else {
        document.body.classList.remove('window-mode');
        WINDOW_PANEL_IDS.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.remove('window-minimized', 'window-closed', 'window-maximized');
            el.style.position = ''; el.style.top = ''; el.style.left = ''; el.style.width = ''; el.style.height = ''; el.style.zIndex = '';
        });
    }
}

function getDefaultWindowRect(id, index) {
    const wideDefaults = {
        'widget-player': { top: 16, left: 16, width: 450, height: 300 },
        'widget-controls': { top: 332, left: 16, width: 450, height: 210 },
        'widget-clock': { top: 558, left: 16, width: 230, height: 120 },
        'widget-folder-list-wrapper': { top: 16, left: 482, width: 250, height: 526 },
        'widget-track-list-wrapper': { top: 16, left: 748, width: 410, height: 526 },
        'library-nav-wrapper': { top: 558, left: 482, width: 676, height: 130 },
        'cms-next-preview': { top: 332, left: 482, width: 250, height: 190 }
    };
    if (window.innerWidth >= 1200) return windowRectToCss(wideDefaults[id] || { top: 30, left: 30, width: 360, height: 240 });
    const availableHeight = Math.max(180, window.innerHeight - 56);
    const width = id === 'widget-clock' ? Math.min(260, Math.max(170, window.innerWidth - 32)) : Math.min(560, Math.max(260, window.innerWidth - 32));
    const height = id === 'widget-clock' ? 118 : Math.min(id === 'library-nav-wrapper' ? 180 : 430, Math.max(150, availableHeight - 32));
    const offset = 12 + index * 24;
    return windowRectToCss(clampWindowRect({ top: offset, left: offset, width, height }, id));
}

function windowRectToCss(rect) {
    return { top: `${Math.round(rect.top)}px`, left: `${Math.round(rect.left)}px`, width: `${Math.round(rect.width)}px`, height: `${Math.round(rect.height)}px` };
}

function cssWindowRect(rect, fallback) {
    const number = (value, defaultValue) => Number.isFinite(parseFloat(value)) ? parseFloat(value) : defaultValue;
    return {
        top: number(rect?.top, fallback.top), left: number(rect?.left, fallback.left),
        width: number(rect?.width, fallback.width), height: number(rect?.height, fallback.height)
    };
}

function getWindowMinSize(id) {
    if (id === 'widget-clock') return { width: 150, height: 82 };
    return { width: 240, height: 120 };
}

function clampWindowRect(rect, id = '') {
    const taskbarHeight = 48;
    const minSize = getWindowMinSize(id);
    const maxWidth = Math.max(minSize.width, window.innerWidth - 8);
    const maxHeight = Math.max(minSize.height, window.innerHeight - taskbarHeight - 8);
    const width = Math.min(maxWidth, Math.max(Math.min(minSize.width, maxWidth), rect.width));
    const height = Math.min(maxHeight, Math.max(Math.min(minSize.height, maxHeight), rect.height));
    return {
        width, height,
        left: Math.min(Math.max(4, rect.left), Math.max(4, window.innerWidth - width - 4)),
        top: Math.min(Math.max(4, rect.top), Math.max(4, window.innerHeight - taskbarHeight - height - 4))
    };
}

function setupWindowPanel(el) {
    el.classList.add('wm-panel');
    if (el.id === 'widget-clock') setupClockWindowPanel(el);
    if (el.dataset.windowReady === '1') return;
    el.dataset.windowReady = '1';
    const titlebar = document.createElement('div');
    titlebar.className = 'window-titlebar';
    titlebar.innerHTML = `<span class="window-title">${WINDOW_PANEL_TITLES[el.id] || el.id}</span><span class="window-actions"><button type="button" class="window-minimize" aria-label="最小化">−</button><button type="button" class="window-maximize" aria-label="最大化・復元">□</button><button type="button" class="window-close" aria-label="閉じる">×</button></span>`;
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'window-resize-handle';
    el.prepend(titlebar); el.appendChild(resizeHandle);
    el.addEventListener('pointerdown', () => focusWindowPanel(el));
    titlebar.querySelector('.window-minimize').addEventListener('click', (e) => { e.stopPropagation(); setWindowPanelMode(el, 'minimized'); });
    titlebar.querySelector('.window-maximize').addEventListener('click', (e) => { e.stopPropagation(); setWindowPanelMode(el, appSettings.windowStates[el.id]?.mode === 'maximized' ? 'normal' : 'maximized'); });
    titlebar.querySelector('.window-close').addEventListener('click', (e) => { e.stopPropagation(); setWindowPanelMode(el, 'closed'); });
    titlebar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) setWindowPanelMode(el, appSettings.windowStates[el.id]?.mode === 'maximized' ? 'normal' : 'maximized'); });
    setupWindowPointerDrag(el, titlebar);
    setupWindowPointerResize(el, resizeHandle);
}

function setupWindowPointerDrag(el, handle) {
    handle.addEventListener('pointerdown', (e) => {
        if (!appSettings.windowMode || e.target.closest('button')) return;
        if (appSettings.windowStates[el.id]?.mode === 'maximized') return;
        e.preventDefault(); focusWindowPanel(el);
        const start = el.getBoundingClientRect(); const startX = e.clientX; const startY = e.clientY;
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
        const move = (ev) => {
            const next = clampWindowRect({ top: start.top + ev.clientY - startY, left: start.left + ev.clientX - startX, width: start.width, height: start.height }, el.id);
            el.style.top = `${next.top}px`; el.style.left = `${next.left}px`;
        };
        trackWindowPointer(e, move, () => saveWindowPanelRect(el));
    });
}

function setupWindowPointerResize(el, handle) {
    handle.addEventListener('pointerdown', (e) => {
        if (!appSettings.windowMode || appSettings.windowStates[el.id]?.mode === 'maximized') return;
        e.preventDefault(); e.stopPropagation(); focusWindowPanel(el);
        const start = el.getBoundingClientRect(); const startX = e.clientX; const startY = e.clientY;
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
        const move = (ev) => {
            const next = clampWindowRect({ top: start.top, left: start.left, width: start.width + ev.clientX - startX, height: start.height + ev.clientY - startY }, el.id);
            el.style.width = `${next.width}px`; el.style.height = `${next.height}px`;
        };
        trackWindowPointer(e, move, () => saveWindowPanelRect(el));
    });
}

function saveWindowPanelRect(el) {
    if (!appSettings.windowMode || appSettings.windowStates[el.id]?.mode !== 'normal') return;
    const rect = clampWindowRect(el.getBoundingClientRect(), el.id);
    appSettings.windowPositions[el.id] = windowRectToCss(rect); saveSettings();
}

function focusWindowPanel(el) {
    if (!appSettings.windowMode) return;
    el.style.zIndex = String(++windowZCounter); updateWindowTaskbar(el.id);
}

function setWindowPanelMode(el, mode) {
    appSettings.windowStates[el.id] = { mode };
    applyWindowPanelState(el); saveSettings(); updateWindowTaskbar(mode === 'normal' || mode === 'maximized' ? el.id : null);
}

function applyWindowPanelState(el) {
    const state = appSettings.windowStates[el.id] || { mode: 'normal' };
    el.classList.toggle('window-minimized', state.mode === 'minimized');
    el.classList.toggle('window-closed', state.mode === 'closed');
    el.classList.toggle('window-maximized', state.mode === 'maximized');
    if (state.mode === 'maximized') {
        el.style.top = '0px'; el.style.left = '0px'; el.style.width = `${window.innerWidth}px`; el.style.height = `${Math.max(140, window.innerHeight - 44)}px`;
    } else {
        const fallback = cssWindowRect(getDefaultWindowRect(el.id, WINDOW_PANEL_IDS.indexOf(el.id)), { top: 10, left: 10, width: 360, height: 240 });
        const rect = clampWindowRect(cssWindowRect(appSettings.windowPositions[el.id], fallback), el.id);
        appSettings.windowPositions[el.id] = windowRectToCss(rect);
        Object.assign(el.style, appSettings.windowPositions[el.id]);
    }
    if (state.mode === 'normal' || state.mode === 'maximized') focusWindowPanel(el);
}

function setupClockWindowPanel(el) {
    el.classList.add('clock-window-panel');
    if (el.dataset.clockWindowReady === '1') return;
    el.dataset.clockWindowReady = '1';
    const update = () => {
        const rect = el.getBoundingClientRect();
        el.classList.toggle('clock-compact', rect.width < 210 || rect.height < 112);
        el.classList.toggle('clock-mini', rect.width < 172 || rect.height < 96);
    };
    if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(update);
        observer.observe(el);
    }
    setTimeout(update, 0);
}

function clampAllWindowPanels() {
    if (!appSettings.windowMode) return;
    WINDOW_PANEL_IDS.forEach(id => { const el = document.getElementById(id); if (el) applyWindowPanelState(el); });
    saveSettings();
}

function ensureWindowTaskbar() {
    let taskbar = document.getElementById('window-taskbar');
    if (!taskbar) {
        taskbar = document.createElement('div'); taskbar.id = 'window-taskbar'; taskbar.setAttribute('role', 'toolbar');
        WINDOW_PANEL_IDS.forEach(id => {
            const button = document.createElement('button'); button.type = 'button'; button.dataset.windowId = id;
            button.innerHTML = `<span class="window-task-label">${WINDOW_PANEL_TITLES[id]}</span>`;
            button.addEventListener('click', () => {
                const el = document.getElementById(id); if (!el) return;
                const mode = appSettings.windowStates[id]?.mode || 'normal';
                if (mode === 'minimized' || mode === 'closed') setWindowPanelMode(el, 'normal');
                else focusWindowPanel(el);
            });
            button.addEventListener('dblclick', (e) => {
                e.preventDefault(); const el = document.getElementById(id); if (!el) return;
                const mode = appSettings.windowStates[id]?.mode || 'normal';
                setWindowPanelMode(el, mode === 'minimized' || mode === 'closed' ? 'normal' : 'minimized');
            });
            taskbar.appendChild(button);
        });
        const addToolButton = (className, icon, label, targetId) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = className;
            button.title = label;
            button.setAttribute('aria-label', label);
            button.innerHTML = `<i class="${icon}" aria-hidden="true"></i>`;
            button.addEventListener('click', () => document.getElementById(targetId)?.click());
            taskbar.appendChild(button);
        };
        addToolButton('window-tool window-add', 'fas fa-plus', '動画追加', 'btn-add-video-url');
        addToolButton('window-tool window-pocket', 'fas fa-lock', 'ロック', 'btn-pocket-mode');
        addToolButton('window-tool window-stats', 'fas fa-chart-column', '履歴・統計', 'btn-open-stats');
        addToolButton('window-tool window-settings', 'fas fa-cog', '設定', 'btn-open-settings');
        const exit = document.createElement('button'); exit.type = 'button'; exit.className = 'window-exit'; exit.innerHTML = '<i class="fas fa-right-from-bracket"></i> 終了';
        exit.addEventListener('click', () => { appSettings.windowMode = false; saveSettings(); updateLayoutMode(); applyThemeSettings(); applyWindowMode(); });
        taskbar.appendChild(exit); document.body.appendChild(taskbar);
    }
}

function updateWindowTaskbar(activeId) {
    const taskbar = document.getElementById('window-taskbar'); if (!taskbar) return;
    taskbar.querySelectorAll('[data-window-id]').forEach(button => {
        const id = button.dataset.windowId; const mode = appSettings.windowStates[id]?.mode || 'normal';
        if (id === 'widget-clock') button.style.display = appSettings.showClock ? '' : 'none';
        button.classList.toggle('active', id === activeId && mode !== 'closed' && mode !== 'minimized');
        button.style.opacity = mode === 'closed' || mode === 'minimized' ? '0.62' : '1';
    });
}

function hexToRgbString(hex) {
    const normalized = String(hex || '#000000').replace('#', '');
    const value = normalized.length === 3 ? normalized.split('').map(c => c + c).join('') : normalized.padEnd(6, '0').slice(0, 6);
    return `${parseInt(value.slice(0, 2), 16)}, ${parseInt(value.slice(2, 4), 16)}, ${parseInt(value.slice(4, 6), 16)}`;
}

function hexToRgb(hex) {
    const normalized = String(hex || '#000000').replace('#', '');
    const value = normalized.length === 3 ? normalized.split('').map(c => c + c).join('') : normalized.padEnd(6, '0').slice(0, 6);
    return [0, 2, 4].map(i => Math.max(0, Math.min(255, parseInt(value.slice(i, i + 2), 16) || 0)));
}

function rgbToCss(rgb) { return `rgb(${rgb.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(', ')})`; }

function mixRgb(a, b, ratio) { return a.map((value, index) => value + (b[index] - value) * ratio); }

function shadeRgb(rgb, amount) {
    const target = amount >= 0 ? [255, 255, 255] : [0, 0, 0];
    return mixRgb(rgb, target, Math.min(1, Math.abs(amount)));
}

function makeAdaptiveGradient(hex) {
    const base = hexToRgb(hex);
    const light = shadeRgb(base, 0.28);
    const dark = shadeRgb(base, -0.48);
    const accent = mixRgb(shadeRgb(base, 0.12), [0, 170, 255], 0.18);
    return `radial-gradient(circle at 18% 12%, ${rgbToCss(light)} 0%, transparent 34%), radial-gradient(circle at 85% 18%, ${rgbToCss(accent)} 0%, transparent 32%), linear-gradient(135deg, ${rgbToCss(dark)} 0%, ${rgbToCss(base)} 52%, ${rgbToCss(shadeRgb(base, -0.34))} 100%)`;
}

function applyThemeSettings() {
    appSettings.theme = ({ toyota:'sf', niconico:'nerv' })[appSettings.theme] || appSettings.theme;
    if (!['sf','modern','nerv'].includes(appSettings.theme)) appSettings.theme = 'modern';
    document.body.classList.remove('theme-sf', 'theme-modern', 'theme-nerv', 'theme-toyota', 'theme-niconico');
    document.body.classList.add(`theme-${appSettings.theme}`);
    applyColorAndMotionModeClasses();
    document.body.classList.toggle('has-custom-background', hasCustomBackgroundImage);
    document.body.classList.toggle('window-mode', Boolean(appSettings.windowMode));
    
    document.body.classList.toggle('show-list-thumbnails', appSettings.showThumbnails);
    document.body.classList.toggle('performance-mode', appSettings.performanceMode);
    document.body.classList.toggle('music-mode', Boolean(appSettings.musicMode));
    document.body.classList.toggle('rec-launcher-hidden', appSettings.showRecommendationLauncher === false);
    document.body.classList.toggle('show-clock', Boolean(appSettings.showClock) && document.body.classList.contains('is-pc'));
    
    document.documentElement.style.setProperty('--base-font-size', `${appSettings.baseFontSize}%`); 
    document.documentElement.style.setProperty('--desktop-left-ratio', `${Math.max(28, Math.min(52, Number(appSettings.desktopLeftRatio) || 36))}%`);
    document.body.style.setProperty('--desktop-left-ratio', `${Math.max(28, Math.min(52, Number(appSettings.desktopLeftRatio) || 36))}%`);
    document.documentElement.style.setProperty('--bg-position', appSettings.bgPosition); document.documentElement.style.setProperty('--bg-size', appSettings.bgSize);
    
    document.body.classList.toggle('custom-color-enabled', Boolean(appSettings.customColorEnabled));
    if (appSettings.customColorEnabled) {
        document.body.style.setProperty('--experience-text', appSettings.customAccentColor);
        document.body.style.setProperty('--experience-accent', appSettings.customAccentColor);
        document.body.style.setProperty('--experience-edge', appSettings.customBorderColor);
        document.body.style.setProperty('--experience-muted', `color-mix(in srgb, ${appSettings.customAccentColor} 70%, transparent)`);
        document.body.style.setProperty('--rd-text', appSettings.customAccentColor);
        document.body.style.setProperty('--rd-accent', appSettings.customAccentColor);
        document.body.style.setProperty('--rd-border', appSettings.customBorderColor);
        document.body.style.setProperty('--rd-muted', `color-mix(in srgb, ${appSettings.customAccentColor} 70%, transparent)`);
        document.body.style.setProperty('--text-color', appSettings.customAccentColor);
        document.body.style.setProperty('--sub-text-color', `color-mix(in srgb, ${appSettings.customAccentColor} 70%, transparent)`);
        document.body.style.setProperty('--accent-color', appSettings.customAccentColor);
        document.body.style.setProperty('--border-color', appSettings.customBorderColor);
        document.body.style.setProperty('--theme-text', appSettings.customAccentColor);
        document.body.style.setProperty('--theme-text-muted', `color-mix(in srgb, ${appSettings.customAccentColor} 70%, transparent)`);
        document.body.style.setProperty('--theme-accent', appSettings.customAccentColor);
        document.body.style.setProperty('--theme-border', appSettings.customBorderColor);
        document.body.style.setProperty('--theme-border-active', appSettings.customBorderColor);
    } else {
        ['--experience-text','--experience-accent','--experience-edge','--experience-muted'].forEach(name => document.body.style.removeProperty(name));
        ['--rd-text', '--rd-accent', '--rd-border', '--rd-muted'].forEach(name => document.body.style.removeProperty(name));
        ['--text-color', '--sub-text-color', '--accent-color', '--border-color', '--theme-text', '--theme-text-muted', '--theme-accent', '--theme-border', '--theme-border-active'].forEach(name => document.body.style.removeProperty(name));
    }
    const lightPalette = getResolvedColorMode() === 'light';
    document.body.classList.toggle('color-light', lightPalette);
    document.body.classList.toggle('color-dark', !lightPalette);
    const themeSurface = lightPalette ? '#f0f6fd' : ({ sf:'#051825', modern:'#141c2b', nerv:'#211813' })[appSettings.theme];
    const baseColor = appSettings.customColorEnabled && appSettings.customPanelColorEnabled ? appSettings.blurBaseColor || themeSurface : themeSurface;
    if (appSettings.customColorEnabled && appSettings.customPanelColorEnabled) {
        document.body.style.setProperty('--experience-surface', hexToRgbString(baseColor));
        document.body.style.setProperty('--rd-panel', hexToRgbString(baseColor));
        document.body.style.setProperty('--rd-bg', baseColor);
        document.body.style.setProperty('--panel-rgb', hexToRgbString(baseColor));
        document.body.style.setProperty('--bg-color', baseColor);
        document.documentElement.style.setProperty('--bg-gradient', makeAdaptiveGradient(baseColor));
    } else {
        document.body.style.removeProperty('--experience-surface');
        document.body.style.removeProperty('--rd-panel');
        document.body.style.removeProperty('--rd-bg');
        document.body.style.removeProperty('--panel-rgb');
        document.body.style.removeProperty('--bg-color');
        document.documentElement.style.removeProperty('--bg-gradient');
    }
    
    const op = Math.max(0, Math.min(100, Number(appSettings.bgOpacity) || 0)); const panelAlpha = (100 - op) / 100 * 0.8; document.documentElement.style.setProperty('--panel-alpha', panelAlpha); document.documentElement.style.setProperty('--panel-blur', '0px');
    const windowPanelColor = appSettings.customColorEnabled && appSettings.customWindowColorEnabled ? appSettings.windowPanelColor || themeSurface : themeSurface;
    const rawWindowAlpha = Number(appSettings.windowPanelAlpha);
    const windowPanelAlpha = op === 100 ? 0 : Math.max(0, Math.min(1, Number.isFinite(rawWindowAlpha) ? rawWindowAlpha / 100 : panelAlpha));
    document.documentElement.style.setProperty('--window-panel-rgb', hexToRgbString(windowPanelColor));
    document.documentElement.style.setProperty('--window-panel-alpha', windowPanelAlpha);
    document.documentElement.style.setProperty('--window-title-rgb', hexToRgbString(windowPanelColor));
    document.documentElement.style.setProperty('--window-title-alpha', windowPanelAlpha);
    const customDialogs = appSettings.customColorEnabled && appSettings.customColorScope === 'all';
    document.body.dataset.customColorScope = customDialogs ? 'all' : 'main';
    document.body.style.setProperty('--cms-dialog-surface', hexToRgbString(customDialogs && appSettings.customPanelColorEnabled ? baseColor : themeSurface));
    document.body.style.setProperty('--cms-dialog-text', customDialogs ? appSettings.customAccentColor : lightPalette ? '#172c41' : '#edf3fa');
    document.body.style.setProperty('--cms-dialog-muted', customDialogs ? `color-mix(in srgb, ${appSettings.customAccentColor} 75%, ${baseColor})` : lightPalette ? '#435d77' : '#b6c5d5');
    document.body.style.setProperty('--cms-dialog-border', customDialogs ? appSettings.customBorderColor : lightPalette ? '#8298b0' : '#52667e');
    document.body.style.setProperty('--cms-dialog-accent', customDialogs ? appSettings.customAccentColor : lightPalette ? ({sf:'#006f91',modern:'#215da5',nerv:'#9c4800'})[appSettings.theme] : ({sf:'#38dcf2',modern:'#64b5f6',nerv:'#ff9e29'})[appSettings.theme]);
    updateMobileBackgroundStart();
    const pOverlay = document.getElementById('pocket-overlay'); if (appSettings.pocketAlwaysOn) pOverlay.classList.add('always-on'); else pOverlay.classList.remove('always-on');
    applyPocketAppearance();
    applyDesktopPanelHeights();
    window.CmsDesktopLargeUI?.refreshSizing();
    window.dispatchEvent(new Event('cms-state-change'));
}

const POCKET_LAYOUT_ELEMENTS = {
    clock: 'pocket-clock-container', art: 'pocket-art', title: 'pocket-title-group', progress: 'pocket-progress-area', controls: 'pocket-controls', next: 'pocket-next-panel', unlock: 'pocket-unlock-btn'
};

function applyPocketAppearance() {
    const overlay = document.getElementById('pocket-overlay'); if (!overlay) return;
    overlay.classList.toggle('use-background', Boolean(appSettings.pocketUseBackground));
    overlay.style.setProperty('--pocket-dim', String(Math.max(0, Math.min(90, Number(appSettings.pocketBgDim))) / 100));
    overlay.style.setProperty('--pocket-bg-position', appSettings.bgPosition);
    overlay.style.setProperty('--pocket-bg-size', appSettings.bgSize);
    overlay.style.setProperty('--pocket-panel-alpha', String(1 - CmsStatePolicy.clamp(appSettings.pocketPanelOpacity, 28) / 100));
    const visibility = { clock: appSettings.pocketShowClock, art: appSettings.pocketShowArt, title: appSettings.pocketShowTitle, progress: appSettings.pocketShowProgress, controls: appSettings.pocketShowControls, unlock: appSettings.pocketShowUnlock };
    const custom = appSettings.pocketLayout && Object.keys(appSettings.pocketLayout).length > 0;
    overlay.classList.toggle('pocket-layout-custom', Boolean(custom));
    Object.entries(POCKET_LAYOUT_ELEMENTS).forEach(([key, id]) => {
        const el = document.getElementById(id); if (!el) return;
        el.classList.add('pocket-layout-item');
        const visible = visibility[key] !== false;
        el.classList.toggle('pocket-layout-hidden', !visible);
        const scale = Math.max(50, Math.min(220, Number(appSettings.pocketLayoutScale?.[key]) || 100)) / 100;
        el.style.setProperty('--pocket-item-scale', String(scale));
        const pos = appSettings.pocketLayout?.[key];
        if (pos && custom) { el.style.left = `${pos.x}%`; el.style.top = `${pos.y}%`; }
        else { el.style.removeProperty('left'); el.style.removeProperty('top'); }
    });
}

function beginPocketLayoutEditor() {
    const modal = document.getElementById('settings-modal'); const overlay = document.getElementById('pocket-overlay');
    modal.classList.add('hidden'); overlay.classList.remove('hidden'); document.body.classList.add('pocket-active'); applyPocketAppearance();
    if (Object.keys(POCKET_LAYOUT_ELEMENTS).some(key => !appSettings.pocketLayout?.[key])) {
        // Normal desktop mode uses a bottom grid; its box sizes differ from free layout.
        // Seed free-layout coordinates directly instead of copying incompatible grid boxes.
        const points = window.innerWidth > 720
            ? { clock: [25, 16], art: [25, 44], title: [65, 24], progress: [65, 38], controls: [65, 50], next: [65, 73], unlock: [25, 80] }
            : { clock: [50, 9], art: [50, 27], title: [50, 46], progress: [50, 56], controls: [50, 65], next: [50, 81], unlock: [50, 96] };
        appSettings.pocketLayout ||= {};
        Object.entries(points).forEach(([key, [x, y]]) => { appSettings.pocketLayout[key] ||= { x, y }; });
    }
    overlay.classList.add('layout-editing', 'pocket-layout-custom'); document.getElementById('pocket-layout-done').classList.remove('hidden'); applyPocketAppearance();
}

function setupPocketLayoutDrag() {
    const overlay = document.getElementById('pocket-overlay');
    overlay.addEventListener('click', event => {
        if (overlay.classList.contains('layout-editing') && event.target.closest('.pocket-layout-item')) {
            event.preventDefault(); event.stopImmediatePropagation();
        }
    }, true);
    Object.entries(POCKET_LAYOUT_ELEMENTS).forEach(([key, id]) => {
        const el = document.getElementById(id); if (!el || el.dataset.layoutDragReady === '1') return;
        el.dataset.layoutDragReady = '1';
        if (!el.querySelector(':scope > .pocket-resize-handle')) {
            const handle = document.createElement('span');
            handle.className = 'pocket-resize-handle';
            handle.dataset.resizeKey = key;
            el.appendChild(handle);
            handle.addEventListener('pointerdown', (e) => {
                if (!overlay.classList.contains('layout-editing')) return;
                e.preventDefault(); e.stopPropagation();
                try { handle.setPointerCapture(e.pointerId); } catch (_) {}
                const startX = e.clientX;
                const startScale = Number(appSettings.pocketLayoutScale?.[key] || 100);
                const resize = (ev) => {
                    const next = Math.max(50, Math.min(220, Math.round(startScale + (ev.clientX - startX) / 2)));
                    appSettings.pocketLayoutScale = appSettings.pocketLayoutScale || {};
                    appSettings.pocketLayoutScale[key] = next;
                    el.style.setProperty('--pocket-item-scale', String(next / 100));
                };
                const endResize = () => {
                    handle.removeEventListener('pointermove', resize);
                    handle.removeEventListener('pointerup', endResize);
                    handle.removeEventListener('pointercancel', endResize);
                    // Keep the layout draft until the settings Apply button.
                };
                handle.addEventListener('pointermove', resize);
                handle.addEventListener('pointerup', endResize);
                handle.addEventListener('pointercancel', endResize);
            });
        }
        el.addEventListener('pointerdown', (e) => {
            if (!overlay.classList.contains('layout-editing')) return;
            if (e.target?.classList?.contains('pocket-resize-handle')) return;
            e.preventDefault(); e.stopPropagation();
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
            const startBox = el.getBoundingClientRect();
            const offsetX = e.clientX - (startBox.left + startBox.width / 2);
            const offsetY = e.clientY - (startBox.top + startBox.height / 2);
            const move = (ev) => {
                const rect = overlay.getBoundingClientRect(); const box = el.getBoundingClientRect();
                const safeX = Math.min(rect.width - box.width / 2 - 8, Math.max(box.width / 2 + 8, ev.clientX - rect.left - offsetX));
                const safeY = Math.min(rect.height - box.height / 2 - 8, Math.max(box.height / 2 + 8, ev.clientY - rect.top - offsetY));
                const x = Math.max(0, Math.min(100, safeX / rect.width * 100)); const y = Math.max(0, Math.min(100, safeY / rect.height * 100));
                el.style.left = `${x}%`; el.style.top = `${y}%`; appSettings.pocketLayout[key] = { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
            };
            const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); };
            el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
        });
    });
    document.getElementById('pocket-layout-done').addEventListener('click', (e) => {
        e.stopPropagation(); overlay.classList.remove('layout-editing'); overlay.classList.add('hidden'); document.body.classList.remove('pocket-active'); e.currentTarget.classList.add('hidden'); applyPocketAppearance(); window.dispatchEvent(new Event('cms-settings-editor-return'));
    });
}

function beginBackgroundPositionEditor() {
    const modal = document.getElementById('settings-modal');
    modal?.classList.add('hidden');
    document.body.classList.add('bg-position-editing');
    let layer = document.getElementById('bgPositionEditingLayer');
    if (!layer) {
        layer = document.createElement('div');
        layer.id = 'bgPositionEditingLayer';
        layer.className = 'bg-position-editing-layer';
        document.body.appendChild(layer);
    }
    let hint = document.getElementById('bgPositionEditingHint');
    if (!hint) {
        hint = document.createElement('button');
        hint.id = 'bgPositionEditingHint';
        hint.className = 'bg-position-editing-hint';
        hint.textContent = '背景をドラッグして調整 / 完了';
        document.body.appendChild(hint);
    }
    let dragging = false;
    let start = null;
    const parsePosition = () => {
        const match = String(appSettings.bgPosition || '50% 50%').match(/(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%/);
        if (match) return { x: Number(match[1]), y: Number(match[2]) };
        if (appSettings.bgPosition === 'top') return { x: 50, y: 0 };
        if (appSettings.bgPosition === 'bottom') return { x: 50, y: 100 };
        return { x: 50, y: 50 };
    };
    let base = parsePosition();
    const finish = () => {
        document.body.classList.remove('bg-position-editing');
        window.removeEventListener('pointerdown', down, true);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        layer.remove();
        hint.remove();
        applyThemeSettings();
        applyPocketAppearance();
        window.dispatchEvent(new Event('cms-settings-editor-return'));
    };
    const down = (e) => {
        if (e.target === hint) return;
        dragging = true;
        start = { x: e.clientX, y: e.clientY, base: parsePosition() };
        try { document.body.setPointerCapture?.(e.pointerId); } catch (_) {}
        e.preventDefault();
    };
    const move = (e) => {
        if (!dragging || !start) return;
        const nextX = Math.max(0, Math.min(100, start.base.x + ((e.clientX - start.x) / window.innerWidth) * 100));
        const nextY = Math.max(0, Math.min(100, start.base.y + ((e.clientY - start.y) / window.innerHeight) * 100));
        appSettings.bgPosition = `${nextX.toFixed(1)}% ${nextY.toFixed(1)}%`;
        document.documentElement.style.setProperty('--bg-position', appSettings.bgPosition);
        layer.style.setProperty('--bg-position', appSettings.bgPosition);
        applyPocketAppearance();
    };
    const up = () => { dragging = false; base = parsePosition(); start = null; };
    hint.onclick = (e) => { e.stopPropagation(); finish(); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
}

function setupSettingsModal() {
    const modal = document.getElementById('settings-modal');
    // Keep one set of controls/event handlers while giving each task a dedicated tab.
    const smartTab = document.getElementById('tab-smart');
    const advancedTab = document.getElementById('tab-advanced');
    document.getElementById('set-color-mode').closest('.setting-row').after(document.getElementById('set-window-mode').closest('.setting-row'));
    const recommendationToggleRow = document.getElementById('set-recommendation-enabled').closest('.setting-row');
    const recommendationHeading = recommendationToggleRow.previousElementSibling;
    const recommendationOptions = document.getElementById('set-recommendation-behavior').closest('.setting-row');
    smartTab.append(recommendationHeading, recommendationToggleRow, recommendationOptions);
    advancedTab.prepend(document.getElementById('settings-data-management'), document.getElementById('set-data-saver').closest('.setting-row'), document.getElementById('set-use-firebase').closest('.setting-row'));
    window.setupSettingsRefinement?.();
    for (const id of ['set-force-pc-layout', 'set-window-mode', 'set-desktop-folder-width', 'set-clock-type']) {
        document.getElementById(id)?.closest('.setting-row')?.classList.add('settings-pc-only');
    }
    document.querySelector('.window-style-settings')?.classList.add('settings-pc-only');
    const updateDeviceSettingsVisibility = () => {
        const mobile = document.body.classList.contains('is-mobile');
        modal.querySelectorAll('.settings-pc-only').forEach(row => {
            row.hidden = mobile;
            if (mobile) row.style.setProperty('display', 'none', 'important');
            else row.style.removeProperty('display');
        });
    };
    window.addEventListener('resize', updateDeviceSettingsVisibility);
    window.addEventListener('cms-state-change', updateDeviceSettingsVisibility);
    const saveButton = document.getElementById('btn-save-settings');
    const saveStatus = document.getElementById('settings-save-status');
    let settingsBaseline = '';
    let settingsManualDirty = false;
    let settingsOpenSnapshot = null;
    const getSettingsFingerprint = () => JSON.stringify([...modal.querySelectorAll('input[id], select[id], textarea[id]')]
        .filter(element => element.type !== 'file' && !element.closest('.cms-audio-settings'))
        .map(element => [element.id, element.type === 'checkbox' ? element.checked : element.value]));
    const updateSettingsDirtyState = () => {
        if (modal.classList.contains('hidden')) return;
        const dirty = settingsManualDirty || getSettingsFingerprint() !== settingsBaseline;
        saveButton.disabled = !dirty;
        saveStatus.textContent = dirty ? '未保存の変更があります' : '変更はありません';
        saveStatus.classList.toggle('is-dirty', dirty);
        saveStatus.classList.remove('is-saved');
    };
    const markSettingsDirty = () => { settingsManualDirty = true; updateSettingsDirtyState(); };
    window.addEventListener('cms-settings-editor-return',()=>{
        document.getElementById('set-bg-position').value=appSettings.bgPosition;
        for(const key of ['clock','art','title','progress','controls','unlock']){
            const value=Number(appSettings.pocketLayoutScale?.[key]||100);
            document.getElementById(`set-pocket-scale-${key}`).value=value;
            document.getElementById(`pocket-scale-${key}-val`).textContent=value;
        }
        window.CmsUI?.openDialog(modal,{labelledBy:'settings-title',onEscape:()=>closeSettings({restore:true})});
        markSettingsDirty();
    });
    const closeSettings = ({ restore = false } = {}) => {
        if (restore && settingsOpenSnapshot) {
            appSettings = { ...settingsOpenSnapshot };
            window.CmsArtworkSettings?.open(appSettings);
            document.body.classList.toggle('settings-assist',Boolean(appSettings.settingAssist));
            applyThemeSettings();applyPocketAppearance();
            window.CmsDesktopLargeUI?.refreshSizing();
        }
        window.CmsUI?.closeDialog(modal);
        window.CmsArtworkSettings?.finish();
        settingsBaseline = '';
        settingsManualDirty = false;
        settingsOpenSnapshot = null;
    };
    modal.addEventListener('input', updateSettingsDirtyState);
    modal.addEventListener('change', updateSettingsDirtyState);
    document.getElementById('set-bg-img')?.addEventListener('change', markSettingsDirty);
    document.querySelectorAll('.tab-btn').forEach(btn => { btn.addEventListener('click', () => { document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active')); document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active')); btn.classList.add('active'); document.getElementById('tab-' + btn.dataset.tab).classList.add('active'); }); });

    document.getElementById('btn-open-settings').onclick = () => {
        updateDeviceSettingsVisibility();
        document.getElementById('set-device-name').value=appSettings.deviceName || 'このPC・ブラウザ';
        settingsOpenSnapshot = JSON.parse(JSON.stringify(appSettings));
        window.CmsArtworkSettings?.open(appSettings);
        const assist=document.getElementById('set-setting-assist');if(assist){assist.checked=Boolean(appSettings.settingAssist);assist.dispatchEvent(new Event('change'));}
        window.CmsDesktopLargeUI?.refreshSizing();
        document.getElementById('set-theme').value = appSettings.theme; document.getElementById('set-color-mode').value = appSettings.colorMode; document.getElementById('set-font-size').value = appSettings.baseFontSize; document.getElementById('font-val').textContent = appSettings.baseFontSize;
        document.getElementById('set-bg-position').value = appSettings.bgPosition; document.getElementById('set-bg-size').value = appSettings.bgSize;
        document.getElementById('set-opacity').value = appSettings.bgOpacity; document.getElementById('op-val').textContent = appSettings.bgOpacity;
        document.getElementById('set-nico-boost').value = appSettings.nicoBoost || 1.0; document.getElementById('boost-val').textContent = parseFloat(appSettings.nicoBoost || 1.0).toFixed(1);
        document.getElementById('set-default-sort').value = appSettings.defaultSortOrder || 'newest';
        
        document.getElementById('set-performance-mode').checked = appSettings.performanceMode; document.getElementById('set-data-saver').checked = appSettings.dataSaverMode;
        document.getElementById('set-music-mode').checked = Boolean(appSettings.musicMode);
        document.getElementById('set-recommendation-enabled').checked = appSettings.recommendationEnabled !== false;
        document.getElementById('set-show-recommendation-launcher').checked = appSettings.showRecommendationLauncher !== false;
        document.getElementById('set-recommendation-behavior').value = appSettings.recommendationLaunchBehavior || 'panel';
        const recommendationScope = document.getElementById('set-recommendation-scope');
        const savedScope = appSettings.recommendationLaunchScope || 'library';
        if (![...recommendationScope.options].some(option => option.value === savedScope)) {
            const option = document.createElement('option'); option.value = savedScope;
            if (savedScope.startsWith('folder:')) {
                try { option.textContent = `フォルダ：${decodeURIComponent(savedScope.slice(7))}`; }
                catch (_) { option.textContent = '保存済みの選曲対象'; }
            } else option.textContent = savedScope === 'site:youtube' ? 'YouTubeのみ' : savedScope === 'site:niconico' ? 'ニコニコのみ' : '保存済みの選曲対象';
            recommendationScope.appendChild(option);
        }
        recommendationScope.value = savedScope;
        document.getElementById('set-recommendation-profile').value = appSettings.recommendationProfile || 'standard';
        if (document.getElementById('set-recommendation-mode')) document.getElementById('set-recommendation-mode').value = appSettings.recommendationMode || 'smartRandom';
        if (document.getElementById('set-recommendation-confirm')) document.getElementById('set-recommendation-confirm').checked = appSettings.recommendationConfirmBeforePlay !== false;
        document.getElementById('set-recommendation-length').value = Math.max(1, Math.min(200, Number(appSettings.recommendationLength) || 20));
        document.getElementById('set-recommendation-excluded-tags').value = window.CMSRecommendationEngine.normalizeExcludedTags(appSettings.recommendationExcludedTags).join(', ');
        const excludedFolders = document.getElementById('set-recommendation-excluded-folders');
        if (excludedFolders) {
            const selected = new Set(window.CMSRecommendationEngine.normalizeExcludedFolders(appSettings.recommendationExcludedFolders));
            const actual = new Set(allItems.flatMap(item => [...(Array.isArray(item.folders) ? item.folders : []), item.folder]).filter(Boolean));
            excludedFolders.replaceChildren();
            for (const name of window.CMSRecommendationEngine.normalizeExcludedFolders([...actual, ...selected])) {
                const option = document.createElement('option'); option.value = name; option.selected = selected.has(name);
                option.textContent = name + (actual.has(name) ? '' : '（現在ライブラリにありません）'); excludedFolders.appendChild(option);
            }
        }
        document.getElementById('set-vocaloid-collection').checked = Boolean(appSettings.vocaloidCollectionEnabled);
        document.getElementById('set-resume-last-playback').checked = appSettings.resumeLastPlayback !== false;
        document.getElementById('set-show-thumbnails').checked = appSettings.showThumbnails;
        document.getElementById('set-show-clock').checked = Boolean(appSettings.showClock);
        document.getElementById('set-clock-type').value = appSettings.clockType || 'digital1';
        document.getElementById('set-pocket-clock-type').value = appSettings.pocketClockType || 'digital1';
        document.getElementById('set-pocket-always-on').checked = appSettings.pocketAlwaysOn; document.getElementById('set-pocket-swipe-unlock').checked = appSettings.pocketSwipeUnlock;
        document.getElementById('set-pocket-fullscreen-mode').value = appSettings.pocketFullscreenMode || 'browser';
        document.getElementById('set-force-pc-layout').checked = appSettings.forcePcLayout; document.getElementById('set-window-mode').checked = appSettings.windowMode;
        document.getElementById('set-use-firebase').checked = Boolean(appSettings.useFirebase);
        document.getElementById('set-use-custom-color').checked = appSettings.customColorEnabled; document.getElementById('set-accent-color').value = appSettings.customAccentColor; document.getElementById('set-border-color').value = appSettings.customBorderColor; document.getElementById('set-blur-base-color').value = appSettings.blurBaseColor || '#000000';
        document.getElementById('set-custom-color-scope').value = appSettings.customColorScope === 'all' ? 'all' : 'main';
        document.getElementById('set-custom-panel-color').checked = Boolean(appSettings.customPanelColorEnabled);
        document.getElementById('set-custom-window-color').checked = Boolean(appSettings.customWindowColorEnabled);
        const windowColorsLinkedEl = document.getElementById('set-window-colors-linked'); if (windowColorsLinkedEl) windowColorsLinkedEl.checked = true;
        document.getElementById('set-window-panel-color').value = appSettings.windowPanelColor || '#000000'; document.getElementById('set-window-panel-alpha').value = appSettings.windowPanelAlpha ?? 55; document.getElementById('window-panel-alpha-val').textContent = appSettings.windowPanelAlpha ?? 55;
        const windowTitleColorEl = document.getElementById('set-window-title-color'); if (windowTitleColorEl) windowTitleColorEl.value = appSettings.windowPanelColor || '#000000';
        const windowTitleAlphaEl = document.getElementById('set-window-title-alpha'); if (windowTitleAlphaEl) windowTitleAlphaEl.value = appSettings.windowPanelAlpha ?? 55;
        const windowTitleAlphaVal = document.getElementById('window-title-alpha-val'); if (windowTitleAlphaVal) windowTitleAlphaVal.textContent = appSettings.windowPanelAlpha ?? 55;
        document.getElementById('set-pocket-use-background').checked = Boolean(appSettings.pocketUseBackground); document.getElementById('set-pocket-bg-dim').value = appSettings.pocketBgDim ?? 35; document.getElementById('pocket-dim-val').textContent = appSettings.pocketBgDim ?? 35;
        document.getElementById('set-pocket-bg-manual').checked = Boolean(appSettings.pocketBgManual);
        document.getElementById('set-pocket-bg-x').value = appSettings.pocketBgX ?? 50; document.getElementById('pocket-bg-x-val').textContent = appSettings.pocketBgX ?? 50;
        document.getElementById('set-pocket-bg-y').value = appSettings.pocketBgY ?? 50; document.getElementById('pocket-bg-y-val').textContent = appSettings.pocketBgY ?? 50;
        document.getElementById('set-pocket-bg-scale').value = appSettings.pocketBgScale ?? 100; document.getElementById('pocket-bg-scale-val').textContent = appSettings.pocketBgScale ?? 100;
        document.getElementById('set-pocket-show-clock').checked = appSettings.pocketShowClock !== false; document.getElementById('set-pocket-show-art').checked = appSettings.pocketShowArt !== false; document.getElementById('set-pocket-show-title').checked = appSettings.pocketShowTitle !== false; document.getElementById('set-pocket-show-progress').checked = appSettings.pocketShowProgress !== false; document.getElementById('set-pocket-show-controls').checked = appSettings.pocketShowControls !== false; document.getElementById('set-pocket-show-unlock').checked = appSettings.pocketShowUnlock !== false;
        ['clock', 'art', 'title', 'progress', 'controls', 'unlock'].forEach(key => {
            const value = appSettings.pocketLayoutScale?.[key] ?? 100;
            document.getElementById(`set-pocket-scale-${key}`).value = value;
            document.getElementById(`pocket-scale-${key}-val`).textContent = value;
        });
        settingsManualDirty = false;
        settingsBaseline = getSettingsFingerprint();
        saveButton.disabled = true;
        saveStatus.textContent = '変更はありません';
        saveStatus.classList.remove('is-dirty', 'is-saved');
        window.CmsUI?.openDialog(modal, { labelledBy: 'settings-title', initialFocus: document.getElementById('set-theme'), onEscape: () => closeSettings({ restore: true }) });
    };

    document.getElementById('set-font-size').oninput = (e) => document.getElementById('font-val').textContent = e.target.value;
    document.getElementById('set-opacity').oninput = (e) => document.getElementById('op-val').textContent = e.target.value; document.getElementById('set-nico-boost').oninput = (e) => document.getElementById('boost-val').textContent = parseFloat(e.target.value).toFixed(1);
    document.getElementById('set-window-panel-alpha').oninput = (e) => document.getElementById('window-panel-alpha-val').textContent = e.target.value;
    const windowTitleAlphaInput = document.getElementById('set-window-title-alpha');
    if (windowTitleAlphaInput) windowTitleAlphaInput.oninput = (e) => { const val = document.getElementById('window-title-alpha-val'); if (val) val.textContent = e.target.value; };
    document.getElementById('set-pocket-bg-dim').oninput = (e) => document.getElementById('pocket-dim-val').textContent = e.target.value;
    document.getElementById('set-pocket-bg-x').oninput = (e) => document.getElementById('pocket-bg-x-val').textContent = e.target.value;
    document.getElementById('set-pocket-bg-y').oninput = (e) => document.getElementById('pocket-bg-y-val').textContent = e.target.value;
    document.getElementById('set-pocket-bg-scale').oninput = (e) => document.getElementById('pocket-bg-scale-val').textContent = e.target.value;
    ['clock', 'art', 'title', 'progress', 'controls', 'unlock'].forEach(key => {
        document.getElementById(`set-pocket-scale-${key}`).oninput = (e) => document.getElementById(`pocket-scale-${key}-val`).textContent = e.target.value;
    });

    document.getElementById('btn-close-settings').onclick = () => closeSettings({ restore: true });
    document.getElementById('btn-reset-settings').onclick = () => { if (confirm('初期化しますか？')) { localStorage.removeItem('cms_player_settings_v23'); clearBgImageDB(); location.reload(); } };
    document.getElementById('btn-clear-bg').onclick = () => {
        clearBgImageDB();
        window.CmsUI?.notify('背景画像をクリアしました。この操作はすぐに反映されます。', { type: 'success', title: '背景画像' });
    };
    const bgEditBtn = document.getElementById('btn-edit-bg-position');
    if (bgEditBtn) bgEditBtn.onclick = () => beginBackgroundPositionEditor();
    document.getElementById('btn-reset-window').onclick = () => {
        appSettings.windowPositions = {};
        appSettings.windowStates = {};
        markSettingsDirty();
        window.CmsUI?.notify('ウィンドウ配置を標準状態へ戻しました。保存して適用してください。', { type: 'info' });
    };
    document.getElementById('btn-edit-pocket-layout').onclick = () => {
        appSettings.pocketUseBackground = document.getElementById('set-pocket-use-background').checked; appSettings.pocketBgDim = Number(document.getElementById('set-pocket-bg-dim').value);
        appSettings.pocketBgManual = document.getElementById('set-pocket-bg-manual').checked; appSettings.pocketBgX = Number(document.getElementById('set-pocket-bg-x').value); appSettings.pocketBgY = Number(document.getElementById('set-pocket-bg-y').value); appSettings.pocketBgScale = Number(document.getElementById('set-pocket-bg-scale').value);
        appSettings.pocketShowClock = document.getElementById('set-pocket-show-clock').checked; appSettings.pocketShowArt = document.getElementById('set-pocket-show-art').checked; appSettings.pocketShowTitle = document.getElementById('set-pocket-show-title').checked; appSettings.pocketShowProgress = document.getElementById('set-pocket-show-progress').checked; appSettings.pocketShowControls = document.getElementById('set-pocket-show-controls').checked; appSettings.pocketShowUnlock = document.getElementById('set-pocket-show-unlock').checked;
        appSettings.pocketLayoutScale = appSettings.pocketLayoutScale || {};
        ['clock', 'art', 'title', 'progress', 'controls', 'unlock'].forEach(key => { appSettings.pocketLayoutScale[key] = Number(document.getElementById(`set-pocket-scale-${key}`).value); });
        beginPocketLayoutEditor();
    };
    document.getElementById('btn-reset-pocket-layout').onclick = () => {
        appSettings.pocketLayout = {};
        markSettingsDirty();
        applyPocketAppearance();
        window.CmsUI?.notify('ロック画面を標準配置へ戻しました。保存して適用してください。', { type: 'info' });
    };

    document.getElementById('btn-save-settings').onclick = async () => {
        appSettings.deviceName=(document.getElementById('set-device-name').value.trim() || 'このPC・ブラウザ').slice(0,60);
        appSettings.displaySettingsScope='device';appSettings.librarySettingsScope='account';
        const previousVocaloidCollectionEnabled = Boolean(appSettings.vocaloidCollectionEnabled);
        appSettings.recommendationEnabled = document.getElementById('set-recommendation-enabled').checked;
        appSettings.showRecommendationLauncher = document.getElementById('set-show-recommendation-launcher').checked;
        appSettings.recommendationLaunchBehavior = document.getElementById('set-recommendation-behavior').value;
        appSettings.recommendationLaunchScope = document.getElementById('set-recommendation-scope').value || appSettings.recommendationLaunchScope || 'library';
        appSettings.recommendationProfile = document.getElementById('set-recommendation-profile').value;
        appSettings.recommendationMode = document.getElementById('set-recommendation-mode')?.value || appSettings.recommendationMode || 'smartRandom';
        appSettings.recommendationConfirmBeforePlay = document.getElementById('set-recommendation-confirm')?.checked !== false;
        appSettings.recommendationLength = Math.max(1, Math.min(200, Math.round(Number(document.getElementById('set-recommendation-length').value) || 20)));
        appSettings.recommendationExcludedTags = window.CMSRecommendationEngine.normalizeExcludedTags(document.getElementById('set-recommendation-excluded-tags').value);
        appSettings.recommendationExcludedFolders = window.CMSRecommendationEngine.normalizeExcludedFolders([...document.querySelectorAll('#set-recommendation-excluded-folders option:checked')].map(option => option.value));
        appSettings.theme = document.getElementById('set-theme').value; appSettings.colorMode = document.getElementById('set-color-mode').value; appSettings.baseFontSize = document.getElementById('set-font-size').value; appSettings.bgPosition = document.getElementById('set-bg-position').value || appSettings.bgPosition; appSettings.bgSize = document.getElementById('set-bg-size').value || appSettings.bgSize; appSettings.bgOpacity = document.getElementById('set-opacity').value; appSettings.nicoBoost = document.getElementById('set-nico-boost').value; appSettings.defaultSortOrder = document.getElementById('set-default-sort').value;
        appSettings.performanceMode = document.getElementById('set-performance-mode').checked; appSettings.dataSaverMode = document.getElementById('set-data-saver').checked; appSettings.musicMode = document.getElementById('set-music-mode').checked; appSettings.vocaloidCollectionEnabled = document.getElementById('set-vocaloid-collection').checked; appSettings.resumeLastPlayback = document.getElementById('set-resume-last-playback').checked; appSettings.showThumbnails = document.getElementById('set-show-thumbnails').checked; appSettings.showClock = document.getElementById('set-show-clock').checked; appSettings.clockType = document.getElementById('set-clock-type').value; appSettings.pocketClockType = document.getElementById('set-pocket-clock-type').value; appSettings.pocketAlwaysOn = document.getElementById('set-pocket-always-on').checked; appSettings.pocketSwipeUnlock = document.getElementById('set-pocket-swipe-unlock').checked; appSettings.pocketFullscreenMode = document.getElementById('set-pocket-fullscreen-mode').value; appSettings.forcePcLayout = document.getElementById('set-force-pc-layout').checked; appSettings.windowMode = document.getElementById('set-window-mode').checked; appSettings.customColorEnabled = document.getElementById('set-use-custom-color').checked; appSettings.customAccentColor = document.getElementById('set-accent-color').value; appSettings.customBorderColor = document.getElementById('set-border-color').value; appSettings.blurBaseColor = document.getElementById('set-blur-base-color').value; appSettings.useFirebase = document.getElementById('set-use-firebase').checked;
        appSettings.windowColorsLinked = true; appSettings.windowPanelColor = document.getElementById('set-window-panel-color').value; appSettings.windowPanelAlpha = Number(document.getElementById('set-window-panel-alpha').value); appSettings.windowTitleColor = appSettings.windowPanelColor; appSettings.windowTitleAlpha = appSettings.windowPanelAlpha;
        appSettings.customColorScope = document.getElementById('set-custom-color-scope').value === 'all' ? 'all' : 'main';
        appSettings.customPanelColorEnabled = document.getElementById('set-custom-panel-color').checked;
        appSettings.customWindowColorEnabled = document.getElementById('set-custom-window-color').checked;
        appSettings.pocketUseBackground = document.getElementById('set-pocket-use-background').checked; appSettings.pocketBgDim = Number(document.getElementById('set-pocket-bg-dim').value); appSettings.pocketBgManual = document.getElementById('set-pocket-bg-manual').checked; appSettings.pocketBgX = Number(document.getElementById('set-pocket-bg-x').value); appSettings.pocketBgY = Number(document.getElementById('set-pocket-bg-y').value); appSettings.pocketBgScale = Number(document.getElementById('set-pocket-bg-scale').value); appSettings.pocketShowClock = document.getElementById('set-pocket-show-clock').checked; appSettings.pocketShowArt = document.getElementById('set-pocket-show-art').checked; appSettings.pocketShowTitle = document.getElementById('set-pocket-show-title').checked; appSettings.pocketShowProgress = document.getElementById('set-pocket-show-progress').checked; appSettings.pocketShowControls = document.getElementById('set-pocket-show-controls').checked; appSettings.pocketShowUnlock = document.getElementById('set-pocket-show-unlock').checked;
        appSettings.pocketLayoutScale = appSettings.pocketLayoutScale || {};
        ['clock', 'art', 'title', 'progress', 'controls', 'unlock'].forEach(key => { appSettings.pocketLayoutScale[key] = Number(document.getElementById(`set-pocket-scale-${key}`).value); });
        
        const fInput = document.getElementById('set-bg-img'); 
        if (fInput.files.length > 0) { await saveBgImageToDB(fInput.files[0]); }
        
        window.CmsArtworkSettings?.commit(appSettings);
        appSettings.settingAssist=document.getElementById('set-setting-assist')?.checked===true;
        saveSettings(); applyVolume(); updateLayoutMode(); applyThemeSettings(); applyWindowMode(); scheduleMarqueeUpdate();
        window.dispatchEvent(new Event('cms-recommendation-settings-change'));
        if (previousVocaloidCollectionEnabled !== Boolean(appSettings.vocaloidCollectionEnabled)) {
            buildLibrary();
            renderFolders();
            const nextFolderId = musicLibrary.some(folder => folder.id === currentFolderId) ? currentFolderId : '__all';
            selectFolder(nextFolderId, { preserveScroll: true });
        }
        settingsBaseline = getSettingsFingerprint();
        settingsManualDirty = false;
        saveButton.disabled = true;
        saveStatus.textContent = '設定を保存しました';
        saveStatus.classList.remove('is-dirty');
        saveStatus.classList.add('is-saved');
        window.CmsUI?.notify('設定を保存して適用しました。', { type: 'success', title: 'システム設定' });
        closeSettings();
    };
}

function getMarqueeSourceText(content) {
    const primary = content.querySelector('.marquee-copy-primary');
    return String(primary ? primary.textContent : content.textContent || '').trim();
}

function resetMarqueeContent(content) {
    const sourceText = getMarqueeSourceText(content);
    content.classList.remove('is-marquee');
    content.style.removeProperty('--marquee-shift');
    content.style.removeProperty('--marquee-duration');
    content.dataset.marqueeText = sourceText;
    if (content.childElementCount || content.textContent!==sourceText) content.replaceChildren(document.createTextNode(sourceText));
}

function buildMarqueeCopies(content, durationSeconds) {
    const text = content.dataset.marqueeText || getMarqueeSourceText(content);
    if (!text) return;
    const primary = document.createElement('span');
    primary.className = 'marquee-copy marquee-copy-primary';
    primary.textContent = text;
    const gap1 = document.createElement('span');
    gap1.className = 'marquee-gap';
    gap1.setAttribute('aria-hidden', 'true');
    const copy2 = document.createElement('span');
    copy2.className = 'marquee-copy';
    copy2.textContent = text;
    copy2.setAttribute('aria-hidden', 'true');
    const gap2 = gap1.cloneNode(true);
    const copy3 = copy2.cloneNode(true);
    content.replaceChildren(primary, gap1, copy2, gap2, copy3);
    const shift = primary.getBoundingClientRect().width + gap1.getBoundingClientRect().width;
    content.style.setProperty('--marquee-shift', `-${Math.ceil(shift)}px`);
    content.style.setProperty('--marquee-duration', `${durationSeconds.toFixed(2)}s`);
    content.classList.add('is-marquee');
}

function updateMarquee() {
    const generation = ++marqueeUpdateGeneration;
    const contents = [...document.querySelectorAll('.marquee-content')];
    contents.forEach(resetMarqueeContent);
    if (appSettings.performanceMode || !document.body.classList.contains('motion-full')) return;
    requestAnimationFrame(() => {
        if (generation !== marqueeUpdateGeneration) return;
        const paired = new Set();
        const groups = [];
        const pairRoots = [document.querySelector('.widget-info'), ...document.querySelectorAll('.w-t-info,.cms-next-info')].filter(Boolean);
        pairRoots.forEach(root => {
            const pair = [...root.querySelectorAll('.marquee-content')].slice(0, 2);
            if (!pair.length) return;
            pair.forEach(content => paired.add(content));
            groups.push(pair);
        });
        contents.forEach(content => { if (!paired.has(content)) groups.push([content]); });

        groups.forEach(group => {
            const measurements = group.map(content => {
                const wrapper = content.closest('.marquee-wrapper');
                const overflow = wrapper?.clientWidth > 0 ? Math.ceil(content.scrollWidth - wrapper.clientWidth) : 0;
                return { content, overflow };
            });
            const maxOverflow = Math.max(0, ...measurements.map(entry => entry.overflow));
            if (maxOverflow <= 2) return;
            const duration = Math.min(32, Math.max(12, 9 + maxOverflow / 28));
            measurements.forEach(entry => {
                if (entry.overflow > 2) buildMarqueeCopies(entry.content, duration);
            });
        });
    });
}
function scheduleMarqueeUpdate() {
    clearTimeout(marqueeUpdateTimer);
    marqueeUpdateTimer = setTimeout(updateMarquee, 100);
}
function setupMarqueeResizeObserver() {
    if (marqueeResizeObserver || typeof ResizeObserver !== 'function') return;
    marqueeResizeObserver = new ResizeObserver(() => scheduleMarqueeUpdate());
    ['widget-controls', 'widget-track-list-wrapper', 'right-pane', 'cms-next-preview'].forEach(id => {
        const element = document.getElementById(id);
        if (element) marqueeResizeObserver.observe(element);
    });
}

function handleFileImport(e) { const file = e.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = (ev) => { try { const data = JSON.parse(ev.target.result); processImportData(data); window.CmsWebFirebase?.cacheImportedData(data); importScreen.classList.add('hidden'); readyScreen.classList.remove('hidden'); } catch (err) { alert('JSON解析失敗'); } }; reader.readAsText(file); }
function processImportData(data, { restoreSettings = false } = {}) {
    const items = Array.isArray(data) ? data : (data.mediaItems || []);
    const saved = appSettings.resumeLastPlayback ? getSavedPlaybackState() : null;
    if (restoreSettings && !Array.isArray(data) && data.webSettings && typeof data.webSettings === 'object') {
        const known = Object.fromEntries(Object.keys(defaultSettings).filter(key => Object.hasOwn(data.webSettings, key)).map(key => [key, data.webSettings[key]]));
        appSettings = CmsStatePolicy.mergeSettings(defaultSettings, appSettings, known, true);
        saveSettings();
        currentSortOrder = appSettings.defaultSortOrder || 'newest';
        updateLayoutMode();
        applyThemeSettings();
    }
    if (!currentPlayingItem) restoreViewStateFromSession(saved);
    allItems = items.filter(i => i.site !== 'system').map((item, idx) => ({
        ...item,
        originalIndex: idx,
        safeDate: item.savedAt ? new Date(item.savedAt).getTime() : 0,
        safePlayCount: item.playCount || 0
    }));
    folderSettings = Array.isArray(data.folderSettings) ? data.folderSettings : [];
    folderSettingsByName = new Map(folderSettings.map(setting => [setting.folderName, setting]));
    if (allItems.length > 0) {
        buildLibrary(); renderFolders();
        const restored = currentPlayingItem ? null : resolveSavedPlaybackWithFallback(saved);
        const viewed = currentPlayingItem ? currentFolderId : (saved?.targetFolderId || restored?.folder?.id || saved?.folderId);
        selectFolder(musicLibrary.find(folder => folder.id === viewed)?.id || musicLibrary[0]?.id || '__all', { preserveScroll: true, skipSave: true });
        if (restored && currentFolderId === restored.folder.id) {
            scrollTrackIndexIntoView(restored.index, { force: true });
            const activeEl = trackListEl.querySelector(`.w-t-item[data-index="${restored.index}"]`);
            if (activeEl) setTimeout(() => scrollActiveTrackInList(activeEl), 120);
        }
    } else alert('データがありません');
}

window.CmsWebPlayer = {
    applyLibrary(data, source = 'cloud', options = {}) {
        const wasMainVisible = !mainApp.classList.contains('hidden');
        processImportData(data);
        // Keep device appearance and each floating window's scale while rebuilding metadata.
        if (options.silent || wasMainVisible) {
            importScreen.classList.add('hidden');
            readyScreen.classList.add('hidden');
            mainApp.classList.remove('hidden');
            setupBackgroundPlayback();
            startSilentAudio();
            scheduleMarqueeUpdate();
            setTimeout(() => startPlaybackFromCurrentLibrary(), 0);
        } else {
            importScreen.classList.add('hidden');
            readyScreen.classList.remove('hidden');
        }
        return { count: allItems.length, source };
    },
    getUseFirebase: () => Boolean(appSettings.useFirebase),
    getNicoPlaybackDiagnostics,
    setUseFirebase(value) {
        appSettings.useFirebase = value === true; saveSettings();
        if (appSettings.useFirebase) void window.CmsWebFirebase?.flushLibraryAdditions?.().catch(() => {});
    },
    getRemoteState() {
        const clock = getPlaybackClock();
        return { item: currentPlayingItem, playlist: currentPlaylist.map(item => ({ ...item, queueItemId: item._cmsQueueItemId })), index: currentIndex,
            queueId: currentPlaybackContext?.queueId || '', queueRevision: currentPlaybackContext?.queueRevision || 0,
            currentQueueItemId: currentPlayingItem?._cmsQueueItemId || '',
            playing: playbackMediaState === 'playing', intent: playbackIntent, mediaState: playbackMediaState,
            time: Number(clock.currentTime) || 0, duration: Number(clock.duration) || 0, volume: appSettings.pocketVolume,
            folderId: currentFolderId, playbackFolderId: currentPlaybackContext?.folderId || currentFolderId, sort: currentSortOrder,
            sortKeys: sortSongs(allItems.filter(item => !item.deleted)).slice(0,10000).map(item => window.CMSRecommendationEngine.normalizeContentKey(item)),
            folders: musicLibrary.map(folder => ({ id: folder.id, name: folder.name, count: folder.songs.length,
                ...(folder.id.startsWith('__') && !['__all','__smart_queue'].includes(folder.id) ? { contentKeys: folder.songs.slice(0,10000).map(item => window.CMSRecommendationEngine.normalizeContentKey(item)) } : {}) })),
            locked: !document.getElementById('pocket-overlay').classList.contains('hidden'), notice: nicoPlaybackNotice,
            settings: Object.fromEntries(['theme','performanceMode','dataSaverMode','musicMode','showThumbnails','showClock','resumeLastPlayback','recommendationEnabled','showRecommendationLauncher','recommendationLaunchBehavior','recommendationProfile','recommendationLength','recommendationLaunchScope'].map(key => [key, appSettings[key]])) };
    },
    remotePlayback(action, args = {}) {
        let operation;
        if (action === 'sort') { handleSortChange({target:{value:args.sort}}); }
        else if (action === 'play') { if (!currentPlayingItem) throw new Error('先に曲を選んでください。'); togglePlay(args.playing); }
        else if (action === 'next') operation = playNextVideo();
        else if (action === 'previous') operation = playPrevVideo();
        else if (action === 'seek') { const duration = getPlaybackClock().duration; if (!duration) throw new Error('再生時間を取得できません。'); const seconds = duration * args.ratio; if (currentPlayingItem?.site === 'niconico') requestNicoSeek(seconds); else ytPlayer?.seekTo(seconds, true); }
        else if (action === 'volume') { appSettings.pocketVolume = args.volume; applyVolume(); saveSettings(); }
        else if (action === 'lock') { const overlay = document.getElementById('pocket-overlay'); overlay.classList.toggle('hidden', !args.locked); }
        else if (action === 'track') {
            if (args.queueItemId) {
                const index = CmsStatePolicy.resolveQueueSelection(currentPlaylist, currentPlaybackContext, args);
                if (index < 0) throw new Error('再生キューが変更されました。一覧を更新してください。');
                operation = loadVideo(index);
                window.dispatchEvent(new Event('cms-state-change'));
                return operation;
            }
            const keyOf = item => window.CMSRecommendationEngine.normalizeContentKey(item);
            let songs = args.folderId === '__smart_queue' ? currentPlaylist.slice() : (musicLibrary.find(folder => folder.id === args.folderId)?.songs || []).filter(item => !item.deleted);
            const field = args.sort || 'custom';
            songs.sort((a,b) => field === 'recommended' && libraryRecommendationRanks ? (libraryRecommendationRanks.get(a)??Infinity)-(libraryRecommendationRanks.get(b)??Infinity) : field === 'newest' ? b.safeDate-a.safeDate : field === 'oldest' ? a.safeDate-b.safeDate : field === 'title_asc' ? String(a.title).localeCompare(String(b.title)) : field === 'title_desc' ? String(b.title).localeCompare(String(a.title)) : field === 'playCount_desc' ? b.safePlayCount-a.safePlayCount : a.originalIndex-b.originalIndex);
            const matches = songs.map((item, index) => keyOf(item) === args.contentKey ? index : -1).filter(index => index >= 0);
            const index = matches.length === 1 ? matches[0] : -1;
            if (index < 0) throw new Error('曲が変更されました。一覧を更新してください。');
            if (musicLibrary.some(folder => folder.id === args.folderId)) selectFolder(args.folderId);
            operation = playTrackFromView(songs, index, args.folderId);
        } else throw new Error('未対応の再生操作です。');
        window.dispatchEvent(new Event('cms-state-change'));
        return operation;
    },
    remoteSettings(values) {
        const booleanKeys = ['performanceMode','dataSaverMode','musicMode','showThumbnails','showClock','resumeLastPlayback','recommendationEnabled','showRecommendationLauncher'];
        const choices = { theme:['sf','modern','nerv'], recommendationProfile:['standard','stable','explore','rediscover'], recommendationLaunchBehavior:['panel','play'], recommendationLaunchScope:['library','currentFolder','favorites','vocaloid'] };
        for (const [key, value] of Object.entries(values)) {
            if (booleanKeys.includes(key) && typeof value === 'boolean' || choices[key]?.includes(value) || key === 'recommendationLength' && Number.isInteger(value) && value >= 1 && value <= 200) continue;
            throw new Error('この設定はPCで操作してください。');
        }
        Object.assign(appSettings, values); saveSettings(); applyThemeSettings();
        window.dispatchEvent(new Event('cms-recommendation-settings-change')); window.dispatchEvent(new Event('cms-state-change'));
    },
    getRecords: () => allItems.slice(),
    refreshRecommendedOrder() {
        if (currentSortOrder !== 'recommended' || !allItems.length) return;
        buildLibrary(); selectFolder(currentFolderId || musicLibrary[0]?.id);
    },
    getVisibleRecords: () => currentRenderSongs.slice(),
    getCurrentItem: () => currentPlayingItem,
    getQueuePreview: (limit = 3) => ({queueId:currentPlaybackContext?.queueId || '',queueRevision:currentPlaybackContext?.queueRevision || 0,
        items:currentPlaylist.slice(currentIndex + 1,currentIndex + 1 + Math.max(1,Math.min(10,Number(limit)||3))).map(item=>({
            queueItemId:item._cmsQueueItemId,title:item.title,artist:item.channelName || item.uploader || '',thumbnail:item.thumbnail || ''}))}),
    getRecommendationAttempt: () => recommendationAttempt,
    getActiveRecommendationQueue: () => activeRecommendationQueue,
    getRecommendationLaunchSettings: () => ({
        enabled: appSettings.recommendationEnabled !== false,
        behavior: appSettings.recommendationLaunchBehavior || 'panel',
        scope: appSettings.recommendationLaunchScope || 'library',
        profile: appSettings.recommendationProfile || 'standard',
        length: appSettings.recommendationLength || 20,
        mode: appSettings.recommendationMode || 'smartRandom',
        confirmBeforePlay: appSettings.recommendationConfirmBeforePlay !== false,
        excludedTags: window.CMSRecommendationEngine.normalizeExcludedTags(appSettings.recommendationExcludedTags),
        excludedFolders: window.CMSRecommendationEngine.normalizeExcludedFolders(appSettings.recommendationExcludedFolders)
    }),
    setRecommendationLaunchSettings(values = {}) {
        if (Object.hasOwn(values, 'mode')) {
            if (!['smartRandom','uniformRandom'].includes(values.mode)) throw new Error('選曲モードを確認してください。');
        }
        if (Object.hasOwn(values, 'profile') && !['standard','stable','explore','rediscover'].includes(values.profile)) throw new Error('選び方を確認してください。');
        if (Object.hasOwn(values, 'length') && (!Number.isInteger(Number(values.length)) || Number(values.length) < 1 || Number(values.length) > 200)) throw new Error('曲数は1〜200で指定してください。');
        if (Object.hasOwn(values, 'scope') && !(typeof values.scope === 'string' && (['library','currentFolder','favorites','vocaloid','site:youtube','site:niconico'].includes(values.scope) || /^folder:.{1,2000}$/.test(values.scope)))) throw new Error('選曲対象を確認してください。');
        if (Object.hasOwn(values, 'confirmBeforePlay') && typeof values.confirmBeforePlay !== 'boolean') throw new Error('再生前の確認設定を確認してください。');
        if (Object.hasOwn(values, 'mode')) appSettings.recommendationMode = values.mode;
        if (Object.hasOwn(values, 'profile')) appSettings.recommendationProfile = values.profile;
        if (Object.hasOwn(values, 'length')) appSettings.recommendationLength = Number(values.length);
        if (Object.hasOwn(values, 'scope')) appSettings.recommendationLaunchScope = values.scope;
        if (Object.hasOwn(values, 'confirmBeforePlay')) appSettings.recommendationConfirmBeforePlay = values.confirmBeforePlay;
        if (Object.hasOwn(values, 'excludedTags')) appSettings.recommendationExcludedTags = window.CMSRecommendationEngine.normalizeExcludedTags(values.excludedTags);
        if (Object.hasOwn(values, 'excludedFolders')) appSettings.recommendationExcludedFolders = window.CMSRecommendationEngine.normalizeExcludedFolders(values.excludedFolders);
        saveSettings();
        window.dispatchEvent(new Event('cms-recommendation-settings-change'));
        return this.getRecommendationLaunchSettings();
    },
    setRecommendationExcludedTags(tags) {
        appSettings.recommendationExcludedTags = window.CMSRecommendationEngine.normalizeExcludedTags(tags);
        saveSettings();
        window.dispatchEvent(new CustomEvent('cms-recommendation-settings-change', { detail: { excludedTagsOnly: true } }));
        return appSettings.recommendationExcludedTags.slice();
    },
    getRecommendationCurrentScope: () => ({ type: 'records', recordIds: (musicLibrary.find(folder => folder.id === currentFolderId)?.songs || []).map(item => item.id) }),
    setRecommendationExcludedFolders(folders) {
        appSettings.recommendationExcludedFolders = window.CMSRecommendationEngine.normalizeExcludedFolders(folders);
        saveSettings();
        window.dispatchEvent(new CustomEvent('cms-recommendation-settings-change', { detail: { excludedTagsOnly: true } }));
        return appSettings.recommendationExcludedFolders.slice();
    },
    getRecommendationVocaloidScope: () => ({ type: 'records', recordIds: allItems.filter(item => item?.vocaloidInfo?.matched === true).map(item => item.id) }),
    startRecommendation(items, context, queue) {
        activeRecommendationQueue=queue || null;
        startPlaylist(items,0,context);
    },
    replaceSmartTail(items, queue, expectedQueueId) {
        const head = activeRecommendationQueue, context = currentPlaybackContext;
        if (isTransitioning || !head?.smartModeId || head.queueId !== expectedQueueId || !context?.finite ||
            context.source !== 'smartRandom' || !queue?.smartModeId ||
            !CmsStatePolicy.sameQueueItem(currentPlayingItem,currentPlaylist[currentIndex])) return null;
        const keyOf = song => window.CMSRecommendationEngine.normalizeContentKey(song);
        const retained = currentPlaylist.filter((song,i) => i<=currentIndex || song._cmsPlayContext?.source==='manual' ||
            song._cmsPlayContext?.pinned || song.pinned || song._cmsManual);
        const seen = new Set(retained.map(keyOf));
        const refs = new Map(queue.items.map(row => [row.contentKey,row]));
        const oldRefs = new Map(head.items.map(row => [row.contentKey,row]));
        const added = [];
        for (const song of items) {
            const key = keyOf(song);
            if (seen.has(key) || !refs.has(key)) continue;
            seen.add(key);
            const ref=refs.get(key);
            added.push({...song,_cmsPlayContext:{source:queue.mode,originMode:queue.mode,queueId:queue.queueId,
                originQueueId:queue.queueId,originProfile:queue.profile,originEngineVersion:ref.originEngineVersion,
                originConfigVersion:ref.originConfigVersion},_cmsQueueId:context.queueId,
                _cmsQueueItemId:CmsStatePolicy.createIdentity('item')});
        }
        const merged = retained.concat(added);
        const mergedRefs = merged.map((song,index) => {
            const key = keyOf(song);
            const ref = index<retained.length ? oldRefs.get(key) : refs.get(key);
            return {...(ref || {contentKey:key,recordId:song.id,title:song.title,url:song.url}),orderIndex:index};
        });
        currentPlaylist = merged;
        context.queueRevision++;
        context.recommendationQueueId=queue.queueId;
        activeRecommendationQueue={...queue,items:mergedRefs,actualLength:merged.length,
            queueRevision:1,segments:[{generationQueueId:head.queueId,start:0,length:retained.length},
                {generationQueueId:queue.queueId,start:retained.length,length:added.length}]};
        refreshPlaybackQueueFolder();
        updateActiveTrackUI({ensureVisible:false});
        window.dispatchEvent(new Event('cms-state-change'));
        saveCurrentSession({force:true});
        return activeRecommendationQueue;
    },
    appendRecommendation(items, queue, expected) {
        const head=activeRecommendationQueue;
        if (!head || head.queueId!==expected.queueId || head.queueRevision!==expected.queueRevision || head.mode!==queue.mode || currentPlaybackContext?.source!==head.mode)
            throw new Error('追加先のキューが変わりました。再生成してください。');
        const keyOf=item=>window.CMSRecommendationEngine.normalizeContentKey(item);
        const keys=new Set(currentPlaylist.map(keyOf));
        for (const item of items) {
            const key=keyOf(item);
            if (!key || keys.has(key)) throw new Error('追加曲に重複または非対応URLがあります。再生成してください。');
            keys.add(key);
        }
        if (!items.length || currentPlaylist.length+items.length>window.CMSRecommendationEngine.DEFAULT_CONFIG.maxQueueLength) throw new Error('追加曲数が範囲外です。');
        if (queue.items?.length!==currentPlaylist.length+items.length ||
            currentPlaylist.some((item,index)=>keyOf(item)!==queue.items[index].contentKey) ||
            items.some((item,index)=>keyOf(item)!==queue.items[currentPlaylist.length+index].contentKey)) throw new Error('キューの順序が変わりました。再生成してください。');
        const appended = CmsStatePolicy.createQueueItems(items, currentPlaybackContext.queueId)
            .map((item, index) => ({ ...item, _cmsQueueItemId: `${currentPlaybackContext.queueId}:item:${currentPlaylist.length + index}` }));
        currentPlaylist.push(...appended);
        activeRecommendationQueue={...queue,queueId:head.queueId,queueRevision:head.queueRevision+1};
        currentPlaybackContext.queueRevision=(Number(currentPlaybackContext.queueRevision) || 1)+1;
        refreshPlaybackQueueFolder();
        updatePlayerUI(currentPlayingItem);
        window.dispatchEvent(new Event('cms-state-change'));
        saveCurrentSession({force:true});
        return activeRecommendationQueue;
    }
};

function startPlaybackFromCurrentLibrary() {
    if (!musicLibrary.length || currentPlayingItem) return false;
    const saved = appSettings.resumeLastPlayback ? getSavedPlaybackState() : null;
    if (saved?.playbackContext?.finite && saved.finiteItems?.length) {
        activeRecommendationQueue=saved.activeRecommendationQueue || null;
        const items = saved.finiteItems.map(ref => {
            const record = allItems.find(item => item.id === ref.id && window.CMSRecommendationEngine.normalizeContentKey(item) === ref.contentKey)
                || allItems.find(item => window.CMSRecommendationEngine.normalizeContentKey(item) === ref.contentKey);
            return record ? { ...record, _cmsPlayContext: ref._cmsPlayContext, _cmsQueueId: ref._cmsQueueId, _cmsQueueItemId: ref._cmsQueueItemId } : null;
        }).filter(Boolean);
        const occurrence = items.findIndex(item => item._cmsQueueItemId === saved.queueItemId);
        const index = occurrence >= 0 ? occurrence : Math.min(Math.max(Number(saved.index) || 0, 0), items.length - 1);
        if (items.length) { startPlaylist(items, Math.max(0, index), { ...saved.playbackContext, restoredAttempt: saved.recommendationAttempt }); seekSavedPlaybackTime(saved); return true; }
    }
    restoreViewStateFromSession(saved);
    if (saved) { buildLibrary(); renderFolders(); }
    const restored = resolveSavedPlaybackWithFallback(saved);
    const f = restored?.folder
        || musicLibrary.find(folder => folder.id === currentFolderId)
        || musicLibrary.find(folder => folder.id === '__all')
        || musicLibrary[0];
    if (!f?.songs?.length) return false;
    const index = restored ? restored.index : 0;
    if (f.id && f.id !== currentFolderId) selectFolder(f.id, { preserveScroll: true, skipSave: true });
    startPlaylist(f.songs, Math.min(Math.max(index, 0), f.songs.length - 1), { folderId: f.id, sortOrder:currentSortOrder, source: 'unknown', restoredAttempt: saved?.recommendationAttempt });
    if (saved?.currentTime) saveCurrentSession({ force: true, currentTime: Number(saved.currentTime) || 0 });
    seekSavedPlaybackTime(saved);
    return true;
}

function startGame() {
    readyScreen.classList.add('hidden'); setupBackgroundPlayback(); startSilentAudio(); mainApp.classList.remove('hidden'); scheduleMarqueeUpdate();
    startPlaybackFromCurrentLibrary();
}

const PLAYBACK_QUEUE_FOLDER_ID = '__smart_queue';
const VIRTUAL_LIBRARY_FOLDER_IDS = new Set(['__all', '__vocaloid', PLAYBACK_QUEUE_FOLDER_ID]);
function isVirtualLibraryFolderId(id) { return VIRTUAL_LIBRARY_FOLDER_IDS.has(id); }

function getPlaybackQueueFolder() {
    if (!currentPlaybackContext?.finite || !currentPlaylist.length) return null;
    const name = currentPlaybackContext.source === 'uniformRandom' ? '再生中：ランダム選曲'
        : currentPlaybackContext.source === 'generatedFolder' ? '再生中：生成フォルダ'
        : currentPlaybackContext.source === 'history' ? '再生中：履歴キュー' : '再生中：スマート選曲';
    return { id: PLAYBACK_QUEUE_FOLDER_ID, name, songs: currentPlaylist.slice() };
}

function refreshPlaybackQueueFolder({ select = false } = {}) {
    buildLibrary();
    renderFolders();
    if (select && getPlaybackQueueFolder()) {
        selectFolder(PLAYBACK_QUEUE_FOLDER_ID, { preserveScroll: false, skipSave: true, followPlayback: true });
    } else if (currentFolderId === PLAYBACK_QUEUE_FOLDER_ID) {
        selectFolder(getPlaybackQueueFolder() ? PLAYBACK_QUEUE_FOLDER_ID : '__all', { preserveScroll: true, skipSave: true });
    }
}

function playTrackFromView(songs, index, folderId = currentFolderId) {
    if (folderId === PLAYBACK_QUEUE_FOLDER_ID) {
        if (!currentPlaybackContext?.finite || !CmsStatePolicy.sameQueueItem(songs[index], currentPlaylist[index])) return;
        playbackIntent = 'playing';
        playbackMediaState = 'loading';
        return loadVideo(index);
    }
    return startPlaylist(songs, index, { folderId, sortOrder: currentSortOrder });
}

let libraryRecommendationRanks = null;
function buildLibrary() {
    libraryRecommendationRanks = null;
    if (currentSortOrder === 'recommended' && window.CmsRecommendationOrdering) {
        const store = window.CmsRecommendationStore, snapshot = store?.peek?.();
        const ranked = window.CmsRecommendationOrdering.order(allItems, { history: snapshot?.history || [], preferences: store?.preferences?.(snapshot) || [] });
        libraryRecommendationRanks = new Map(ranked.map((record,index)=>[record,index]));
    }
    const fMap = new Map(); const fOrderIndex = new Map();
    folderSettingsByName = new Map(folderSettings.map(setting => [setting.folderName, setting]));
    const items = allItems.filter(i => {
        if (excludeNico && i.site === 'niconico') return false;
        if (!currentSearchQuery) return true;
        const q = currentSearchQuery.toLowerCase();
        return [i.title, i.channelName, i.uploader, i.memo, ...(i.tags || [])]
            .filter(Boolean)
            .some(value => String(value).toLowerCase().includes(q));
    });
    items.forEach(i => {
        const fs = i.folders && i.folders.length > 0 ? i.folders : [i.folder || 'Manual'];
        fs.forEach(f => {
            if (!fMap.has(f)) {
                fMap.set(f, []);
                fOrderIndex.set(f, fOrderIndex.size);
            }
            fMap.get(f).push(i);
        });
    });
    const fNames = [...fMap.keys()].sort((a, b) => {
        const sA = folderSettingsByName.get(a);
        const sB = folderSettingsByName.get(b);
        const orderA = sA && typeof sA.order === 'number' ? sA.order : (fOrderIndex.get(a) ?? 0) + 10000;
        const orderB = sB && typeof sB.order === 'number' ? sB.order : (fOrderIndex.get(b) ?? 0) + 10000;
        return orderA - orderB;
    });
    const virtualFolders = [{ id: '__all', name: 'All', songs: sortSongs(items, '__all') }];
    const playbackQueueFolder = getPlaybackQueueFolder();
    if (playbackQueueFolder) virtualFolders.push(playbackQueueFolder);
    if (appSettings.vocaloidCollectionEnabled) {
        virtualFolders.push({
            id: '__vocaloid',
            name: 'ボカロ / Kiite',
            songs: sortSongs(items.filter(item => item?.vocaloidInfo?.matched === true), '__vocaloid')
        });
    }
    musicLibrary = [...virtualFolders, ...fNames.map(n => ({ id: n, name: n, songs: sortSongs(fMap.get(n), n) }))];
}
function sortSongs(songs, folderId) {
    if (currentSortOrder === 'recommended' && libraryRecommendationRanks) {
        const ranked = [...songs].sort((a,b)=>(libraryRecommendationRanks.get(a)??Infinity)-(libraryRecommendationRanks.get(b)??Infinity));
        if (!folderId) return ranked;
        const saved = !currentPlayingItem && appSettings.resumeLastPlayback ? restoringRankedSession : null;
        const live = currentPlaybackContext?.folderId===folderId && currentPlaybackContext.sortOrder==='recommended';
        if (!live && !(saved?.folderId===folderId && Array.isArray(saved.rankedItems))) return ranked;
        // Keep the viewed folder in the same order as its active playback queue.
        // Newly added records follow the queued tracks in their calculated order.
        const key = item => JSON.stringify([item.id ?? null, window.CMSRecommendationEngine.normalizeContentKey(item)]);
        const ranks = new Map();
        if (live) currentPlaylist.forEach((item, index) => { const id = key(item); if (!ranks.has(id)) ranks.set(id, index); });
        else saved.rankedItems.forEach((pair,index)=>ranks.set(JSON.stringify(pair),index));
        return ranked.sort((a,b)=>(ranks.get(key(a))??Infinity)-(ranks.get(key(b))??Infinity));
    }
    return[...songs].sort((a, b) => { const sf = (s) => s || ""; switch (currentSortOrder) { case 'title_asc': return sf(a.title).localeCompare(sf(b.title)); case 'title_desc': return sf(b.title).localeCompare(sf(a.title)); case 'newest': return b.safeDate - a.safeDate; case 'oldest': return a.safeDate - b.safeDate; case 'playCount_desc': return b.safePlayCount - a.safePlayCount; case 'custom': default: return a.originalIndex - b.originalIndex; } });
}

function renderFolders() {
    folderListEl.innerHTML = ''; const mList = document.getElementById('mobile-folder-list-modal'); if (mList) mList.innerHTML = '';
    if (!musicLibrary.length) {
        window.CmsUI?.renderEmptyState(folderListEl, {
            title: 'フォルダがありません',
            description: 'JSONを読み込むか、URLから動画を追加してください。',
            actions: [{ label: 'URLから動画を追加', onClick: () => document.getElementById('btn-add-video-url')?.click() }]
        });
        return;
    }
    musicLibrary.forEach(f => {
        const folderIcon = f.id === '__all' ? 'library' : ['__vocaloid', PLAYBACK_QUEUE_FOLDER_ID].includes(f.id) ? 'music' : 'folder';
        const div = document.createElement('div');
        div.className = 'w-f-item';
        const name = document.createElement('span');
        name.className = 'w-f-name';
        name.textContent = f.name;
        const count = document.createElement('span');
        count.className = 'w-f-count';
        count.textContent = f.songs.length.toLocaleString('ja-JP');
        div.replaceChildren(CmsIcons.create(folderIcon), name, count);
        div.dataset.folderId = f.id; div.title = f.name; div.onclick = () => selectFolder(f.id);
        window.CmsUI?.makeInteractive(div, { role: 'option', label: `${f.name}、${f.songs.length}件`, selected: f.id === currentFolderId });
        folderListEl.appendChild(div);
        if (mList) { 
            const mDiv = document.createElement('div'); mDiv.className = 'm-f-item'; mDiv.dataset.folderId = f.id; 
            mDiv.innerHTML = `
                ${f.id === currentFolderId ? '<i class="fas fa-check"></i>' : '<i class="fas fa-check" style="visibility:hidden;"></i>'}
                <span>${f.name}</span>
                <i class="fas fa-music"></i>
            `; 
            mDiv.onclick = () => { selectFolder(f.id); window.CmsUI?.closeDialog(document.getElementById('mobile-folder-modal')); };
            window.CmsUI?.makeInteractive(mDiv, { role: 'option', label: `${f.name}、${f.songs.length}件`, selected: f.id === currentFolderId });
            mList.appendChild(mDiv); 
        }
    });
    populateEditFolders();
}

function updateDesktopLibraryContext(name, countLabel) {
    const safeName = String(name || 'すべてのアイテム');
    const safeCount = String(countLabel || '--件のアイテム');
    ['pc-current-folder-name', 'current-folder-title'].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.textContent = safeName;
    });
    ['pc-current-folder-count', 'pc-track-folder-count'].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.textContent = safeCount;
    });
}

function normalizeVocaloidGroupMode(value) {
    return ['videos', 'uploader', 'channel'].includes(value) ? value : 'videos';
}

function getVocaloidGroupName(item, mode) {
    if (mode === 'channel') return item.channelName || item.uploader || 'チャンネル不明';
    return item.uploader || item.vocaloidInfo?.creatorName || item.channelName || '投稿者不明';
}

function updateVocaloidGroupingControls(folderId) {
    const modeSelect = document.getElementById('vocaloid-group-mode');
    const backButton = document.getElementById('vocaloid-group-back');
    const isVocaloid = folderId === '__vocaloid';
    modeSelect?.classList.toggle('hidden', !isVocaloid);
    if (modeSelect && isVocaloid) modeSelect.value = normalizeVocaloidGroupMode(appSettings.vocaloidGroupMode);
    backButton?.classList.toggle('hidden', !isVocaloid || !currentVocaloidGroup);
}

function renderVocaloidGroups(songs, mode) {
    const isChannelMode = mode === 'channel';
    const groups = new Map();
    songs.forEach(song => {
        const name = getVocaloidGroupName(song, mode);
        if (!groups.has(name)) groups.set(name, { name, songs: [], thumbnail: song.channelIcon || song.thumbnail || '' });
        const group = groups.get(name);
        group.songs.push(song);
        if (!group.thumbnail && (song.channelIcon || song.thumbnail)) group.thumbnail = song.channelIcon || song.thumbnail;
    });
    const orderedGroups = [...groups.values()].sort((left, right) => right.songs.length - left.songs.length || left.name.localeCompare(right.name, 'ja'));
    currentRenderSongs = [];
    currentRenderedCount = 0;
    trackVirtualStart = -1;
    trackVirtualEnd = -1;
    trackListEl.scrollTop = 0;
    trackListEl.replaceChildren();
    const groupedTitle = `ボカロ / Kiite / ${isChannelMode ? 'チャンネル別' : '投稿者別'}`;
    const groupedCount = `${orderedGroups.length}グループ / ${songs.length}動画`;
    updateDesktopLibraryContext(groupedTitle, groupedCount);
    document.getElementById('current-folder-count').textContent = groupedCount;
    if (!orderedGroups.length) {
        trackListEl.innerHTML = '<div style="padding:20px; text-align:center;">ボカロ判定済みの動画がありません</div>';
        return;
    }
    const fragment = document.createDocumentFragment();
    orderedGroups.forEach((group, index) => {
        const row = document.createElement('div');
        row.className = 'w-t-item vocaloid-web-group-item';
        row.title = group.name;
        const thumbnail = group.thumbnail || "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>";
        row.innerHTML = `
            <span class="w-t-idx">${index + 1}</span>
            <img class="w-t-thumb vocaloid-web-group-thumb" src="${escapeHTML(thumbnail)}" loading="lazy">
            <div class="w-t-info overflow-hidden">
                <div class="marquee-wrapper"><span class="track-title-text marquee-content">${escapeHTML(group.name)}</span></div>
                <div class="marquee-wrapper"><span class="track-artist-text marquee-content">${group.songs.length}動画・${isChannelMode ? 'チャンネル' : '投稿者'}</span></div>
            </div>`;
        row.onclick = () => {
            currentVocaloidGroup = { mode, name: group.name };
            selectFolder('__vocaloid');
        };
        window.CmsUI?.makeInteractive(row, { role: 'option', label: `${group.name}、${group.songs.length}動画` });
        fragment.appendChild(row);
    });
    trackListEl.appendChild(fragment);
    scheduleMarqueeUpdate();
}

function selectFolder(id, options = {}) {
    if (!options.preserveScroll && !options.followPlayback) window.__cmsFollowPlaybackView=false;
    if (id !== currentFolderId || id !== '__vocaloid') currentVocaloidGroup = null;
    currentFolderId = id;
    document.querySelectorAll('.w-f-item').forEach(e => {
        const active = e.dataset.folderId === id;
        e.classList.toggle('active', active);
        e.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.m-f-item').forEach(e => { 
        const act = e.dataset.folderId === id; e.classList.toggle('active', act); e.setAttribute('aria-selected', String(act));
        e.innerHTML = `
            ${act ? '<i class="fas fa-check"></i>' : '<i class="fas fa-check" style="visibility:hidden;"></i>'}
            <span>${e.querySelector('span').textContent}</span>
            <i class="fas fa-music"></i>
        `;
    });
    
    const filterSelect = document.getElementById('widget-folder-select');
    if(filterSelect && filterSelect.value !== id) filterSelect.value = id;

    const f = musicLibrary.find(f => f.id === id); 
    if (f) { 
        const name = f.name;
        const folderTitle = document.getElementById('current-folder-title');
        const folderName = document.getElementById('current-folder-name');
        const folderCount = document.getElementById('current-folder-count');
        if (folderTitle) folderTitle.textContent = name;
        if (folderName) {
            const icon = document.createElement('i');
            icon.className = 'fas fa-chevron-down';
            icon.style.cssText = 'font-size:0.8rem; opacity:0.7; margin-left:5px;';
            folderName.replaceChildren(document.createTextNode(name), icon);
        }
        if (folderCount) folderCount.textContent = `${f.songs.length}件のアイテム`;
        updateDesktopLibraryContext(name, `${f.songs.length}件のアイテム`);
    }
    selectedItems.clear(); updateEditBar();
    updateVocaloidGroupingControls(id);
    const vocaloidMode = normalizeVocaloidGroupMode(appSettings.vocaloidGroupMode);
    if (f && id === '__vocaloid' && vocaloidMode !== 'videos') {
        if (currentVocaloidGroup?.mode === vocaloidMode) {
            const groupedSongs = f.songs.filter(song => getVocaloidGroupName(song, vocaloidMode) === currentVocaloidGroup.name);
            const modeLabel = vocaloidMode === 'channel' ? 'チャンネル' : '投稿者';
            const groupedTitle = `ボカロ / ${modeLabel}: ${currentVocaloidGroup.name}`;
            const groupedCount = `${groupedSongs.length}件のアイテム`;
            updateDesktopLibraryContext(groupedTitle, groupedCount);
            document.getElementById('current-folder-count').textContent = groupedCount;
            document.getElementById('vocaloid-group-back')?.classList.remove('hidden');
            renderTracks(groupedSongs, { preserveScroll: Boolean(options.preserveScroll) });
        } else {
            currentVocaloidGroup = null;
            updateVocaloidGroupingControls(id);
            renderVocaloidGroups(f.songs, vocaloidMode);
        }
    } else {
        renderTracks(f ? f.songs :[], { preserveScroll: Boolean(options.preserveScroll) });
    }
    if (!options.skipSave) saveCurrentSession({ force: true, currentTime: getPlaybackClock()?.currentTime || 0 });
    window.dispatchEvent(new Event('cms-state-change'));
}

function escapeHTML(str) { return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

function getStatsItemFolders(item) {
    const values = Array.isArray(item?.folders) && item.folders.length ? item.folders : [item?.folder];
    const normalized = [...new Set(values.map(value => String(value || '').trim()).filter(Boolean))];
    return normalized.length ? normalized : ['未分類'];
}

function getStatsChannel(item) {
    return String(item?.channelName || item?.uploader || item?.vocaloidInfo?.creatorName || '投稿者不明').trim() || '投稿者不明';
}

function statsDateKey(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function buildStatsModel(items, historyEvents = [], now = Date.now()) {
    const mediaItems = (Array.isArray(items) ? items : []).filter(item => item?.site !== 'system');
    const addGroup = (map, name, item) => {
        const key = String(name || '不明').trim() || '不明';
        const current = map.get(key) || { name: key, count: 0, plays: 0 };
        current.count += 1;
        current.plays += Math.max(0, Number(item?.playCount) || 0);
        map.set(key, current);
    };
    const sites = new Map();
    const folders = new Map();
    const channels = new Map();
    let totalPlays = 0;
    let totalDuration = 0;
    let cumulativeSeconds = 0;
    let playedItems = 0;
    let favorite = null;
    for (const item of mediaItems) {
        const plays = Math.max(0, Number(item.playCount) || 0);
        const duration = Math.max(0, Number(item.duration) || 0);
        totalPlays += plays;
        totalDuration += duration;
        cumulativeSeconds += duration * plays;
        if (plays > 0) playedItems += 1;
        if (!favorite || plays > favorite.plays) favorite = { title: item.title || '無題', plays };
        addGroup(sites, item.site || 'その他', item);
        getStatsItemFolders(item).forEach(folder => addGroup(folders, folder, item));
        addGroup(channels, getStatsChannel(item), item);
    }
    const sortGroups = map => [...map.values()].sort((a, b) => b.plays - a.plays || b.count - a.count || a.name.localeCompare(b.name, 'ja'));
    const historyInput=[...new Map((Array.isArray(historyEvents)?historyEvents:[]).map((event,index)=>[event.eventId || `${event.mediaId}|${event.playedAt}|${event.source || index}`,event])).values()];
    const partialPlays=historyInput.filter(event=>event.outcome==='partial' && event.countedAsPlay===false && Number(event.listenedSeconds)>=30).length;
    const rawHistory = historyInput.filter(event=>event.countedAsPlay!==false && !['skipped','failed','error','technicalError','cancelled'].includes(event.outcome))
        .filter(event => Number.isFinite(new Date(event?.playedAt).getTime()))
        .sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt));
    const itemById = new Map(mediaItems.map(item => [String(item.id || ''), item]));
    const itemByUrl = new Map(mediaItems.filter(item => item?.url).map(item => [String(item.url), item]));
    const history = rawHistory.map(event => ({
        ...event,
        item: itemById.get(String(event.mediaId || '')) || itemByUrl.get(String(event.url || '')) || null
    }));
    const recent = history.length ? history.slice(0, 50).map(event => ({
        mediaId: event.mediaId || event.item?.id || '',
        title: event.title || event.item?.title || '無題',
        artist: getStatsChannel(event.item),
        site: event.site || event.item?.site || '',
        folder: event.folder || getStatsItemFolders(event.item)[0],
        playedAt: event.playedAt,
        item: event.item
    })) : mediaItems.filter(item => Number.isFinite(new Date(item.lastPlayedAt).getTime()))
        .sort((a, b) => new Date(b.lastPlayedAt) - new Date(a.lastPlayedAt)).slice(0, 50).map(item => ({
            mediaId: item.id || '', title: item.title || '無題', artist: getStatsChannel(item), site: item.site || '',
            folder: getStatsItemFolders(item)[0], playedAt: item.lastPlayedAt, item
        }));
    const dailyCounts = new Map();
    const dailySource = history.length ? history : recent;
    dailySource.forEach(event => {
        const key = statsDateKey(event.playedAt);
        if (key) dailyCounts.set(key, (dailyCounts.get(key) || 0) + 1);
    });
    const daily = [];
    for (let offset = 13; offset >= 0; offset -= 1) {
        const date = new Date(now);
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() - offset);
        const key = statsDateKey(date);
        daily.push({ key, label: `${date.getMonth() + 1}/${date.getDate()}`, count: dailyCounts.get(key) || 0 });
    }
    const topItems = [...mediaItems]
        .filter(item => Math.max(0, Number(item.playCount) || 0) > 0)
        .sort((a, b) => (Number(b.playCount) || 0) - (Number(a.playCount) || 0))
        .slice(0, 10);
    return {
        partialPlays,
        totalItems: mediaItems.length,
        totalPlays,
        playedItems,
        totalDuration,
        cumulativeSeconds,
        favorite: favorite && favorite.plays > 0 ? favorite : null,
        sites: sortGroups(sites),
        folders: sortGroups(folders),
        channels: sortGroups(channels),
        daily,
        recent,
        history,
        topItems,
        historyCount: history.length
    };
}

function formatStatsDuration(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0));
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}日 ${hours}時間`;
    if (hours > 0) return `${hours}時間 ${minutes}分`;
    return `${minutes}分`;
}

function renderStatsRankedList(targetId, groups, limitCount = 10) {
    const target = document.getElementById(targetId);
    if (!target) return;
    const rows = (groups || []).slice(0, limitCount);
    const maxPlays = Math.max(1, ...rows.map(row => row.plays));
    target.innerHTML = rows.length ? rows.map(row => `
        <div class="stats-ranked-row">
            <div class="stats-ranked-label"><span title="${escapeHTML(row.name)}">${escapeHTML(row.name)}</span><small>${row.count.toLocaleString()}件 / ${row.plays.toLocaleString()}回</small></div>
            <div class="stats-bar-track"><span style="width:${Math.max(3, row.plays / maxPlays * 100).toFixed(1)}%"></span></div>
        </div>`).join('') : '<p class="stats-empty">集計できるデータがありません</p>';
}

function renderStatsHeatmap(history) {
    const target = document.getElementById('stats-heatmap');
    if (!target) return;
    const cells = Array.from({ length: 7 }, () => Array(4).fill(0));
    (history || []).forEach(entry => {
        const date = new Date(entry.playedAt);
        if (!Number.isFinite(date.getTime())) return;
        cells[date.getDay()][Math.min(3, Math.floor(date.getHours() / 6))] += 1;
    });
    const max = Math.max(1, ...cells.flat());
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const periods = ['深夜', '朝', '昼', '夜'];
    target.innerHTML = `<span></span>${periods.map(label => `<span class="stats-heat-label">${label}</span>`).join('')}${cells.map((row, day) => `
        <span class="stats-heat-day">${weekdays[day]}</span>${row.map((count, period) => {
            const level = count ? Math.max(1, Math.ceil(count / max * 4)) : 0;
            return `<span class="stats-heat-cell" data-level="${level}" title="${weekdays[day]}曜 ${period * 6}～${period * 6 + 5}時: ${count}回"><b class="cms-ui-sr-only">${count}回</b></span>`;
        }).join('')}`).join('')}`;
}

function renderStatsTopList(items) {
    const target = document.getElementById('stats-top-list');
    if (!target) return;
    statsTopPlaylist = (items || []).filter(item=>item.url);
    target.innerHTML = statsTopPlaylist.length ? statsTopPlaylist.map((item, index) => `
        <button type="button" class="stats-top-row" data-top-play-index="${index}" aria-label="${escapeHTML(item.title || '無題')}をランキング順で再生">
            <span class="stats-top-rank">${index + 1}</span>
            <span class="stats-top-copy"><strong title="${escapeHTML(item.title || '無題')}">${escapeHTML(item.title || '無題')}</strong><small title="${escapeHTML(getStatsChannel(item))}">${escapeHTML(getStatsChannel(item))}</small></span>
            <em>${Math.max(0, Number(item.playCount) || 0).toLocaleString('ja-JP')}回</em>
        </button>`).join('') : '<p class="stats-empty">再生統計はまだありません</p>';
}

function renderStats(historyData = { events: [], source: 'library', days: 90 }) {
    latestStatsHistoryData = historyData;
    const model = buildStatsModel(allItems, historyData.events || []);
    const coverage = model.totalItems ? Math.round(model.playedItems / model.totalItems * 100) : 0;
    const now = Date.now();
    const todayStart = new Date(CmsListeningHistory.periodStart(1,now));
    const historyTime = entry => {
        const value = new Date(entry?.playedAt).getTime();
        return Number.isFinite(value) ? value : 0;
    };
    const todayPlays = model.history.filter(entry => historyTime(entry) >= todayStart.getTime()).length;
    const weekPlays = model.history.filter(entry => historyTime(entry) >= CmsListeningHistory.periodStart(7,now)).length;
    const monthPlays = model.history.filter(entry => historyTime(entry) >= CmsListeningHistory.periodStart(30,now)).length;
    const todaySeconds = model.history.reduce((sum, entry) => historyTime(entry) >= todayStart.getTime()
        ? sum + Math.max(0, Number(entry.item?.duration) || 0) : sum, 0);
    const sessionEntries = [...model.history].filter(entry => historyTime(entry) > 0).sort((a, b) => historyTime(a) - historyTime(b));
    let longestSessionSeconds = 0;
    let sessionStart = 0;
    let sessionEnd = 0;
    sessionEntries.forEach(entry => {
        const startedAt = historyTime(entry);
        const endedAt = startedAt + Math.max(1, Number(entry.item?.duration) || 0) * 1000;
        if (!sessionStart || startedAt - sessionEnd > 30 * 60 * 1000) {
            sessionStart = startedAt;
            sessionEnd = endedAt;
        } else {
            sessionEnd = Math.max(sessionEnd, endedAt);
        }
        longestSessionSeconds = Math.max(longestSessionSeconds, Math.round((sessionEnd - sessionStart) / 1000));
    });
    const summaries = [
        ['登録動画', `${model.totalItems.toLocaleString()}件`, '現在のライブラリ'],
        ['累計再生', `${model.totalPlays.toLocaleString()}回`, `${model.playedItems.toLocaleString()}動画を再生`],
        ['今日', `${todayPlays.toLocaleString()}回`, '再生履歴から集計'],
        ['直近7日', `${weekPlays.toLocaleString()}回`, '再生履歴から集計'],
        ['直近30日', `${monthPlays.toLocaleString()}回`, '再生履歴から集計'],
        ['再生済み', `${model.playedItems.toLocaleString()}件`, `${coverage}%を再生`],
        ['推定累計時間', formatStatsDuration(model.cumulativeSeconds), '動画時間 × 再生回数']
    ];
    document.getElementById('stats-summary-grid').innerHTML = summaries.map(([label, value, note]) => `
        <article class="stats-summary-card"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong><small title="${escapeHTML(note)}">${escapeHTML(note)}</small></article>`).join('');
    const highlights = [
        ['今日の視聴時間', formatStatsDuration(todaySeconds), model.history.length ? '履歴と動画時間から推定' : '履歴取得後に集計'],
        ['未再生動画', `${Math.max(0, model.totalItems - model.playedItems).toLocaleString()}件`, '再生回数0の登録動画'],
        ['推定最長セッション', formatStatsDuration(longestSessionSeconds), '30分以内の連続記録']
    ];
    document.getElementById('stats-highlight-grid').innerHTML = highlights.map(([label, value, note]) => `
        <article class="stats-highlight-card"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong><small title="${escapeHTML(note)}">${escapeHTML(note)}</small></article>`).join('');
    const maxDaily = Math.max(1, ...model.daily.map(day => day.count));
    document.getElementById('stats-daily-chart').innerHTML = model.daily.map(day => `
        <div class="stats-day" title="${day.label}: ${day.count}回"><span class="stats-day-value">${day.count}</span><span class="stats-day-bar" style="height:${Math.max(day.count ? 10 : 2, day.count / maxDaily * 100).toFixed(1)}%"></span><small>${day.label}</small></div>`).join('');
    renderStatsRankedList('stats-site-list', model.sites, 10);
    renderStatsRankedList('stats-folder-list', model.folders, 10);
    renderStatsRankedList('stats-channel-list', model.channels, 10);
    renderStatsHeatmap(model.history);
    renderStatsTopList(model.topItems);
    statsHistoryPlaylist = [];
    document.getElementById('stats-recent-list').innerHTML = model.recent.length ? model.recent.map(entry => {
        const playable = Boolean(entry.item?.url);
        const playIndex = playable ? statsHistoryPlaylist.push(entry.item) - 1 : -1;
        const playedAt = new Date(entry.playedAt);
        const playedAtText = Number.isFinite(playedAt.getTime())
            ? playedAt.toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '日時不明';
        const detail = [entry.site, entry.folder, entry.artist].filter(Boolean).join(' / ');
        return `<button type="button" class="stats-recent-row" data-history-play-index="${playIndex}" ${playable ? '' : 'disabled'} aria-label="${escapeHTML(entry.title)}を履歴順で再生" title="${playable ? 'この履歴から順番に再生' : 'ライブラリに動画がないため再生できません'}"><div><strong title="${escapeHTML(entry.title)}">${escapeHTML(entry.title)}</strong><small title="${escapeHTML(detail)}">${escapeHTML(detail)}</small></div><time datetime="${escapeHTML(entry.playedAt)}">${escapeHTML(playedAtText)}</time></button>`;
    }).join('') : '<p class="stats-empty">再生履歴はまだありません</p>';
    const status = document.getElementById('stats-source-status');
    if (historyData.source === 'firebase') status.textContent = `Firebaseの直近${historyData.days || 90}日・${model.historyCount.toLocaleString()}再生とライブラリを集計`;
    else if (historyData.source === 'local') status.textContent = model.historyCount ? `この端末の未送信履歴 ${model.historyCount.toLocaleString()}件とライブラリを集計` : 'ライブラリの再生回数・最終再生日から集計';
    else status.textContent = 'ライブラリの再生回数・最終再生日から集計';
}

async function refreshStatsHistory() {
    const button = document.getElementById('btn-refresh-stats');
    button.disabled = true;
    button.classList.add('is-loading');
    try {
        if (!window.CmsWebFirebase?.getPlaybackHistory) {
            renderStats({ events: [], source: 'library', days: 90 });
            return;
        }
        const history = await window.CmsWebFirebase.getPlaybackHistory({ days: 365, forceFlush: appSettings.useFirebase });
        renderStats(history);
        const historyStatus = document.getElementById('cloud-history-status-settings');
        if (historyStatus) {
            historyStatus.textContent = history.source === 'firebase'
                ? `再生履歴同期: 最新（${(history.events || []).length.toLocaleString()}件）`
                : `再生履歴同期: ローカル待機中（${(history.events || []).length.toLocaleString()}件）`;
            historyStatus.dataset.syncState = history.source === 'firebase' ? 'success' : 'warning';
        }
    } catch (error) {
        console.warn('[stats] history load failed', error);
        renderStats({ events: [], source: 'library', days: 90 });
        const friendly = window.CmsUI?.friendlyError(error, '再生履歴') || { message: '再生履歴を取得できないため、ライブラリのみ集計しています。', detail: error?.message || String(error) };
        document.getElementById('stats-source-status').textContent = friendly.message;
        const historyStatus = document.getElementById('cloud-history-status-settings');
        if (historyStatus) {
            historyStatus.textContent = '再生履歴同期: 取得失敗（ライブラリ統計を表示）';
            historyStatus.dataset.syncState = 'danger';
        }
        window.CmsUI?.notify(friendly.message, { type: 'warning', persistent: true, title: '履歴・統計', detail: friendly.detail });
    } finally {
        button.disabled = false;
        button.classList.remove('is-loading');
    }
}

function openAnalysisExportDatabase() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('このブラウザでは保存先を記憶できません。')); return; }
        const request = indexedDB.open(ANALYSIS_EXPORT_DB_NAME, 1);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(ANALYSIS_EXPORT_DB_STORE)) db.createObjectStore(ANALYSIS_EXPORT_DB_STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('保存先設定を開けません。'));
        request.onblocked = () => reject(new Error('保存先設定を更新できません。CMSを開いた他のタブを閉じてください。'));
    });
}

async function storeAnalysisExportDirectory(handle) {
    const db = await openAnalysisExportDatabase();
    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(ANALYSIS_EXPORT_DB_STORE, 'readwrite');
            transaction.objectStore(ANALYSIS_EXPORT_DB_STORE).put(handle, 'directory');
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error || new Error('保存先を記憶できません。'));
            transaction.onabort = () => reject(transaction.error || new Error('保存先の記憶が中断されました。'));
        });
    } finally { db.close(); }
}

async function restoreAnalysisExportDirectory() {
    try {
        const db = await openAnalysisExportDatabase();
        try {
            return await new Promise((resolve, reject) => {
                const request = db.transaction(ANALYSIS_EXPORT_DB_STORE, 'readonly').objectStore(ANALYSIS_EXPORT_DB_STORE).get('directory');
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error || new Error('保存先を読み込めません。'));
            });
        } finally { db.close(); }
    } catch (error) {
        console.warn('[analysis-export] destination restore failed', error);
        return null;
    }
}

function setAnalysisExportStatus(message, state = '') {
    for (const id of ['analysis-export-status', 'settings-analysis-export-status']) {
        const status = document.getElementById(id);
        if (!status) continue;
        status.textContent = message;
        if (state) status.dataset.state = state;
        else delete status.dataset.state;
    }
}

function getAnalysisExportTimeText(value = Date.now()) {
    return new Date(value).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
}

async function chooseAnalysisExportFolder() {
    if (!window.showDirectoryPicker) {
        setAnalysisExportStatus('このブラウザはフォルダへの直接保存に未対応です。更新時は通常のダウンロードとして保存します。', 'warning');
        window.CmsUI?.notify('直接保存に未対応のため、JSONはブラウザのダウンロード先へ保存します。', { type: 'warning', title: '分析用JSON' });
        return false;
    }
    try {
        const handle = await window.showDirectoryPicker({ id: 'cms-analysis-export', mode: 'readwrite', startIn: 'documents' });
        const permission = await handle.requestPermission({ mode: 'readwrite' });
        if (permission !== 'granted') throw new Error('フォルダへの書き込みが許可されませんでした。');
        await storeAnalysisExportDirectory(handle);
        analysisExportDirectoryHandle = handle;
        setAnalysisExportStatus(`保存先: ${handle.name} — 選択後、最初のJSONを保存しています。以降は1時間ごとに更新します。`);
        await saveAnalysisJSON({ automatic: false, notify: true });
        return true;
    } catch (error) {
        if (error?.name !== 'AbortError') {
            console.warn('[analysis-export] folder selection failed', error);
            setAnalysisExportStatus(error?.message || '保存先フォルダを選択できませんでした。', 'warning');
            window.CmsUI?.notify(error?.message || '保存先フォルダを選択できませんでした。', { type: 'warning', title: '分析用JSON' });
        }
        return false;
    }
}

async function buildLatestAnalysisPayload({ automatic = false } = {}) {
    const previousHistory = latestStatsHistoryData;
    let historyData = previousHistory;
    try {
        if (window.CmsWebFirebase?.getPlaybackHistory) {
            historyData = await window.CmsWebFirebase.getPlaybackHistory({ days: 365, forceFlush: appSettings.useFirebase });
            renderStats(historyData);
        }
    } catch (error) {
        console.warn('[analysis-export] history load failed', error);
        historyData = previousHistory;
        if (!automatic) window.CmsUI?.notify('履歴の最新取得に失敗したため、現在保持している履歴とライブラリからJSONを作成します。', {
            type: 'warning', title: '分析用JSON'
        });
    }
    return createAnalysisExportPayload(historyData);
}

async function saveAnalysisJSON({ automatic = false, notify = true } = {}) {
    if (analysisExportWriteInProgress) return false;
    const buttons = ['btn-export-analysis-json', 'btn-settings-export-analysis-json'].map(id => document.getElementById(id)).filter(Boolean);
    let handle = analysisExportDirectoryHandle;
    if (!handle && automatic) return false;
    // Public Web exports use the browser's normal download destination. A
    // directory grant from an older version must not make this button unusable.
    if (!automatic) handle = null;
    analysisExportWriteInProgress = true;
    buttons.forEach(button => { button.disabled = true; });
    setAnalysisExportStatus(automatic ? '分析用JSONを自動更新しています…' : '最新の履歴を取得して保存しています…');
    try {
        if (handle) {
            let permission = await handle.queryPermission({ mode: 'readwrite' });
            if (permission !== 'granted' && !automatic) permission = await handle.requestPermission({ mode: 'readwrite' });
            if (permission !== 'granted') {
                setAnalysisExportStatus('保存先の再許可が必要です。「更新して保存」を押して許可してください。', 'warning');
                analysisExportNextAttemptAt = Date.now() + 15 * 60 * 1000;
                return false;
            }
        }
        const payload = await buildLatestAnalysisPayload({ automatic });
        if (handle) {
            const file = await handle.getFileHandle(ANALYSIS_EXPORT_FILE_NAME, { create: true });
            const writable = await file.createWritable();
            await writable.write(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
            await writable.close();
        } else {
            const stamp = formatAnalysisDate(new Date()) || new Date().toISOString().slice(0, 10);
            downloadJSONFile(payload, `cms_analysis_export_${stamp}.json`);
        }
        const savedAt = Date.now();
        try { localStorage.setItem(ANALYSIS_EXPORT_LAST_SAVED_KEY, String(savedAt)); } catch (_) {}
        analysisExportNextAttemptAt = savedAt + ANALYSIS_EXPORT_INTERVAL_MS;
        setAnalysisExportStatus(`最終保存: ${getAnalysisExportTimeText(savedAt)} — 動画${payload.videos.length.toLocaleString()}件 / 履歴${payload.history.length.toLocaleString()}件${handle ? ` / ${handle.name}\\${ANALYSIS_EXPORT_FILE_NAME}` : ' / ダウンロード'}`,
            'success');
        if (notify) window.CmsUI?.notify(`分析用JSONを保存しました（動画${payload.videos.length.toLocaleString()}件 / 履歴${payload.history.length.toLocaleString()}件）。`, {
            type: 'success', title: '分析用JSON'
        });
        return true;
    } catch (error) {
        console.error('[analysis-export] save failed', error);
        setAnalysisExportStatus(`保存に失敗しました: ${error?.message || String(error)}`, 'warning');
        if (!automatic) window.CmsUI?.notify(`分析用JSONを保存できませんでした: ${error?.message || String(error)}`, { type: 'warning', title: '分析用JSON' });
        analysisExportNextAttemptAt = Date.now() + 15 * 60 * 1000;
        return false;
    } finally {
        analysisExportWriteInProgress = false;
        buttons.forEach(button => { button.disabled = false; });
    }
}

async function initializeAnalysisExport() {
    // Directory auto-export remains a separate PC/extension capability. Do not
    // prompt for a folder or run stale automatic writes in the public Web UI.
    analysisExportDirectoryHandle = null;
    if (analysisExportAutoTimer) { clearInterval(analysisExportAutoTimer); analysisExportAutoTimer = 0; }
    setAnalysisExportStatus('「分析用JSONを更新・保存」で、最新データをダウンロードします。');
}

async function downloadAnalysisJSON() {
    await saveAnalysisJSON({ automatic: false, notify: true });
}

function setupStatsModal() {
    const modal = document.getElementById('stats-modal');
    const open = () => {
        window.CmsUI?.openDialog(modal, { labelledBy: 'stats-title', initialFocus: document.getElementById('btn-refresh-stats'), onEscape: close });
        renderStats({ events: [], source: 'library', days: 90 });
        refreshStatsHistory();
    };
    function close() { window.CmsUI?.closeDialog(modal); }
    document.getElementById('btn-open-stats')?.addEventListener('click', open);
    document.getElementById('btn-close-stats')?.addEventListener('click', close);
    document.getElementById('btn-refresh-stats')?.addEventListener('click', refreshStatsHistory);
    document.getElementById('btn-export-analysis-json')?.addEventListener('click', downloadAnalysisJSON);
    document.getElementById('btn-settings-export-analysis-json')?.addEventListener('click', downloadAnalysisJSON);
    document.getElementById('btn-set-analysis-export-folder')?.addEventListener('click', chooseAnalysisExportFolder);
    initializeAnalysisExport();
    document.getElementById('stats-top-list')?.addEventListener('click',event=>{
        const row=event.target.closest('[data-top-play-index]');
        if(!row)return;
        const index=Number(row.dataset.topPlayIndex);
        if(!statsTopPlaylist[index])return;
        close();
        startPlaylist(statsTopPlaylist,index,{finite:true,source:'history'});
    });
    document.getElementById('stats-recent-list')?.addEventListener('click', event => {
        const row = event.target.closest('[data-history-play-index]');
        if (!row || row.disabled) return;
        const index = Number(row.dataset.historyPlayIndex);
        if (!Number.isInteger(index) || index < 0 || index >= statsHistoryPlaylist.length) return;
        close();
        startPlaylist(statsHistoryPlaylist, index, { finite:true, source: 'history' });
        window.CmsUI?.notify('再生履歴の並び順で再生を開始しました。', { type: 'success', title: '履歴から再生' });
    });
    modal?.addEventListener('click', event => { if (event.target === modal) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !modal.classList.contains('hidden')) close(); });
}

function renderTracks(songs, { preserveScroll = false } = {}) {
    const previousScroll = trackListEl.scrollTop;
    window.__cmsAutoTrackScrollUntil = Date.now() + 300;
    trackListEl.scrollTop = 0;
    currentRenderSongs = songs;
    currentRenderedCount = 0;
    trackVirtualStart = -1;
    trackVirtualEnd = -1;
    if (songs.length === 0) {
        trackListEl.replaceChildren();
        window.CmsUI?.renderEmptyState(trackListEl, {
            title: currentSearchQuery ? '検索結果がありません' : '動画がありません',
            description: currentSearchQuery ? '検索語を変更するか、検索条件を解除してください。' : 'このフォルダへ動画を追加できます。',
            actions: currentSearchQuery
                ? [{ label: '検索を解除', onClick: () => { const input = document.getElementById('widget-search-box'); input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); } }]
                : [{ label: 'URLから動画を追加', onClick: () => document.getElementById('btn-add-video-url')?.click() }]
        });
        return;
    }
    if (preserveScroll) trackListEl.scrollTop = previousScroll;
    renderTrackWindow({ force: true });
    if (preserveScroll) updateActiveTrackUI();
}

function loadMoreTracks() {
    renderTrackWindow({ force: true });
}

function renderTrackWindow({ force = false } = {}) {
    if (!currentRenderSongs.length) return;
    const virtual = currentRenderSongs.length > TRACK_VIRTUAL_THRESHOLD;
    const viewportRows = Math.max(RENDER_CHUNK_SIZE, Math.ceil((trackListEl.clientHeight || 600) / trackVirtualRowHeight));
    const start = virtual ? Math.max(0, Math.floor(trackListEl.scrollTop / trackVirtualRowHeight) - TRACK_VIRTUAL_OVERSCAN) : 0;
    const end = virtual
        ? Math.min(currentRenderSongs.length, start + viewportRows + TRACK_VIRTUAL_OVERSCAN * 2)
        : currentRenderSongs.length;
    if (!force && start === trackVirtualStart && end === trackVirtualEnd) return;
    trackVirtualStart = start;
    trackVirtualEnd = end;
    currentRenderedCount = end;
    const frag = document.createDocumentFragment();
    if (virtual && start > 0) {
        const topSpacer = document.createElement('div');
        topSpacer.className = 'cms-track-virtual-spacer';
        topSpacer.style.height = `${start * trackVirtualRowHeight}px`;
        frag.appendChild(topSpacer);
    }
    for (let i = start; i < end; i++) {
        const s = currentRenderSongs[i]; const div = document.createElement('div'); div.className = 'w-t-item'; div.title = s.title; div.dataset.index = i;
        div.dataset.siteLabel = s.site === 'niconico' ? 'ニコニコ' : s.site === 'youtube' ? 'YouTube' : (s.site || 'その他');
        div.dataset.kind = s.site === 'niconico' ? '埋め込み動画' : 'Web 動画';
        const isChecked = selectedItems.has(s.originalIndex);
        
        div.innerHTML = `
            <div class="w-t-checkbox" style="display: ${isEditMode ? 'flex' : 'none'}; align-items:center; padding-right:15px;">
                <input type="checkbox" class="edit-cb" data-original-idx="${s.originalIndex}" ${isChecked ? 'checked' : ''}>
            </div>
            <span class="w-t-idx" style="display: ${isEditMode ? 'none' : 'block'};">${i + 1}</span>
            <span class="w-t-playing-icon hidden"><i class="fa-solid fa-volume-high"></i></span>
            <img class="w-t-thumb" src="${s.thumbnail || "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>"}" loading="lazy">
            <div class="w-t-info overflow-hidden">
                <div class="marquee-wrapper"><span class="track-title-text marquee-content">${escapeHTML(s.title)}</span></div>
                <div class="marquee-wrapper"><span class="track-artist-text marquee-content">${escapeHTML(s.channelName || s.site)}</span></div>
            </div>
        `;
        div.onclick = (e) => { 
            if (isEditMode) {
                const cb = div.querySelector('.edit-cb');
                if (e.target !== cb) cb.checked = !cb.checked;
                if (cb.checked) selectedItems.add(s.originalIndex);
                else selectedItems.delete(s.originalIndex);
                updateEditBar();
            } else if (suppressNextTouchTrackClick) {
                suppressNextTouchTrackClick = false;
            } else if (e.sourceCapabilities?.firesTouchEvents || lastTrackPointerType === 'touch' || lastTrackPointerType === 'pen') {
                const queue = currentRenderSongs.slice(); const folderId = currentFolderId;
                clearTimeout(pendingTouchTrackTimer); pendingTouchTrackTimer = setTimeout(() => { pendingTouchTrackTimer = null; playTrackFromView(queue, i, folderId); }, 350);
            } else if (e.detail === 0) {
                playTrackFromView(currentRenderSongs, i);
            } else {
                const queue = currentRenderSongs.slice(); const folderId = currentFolderId;
                clearTimeout(pendingTouchTrackTimer);
                if (e.detail === 1) pendingTouchTrackTimer = setTimeout(() => { pendingTouchTrackTimer = null; playTrackFromView(queue, i, folderId); }, 350);
            }
        }; 
        window.CmsUI?.makeInteractive(div, {
            role: 'option',
            label: `${s.title}、${s.channelName || s.site || '投稿者不明'}`,
            current: currentPlaybackContext?.folderId === currentFolderId && isSameMediaItem(s, currentPlayingItem)
        });
        frag.appendChild(div);
    }
    if (virtual && end < currentRenderSongs.length) {
        const bottomSpacer = document.createElement('div');
        bottomSpacer.className = 'cms-track-virtual-spacer';
        bottomSpacer.style.height = `${(currentRenderSongs.length - end) * trackVirtualRowHeight}px`;
        frag.appendChild(bottomSpacer);
    }
    trackListEl.replaceChildren(frag);
    const measured = trackListEl.querySelector('.w-t-item')?.getBoundingClientRect().height;
    if (virtual && Number.isFinite(measured) && measured > 30) trackVirtualRowHeight = measured;
    updateActiveTrackUI({ ensureVisible: false });
    scheduleMarqueeUpdate();
}

function scrollTrackIndexIntoView(index, { force = false } = {}) {
    if (!Number.isFinite(index) || index < 0 || index >= currentRenderSongs.length) return;
    window.__cmsAutoTrackScrollUntil = Date.now() + 300;
    const targetTop = Math.max(0, index * trackVirtualRowHeight - Math.max(0, (trackListEl.clientHeight - trackVirtualRowHeight) / 2));
    trackListEl.scrollTop = targetTop;
    renderTrackWindow({ force: true });
    const activeEl = trackListEl.querySelector(`.w-t-item[data-index="${index}"]`);
    if (activeEl && force) scrollActiveTrackInList(activeEl, { force: true });
}

function updateActiveTrackUI({ ensureVisible = true } = {}) {
    if (!currentRenderSongs) return;
    const followsAll=false;
    const tIdx = CmsStatePolicy.activeIndex(currentRenderSongs, currentPlayingItem, currentPlaybackContext, currentFolderId);
    document.querySelectorAll('.w-t-item').forEach(el => {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
        el.querySelector('.w-t-idx')?.classList.remove('hidden');
        el.querySelector('.w-t-playing-icon')?.classList.add('hidden');
    });
    if (tIdx < 0) return;
    let activeEl = trackListEl.querySelector(`.w-t-item[data-index="${tIdx}"]`);
    if (!activeEl && ensureVisible && canAutoScrollActiveTrack()) {
        scrollTrackIndexIntoView(tIdx);
        activeEl = trackListEl.querySelector(`.w-t-item[data-index="${tIdx}"]`);
    }
    if (activeEl) {
        activeEl.classList.add('active'); activeEl.setAttribute('aria-current', 'true'); activeEl.querySelector('.w-t-idx').classList.add('hidden'); activeEl.querySelector('.w-t-playing-icon').classList.remove('hidden');
        
        if (ensureVisible && canAutoScrollActiveTrack()) setTimeout(() => {
            if (activeEl.isConnected && activeEl.classList.contains('active') && (currentPlaybackContext?.folderId === currentFolderId || followsAll) && canAutoScrollActiveTrack()) scrollActiveTrackInList(activeEl);
        }, 100);
    }
}

function scrollActiveTrackInList(activeEl, { force = false } = {}) {
    if (!activeEl || !trackListEl.clientHeight) return;
    if (!force && !canAutoScrollActiveTrack()) return;
    const listRect = trackListEl.getBoundingClientRect(); const itemRect = activeEl.getBoundingClientRect();
    const desired = trackListEl.scrollTop + (itemRect.top - listRect.top) - (trackListEl.clientHeight - itemRect.height) / 2;
    const max = Math.max(0, trackListEl.scrollHeight - trackListEl.clientHeight);
    window.__cmsAutoTrackScrollUntil = Date.now() + 900;
    trackListEl.scrollTo({ top: Math.min(max, Math.max(0, desired)), behavior: appSettings.performanceMode ? 'auto' : 'smooth' });
}

function identifySupportedVideoUrl(rawUrl) {
    let url;
    try { url = new URL(String(rawUrl || '').trim()); }
    catch (_) { throw new Error('正しい動画URLを入力してください。'); }
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
        const pathParts = url.pathname.split('/').filter(Boolean);
        const id = host === 'youtu.be'
            ? pathParts[0]
            : (url.searchParams.get('v') || (['shorts', 'live', 'embed'].includes(pathParts[0]) ? pathParts[1] : ''));
        if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) throw new Error('YouTube動画IDを確認できません。');
        return {
            site: 'youtube',
            id,
            canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            oEmbedUrl: `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`
        };
    }
    if (host.endsWith('nicovideo.jp') || host === 'nico.ms') {
        const match = `${url.pathname}${url.search}`.match(/(?:watch\/)?((?:sm|so|nm)\d+)/i);
        if (!match) throw new Error('ニコニコ動画IDを確認できません。');
        const id = match[1];
        const canonicalUrl = `https://www.nicovideo.jp/watch/${id}`;
        return {
            site: 'niconico',
            id,
            canonicalUrl,
            thumbnail: `https://tn.smilevideo.jp/smile?i=${id.replace(/\D/g, '')}`,
            oEmbedUrl: `https://embed.nicovideo.jp/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
        };
    }
    throw new Error('YouTubeまたはニコニコの動画URLを入力してください。');
}

async function fetchVideoUrlMetadata(info) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const response = await fetch(info.oEmbedUrl, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(`metadata HTTP ${response.status}`);
        const data = await response.json();
        return {
            title: String(data.title || '').trim(),
            channelName: String(data.author_name || '').trim(),
            thumbnail: String(data.thumbnail_url || info.thumbnail).trim()
        };
    } catch (error) {
        console.warn('[url-add] metadata fallback', error);
        return { title: `${info.site === 'youtube' ? 'YouTube' : 'ニコニコ'} ${info.id}`, channelName: '', thumbnail: info.thumbnail };
    } finally {
        clearTimeout(timeout);
    }
}

function populateUrlAddFolders() {
    const select = document.getElementById('add-video-folder-select');
    if (!select) return;
    const current = currentFolderId && !isVirtualLibraryFolderId(currentFolderId) ? currentFolderId : '';
    const names = musicLibrary.filter(folder => !isVirtualLibraryFolderId(folder.id)).map(folder => folder.id);
    select.innerHTML = '';
    [...new Set(names)].forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        select.appendChild(option);
    });
    const manual = document.createElement('option');
    manual.value = '__new__';
    manual.textContent = '＋ 新しいフォルダ...';
    select.appendChild(manual);
    if (current && names.includes(current)) select.value = current;
    else if (names.length) select.value = names[0];
}

function setupUrlAdd() {
    const modal = document.getElementById('add-video-modal');
    const openButton = document.getElementById('btn-add-video-url');
    const cancelButton = document.getElementById('btn-add-video-cancel');
    const submitButton = document.getElementById('btn-add-video-submit');
    const input = document.getElementById('add-video-url-input');
    const status = document.getElementById('add-video-status');
    if (!modal || !openButton || !submitButton || !input || !status) return;
    const setStatus = (message, type = '') => {
        status.textContent = message;
        status.classList.remove('error', 'success');
        if (type) status.classList.add(type);
    };
    const close = () => window.CmsUI?.closeDialog(modal);
    openButton.onclick = () => {
        populateUrlAddFolders();
        input.value = '';
        setStatus('');
        window.CmsUI?.openDialog(modal, { labelledBy: 'add-video-title', initialFocus: input, onEscape: close });
    };
    cancelButton.onclick = close;
    submitButton.onclick = async () => {
        let folder = document.getElementById('add-video-folder-select')?.value || 'Manual';
        if (folder === '__new__') {
            folder = prompt('新しいフォルダ名を入力してください。')?.trim();
            if (!folder) return;
        }
        submitButton.disabled = true;
        setStatus('動画情報を取得しています...');
        try {
            const info = identifySupportedVideoUrl(input.value);
            if (allItems.some(item => window.CMSRecommendationEngine.normalizeContentKey(item) === window.CMSRecommendationEngine.normalizeContentKey(info.canonicalUrl))) {
                throw new Error('この動画はすでにCMSへ登録されています。');
            }
            const metadata = await fetchVideoUrlMetadata(info);
            const now = new Date().toISOString();
            const item = {
                id: CmsStatePolicy.createIdentity('media'),
                url: info.canonicalUrl,
                title: metadata.title,
                thumbnail: metadata.thumbnail,
                channelName: metadata.channelName || 'Unknown',
                uploader: metadata.channelName || 'Unknown',
                site: info.site,
                folder,
                folders: [folder],
                savedAt: now,
                duration: 0,
                playCount: 0,
                originalIndex: allItems.reduce((max,r)=>Math.max(max,r.originalIndex),-1)+1,
                safeDate: Date.now(),
                safePlayCount: 0
            };
            // Journal first, before changing the live library. The ID is fixed
            // across retries; an unavailable cloud SDK must not lose this video.
            const policy = await import('./shared/library-sync-policy.mjs');
            policy.enqueueAdditions(localStorage, [item], [{ folderName: folder }]);
            allItems.push(item);
            if (!folderSettings.some(setting => setting.folderName === folder)) {
                folderSettings.push({ folderName: folder, order: folderSettings.length });
            }
            buildLibrary();
            renderFolders();
            selectFolder(folder);
            await saveEditedLibraryTargets({ cloud: false }).catch(error => console.warn('[url-add] cache deferred; durable addition retained', error));
            await window.CmsWebFirebase?.queueLibraryAdditions?.([item], folderSettings).catch(error => console.warn('[url-add] cloud deferred; durable addition retained', error));
            setStatus(`PCに追加しました：${item.title}。Firebaseは送信待ちです。`, 'success');
            window.CmsUI?.notify(`「${item.title}」をこのPCに保存しました。Firebaseへは接続後に自動送信します。`, { type: 'success', title: '動画追加' });
            setTimeout(close, 900);
        } catch (error) {
            const friendly = window.CmsUI?.friendlyError(error, '動画追加') || { message: error.message || String(error), detail: error?.stack || '' };
            const duplicate = /すでにCMSへ登録/.test(error?.message || '');
            setStatus(duplicate ? error.message : friendly.message, 'error');
            if (!duplicate) window.CmsUI?.notify(friendly.message, { type: 'danger', persistent: true, title: '動画を追加できませんでした', detail: friendly.detail });
        } finally {
            submitButton.disabled = false;
        }
    };
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); submitButton.click(); }
    });
}

    // 編集モードとダウンロード
function toggleEditMode() {
    isEditMode=!isEditMode;
    selectedItems.clear();
    document.body.classList.toggle('edit-mode',isEditMode);
    document.getElementById('edit-action-bar').classList.toggle('hidden',!isEditMode);
    const control=document.getElementById('btn-edit-mode');
    control.textContent=isEditMode?'整理を終了':'曲を整理';
    control.setAttribute('aria-pressed', String(isEditMode));
    updateEditBar();
    renderTracks(currentRenderSongs,{preserveScroll:true});
}
function downloadJSON() {
    const exportData = createLibraryExportPayload();
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "cms_playlist_edited.json");
    document.body.appendChild(dlAnchorElem);
    dlAnchorElem.click();
    document.body.removeChild(dlAnchorElem);
}

function downloadJSONFile(payload, filename) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
}

function formatAnalysisDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function normalizeAnalysisUrl(rawUrl, site = '') {
    try {
        const url = new URL(String(rawUrl || '').trim());
        const host = url.hostname.toLowerCase().replace(/^www\./, '');
        if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be' || site === 'youtube') {
            const parts = url.pathname.split('/').filter(Boolean);
            const id = host === 'youtu.be'
                ? parts[0]
                : (url.searchParams.get('v') || (['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : ''));
            return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : url.origin + url.pathname;
        }
        if (host.endsWith('nicovideo.jp') || host === 'nico.ms' || site === 'niconico') {
            const match = `${url.pathname}${url.search}`.match(/(?:watch\/)?((?:sm|so|nm)\d+)/i);
            return match ? `https://www.nicovideo.jp/watch/${match[1]}` : url.origin + url.pathname;
        }
        return url.origin + url.pathname;
    } catch (_) {
        return String(rawUrl || '').trim();
    }
}

function createAnalysisExportPayload(historyData = latestStatsHistoryData) {
    const mediaItems = (Array.isArray(allItems) ? allItems : []).filter(item => item?.site !== 'system');
    const videoRefsById = new Map();
    const videoRefsByUrl = new Map();
    const videos = mediaItems.map((item, index) => {
        const videoRef = `v${String(index + 1).padStart(4, '0')}`;
        const url = normalizeAnalysisUrl(item.url, item.site);
        if (item.id) videoRefsById.set(String(item.id), videoRef);
        if (url) videoRefsByUrl.set(url, videoRef);
        return {
            videoRef,
            site: String(item.site || 'other'),
            title: String(item.title || '無題'),
            url,
            playCount: Math.max(0, Math.floor(Number(item.playCount) || 0)),
            folders: [...new Set([...(Array.isArray(item.folders) ? item.folders : []), item.folder]
                .filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean))],
            lastPlayedDate: formatAnalysisDate(item.lastPlayedAt)
        };
    });

    const omitted = { unmatchedHistoryEvents: 0, invalidHistoryEvents: 0 };
    const history = (Array.isArray(historyData?.events) ? historyData.events : []).reduce((entries, event) => {
        const playedAt = new Date(event?.playedAt);
        if (!Number.isFinite(playedAt.getTime())) {
            omitted.invalidHistoryEvents += 1;
            return entries;
        }
        const normalizedUrl = normalizeAnalysisUrl(event?.url, event?.site);
        const videoRef = videoRefsById.get(String(event?.mediaId || '')) || videoRefsByUrl.get(normalizedUrl);
        if (!videoRef) {
            omitted.unmatchedHistoryEvents += 1;
            return entries;
        }
        entries.push({
            videoRef,
            playedDate: formatAnalysisDate(playedAt),
            hourBlock: String(playedAt.getHours()).padStart(2, '0'),
            weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][playedAt.getDay()]
        });
        return entries;
    }, []);

    return {
        schemaVersion: 1,
        kind: 'cms-analysis-export',
        privacyLevel: 'safe',
        exportedAt: new Date().toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local',
        source: {
            history: historyData?.source || 'library',
            historyDays: historyData?.days || 90
        },
        omittedFields: ['id', 'mediaId', 'eventId', 'uid', 'thumbnail', 'settings', 'webSettings'],
        videos,
        history,
        omitted
    };
}

function createLibraryExportPayload(records=allItems) {
    return {
        schemaVersion: 4,
        version: '4.0',
        exportedAt: new Date().toISOString(),
        mediaItems: records.map(item => {
            const { originalIndex, safeDate, safePlayCount, ...rest } = item;
            return rest;
        }),
        folderSettings: folderSettings,
        settings: {},
        webSettings: { ...appSettings }
    };
}

async function saveEditedLibraryTargets({ cloud = false } = {}) {
    const payload = createLibraryExportPayload();
    if (cloud && window.CmsWebFirebase?.saveLibrary) {
        await window.CmsWebFirebase.saveLibrary({ ...payload, deletedIds: [...pendingLibraryDeletedIds] });
        pendingLibraryDeletedIds.clear();
    } else {
        await window.CmsWebFirebase?.cacheImportedData(payload);
    }
    return payload;
}

function setupEditMode() {
    const button = id => document.getElementById(id);
    if (!button('btn-edit-mode')) return;
    button('library-add-url').onclick=()=>button('btn-add-video-url')?.click();
    button('btn-edit-mode').onclick=toggleEditMode;
    button('btn-edit-cancel').onclick=toggleEditMode;
    let busy = false;
    async function apply(operation) {
        if (!isEditMode || busy || !selectedItems.size) return;
        const source = currentFolderId, target=button('edit-folder-target').value;
        const remove=operation==='delete',move=operation==='move';
        const selected = allItems.filter(item=>selectedItems.has(item.originalIndex));
        if (!selected.length || selected.length!==selectedItems.size || source===PLAYBACK_QUEUE_FOLDER_ID)
            return alert('通常のライブラリで対象曲を選び直してください。');
        if (!remove && !target) return alert('整理先を選択してください。');
        if (move && (isVirtualLibraryFolderId(source) || source===target))
            return alert('移動元のフォルダを開いて別の整理先を指定してください。');
        const message=remove?'全フォルダから曲の登録を削除します。':move?'「'+source+'」から「'+target+'」に移動し、他の所属は残します。':'「'+target+'」にも追加します。';
        if(!confirm(selected.length+'件 · '+message+'\n'+selected.slice(0,4).map(item=>item.title).join('\n')+(selected.length>4?'\n…':'')))return;
        const cloud=appSettings.useFirebase && confirm('この編集をFirebaseにも反映しますか？ キャンセルで端末だけに保存します。');
        const previous=allItems;
        const edited=allItems.flatMap(item=>{
            if(!selectedItems.has(item.originalIndex))return [item];
            if(remove)return [];
            const names=item.folders?.length?item.folders:[item.folder||'Manual'];
            const folders=[...new Set([...names.filter(name=>!move||name!==source),target])];
            return [{...item, folders, folder:folders[0]}];
        });
        busy=true;
        try{
            const payload=createLibraryExportPayload(edited);
            if(cloud) {
                if(!window.CmsWebFirebase?.saveLibrary)throw Error('クラウド接続を確認してください。');
                await window.CmsWebFirebase.saveLibrary({...payload,deletedIds:remove?selected.map(r=>r.id):[]});
            }else{
                if(!window.CmsWebFirebase?.cacheImportedData)throw Error('端末の保存領域を確認してください。');
                await window.CmsWebFirebase.cacheImportedData(payload);
            }
            if(allItems!==previous)return alert('読み込み中にライブラリが変わりました。再読み込みして確認してください。');
            allItems=edited;
            selectedItems.clear();buildLibrary();renderFolders();
            selectFolder(musicLibrary.some(f=>f.id===source)?source:'__all',{preserveScroll:true});
            window.CmsUI?.notify?.(selected.length+'件を'+(cloud?'クラウド':'この端末')+'に保存しました。',{type:'success'});
        }catch(err){alert('編集を保存できませんでした。'+err.message)}
        finally{busy=false}
    }
    for(const action of ['move','copy','delete'])button('btn-edit-'+action).onclick=()=>apply(action);
}
function updateEditBar() {
    const editCount = document.getElementById('edit-count');
    if(isEditMode) {
        const ordinary = !isVirtualLibraryFolderId(currentFolderId);
        for(const action of ['copy','move','delete'])document.getElementById('btn-edit-'+action).disabled=
            !selectedItems.size || currentFolderId===PLAYBACK_QUEUE_FOLDER_ID || (action==='move'&&!ordinary);
    }
    if (editCount) editCount.textContent = `${selectedItems.size}件`;
}
function populateEditFolders() {
    const selEdit = document.getElementById('edit-folder-target'); 
    const selFilter = document.getElementById('widget-folder-select');
    if (!selEdit && !selFilter) return;

    if (selEdit) selEdit.innerHTML = '<option value="">移動先...</option>';
    if (selFilter) selFilter.innerHTML = '';

    musicLibrary.forEach(f => { 
        if(selEdit && !isVirtualLibraryFolderId(f.id)) {
            const opt1 = document.createElement('option'); opt1.value = f.id; opt1.textContent = f.name; selEdit.appendChild(opt1); 
        }
        if (selFilter) {
            const opt2 = document.createElement('option'); opt2.value = f.id; opt2.textContent = f.name; selFilter.appendChild(opt2);
        }
    });

    if(currentFolderId && selFilter) selFilter.value = currentFolderId;
}

function handleSearch(e) {
    currentSearchQuery = e.target.value;
    clearTimeout(searchRenderTimer);
    searchRenderTimer = setTimeout(() => {
        buildLibrary();
        renderFolders();
        selectFolder(currentFolderId || musicLibrary[0]?.id);
        saveCurrentSession({ force: true });
    }, 120);
}
function handleSortChange(e) { currentSortOrder = e.target.value; appSettings.defaultSortOrder = currentSortOrder; saveSettings(); buildLibrary(); selectFolder(currentFolderId || musicLibrary[0]?.id); saveCurrentSession({ force: true }); }
function handleNicoFilterChange(e) { excludeNico = e.target.checked; buildLibrary(); renderFolders(); selectFolder(currentFolderId || musicLibrary[0]?.id); saveCurrentSession({ force: true }); }

function setupPlayerControls() {
    document.getElementById('widget-btn-play').onclick = () => togglePlay();
    document.getElementById('widget-btn-next').onclick = playNextVideo;
    document.getElementById('widget-btn-prev').onclick = playPrevVideo;
    document.getElementById('pocket-btn-play').onclick = () => togglePlay();
    document.getElementById('pocket-btn-next').onclick = playNextVideo;
    document.getElementById('pocket-btn-prev').onclick = playPrevVideo;
}
function toggleFullscreen() { const pw = document.getElementById('widget-player'); if (!document.fullscreenElement && !document.webkitFullscreenElement) { if (pw.requestFullscreen) pw.requestFullscreen(); else if (pw.webkitRequestFullscreen) pw.webkitRequestFullscreen(); else document.body.classList.toggle('pseudo-fullscreen'); } else { if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen(); else document.body.classList.remove('pseudo-fullscreen'); } }

function applyVolume() {
    const requestedVolume = Math.max(0, Math.min(100, Number(appSettings.pocketVolume) || 0));
    let boost = parseFloat(appSettings.nicoBoost) || 1.0; let ytVol = Math.max(0, Math.min(100, Math.floor(requestedVolume / boost)));
    if (currentPlayingItem && currentPlayingItem.site === 'youtube' && ytPlayer && typeof ytPlayer.setVolume === 'function') ytPlayer.setVolume(ytVol);
    if (currentPlayingItem && currentPlayingItem.site === 'niconico') { const nIframe = document.getElementById('nico-player'); if (nIframe && nIframe.contentWindow) nIframe.contentWindow.postMessage({ sourceConnectorType: 1, playerId: "1", eventName: "volumeChange", data: { volume: requestedVolume / 100 } }, 'https://embed.nicovideo.jp'); }
}

function startProgressTimer() { clearInterval(progressInterval); progressInterval = setInterval(updateProgress, 1000); armPlaybackWatchdog(true); }
function stopProgressTimer() { clearInterval(progressInterval); }

function updateProgress() {
    sampleWebListening();
    if (!isPlaying) return; let cur = 0; let dur = 0;
    if (currentPlayingItem.site === 'youtube' && ytPlayer && typeof ytPlayer.getCurrentTime === 'function') { cur = ytPlayer.getCurrentTime(); dur = ytPlayer.getDuration(); } 
    else if (currentPlayingItem.site === 'niconico') {
        nicoCurrentTime += 1; cur = nicoCurrentTime;
        const savedDuration = Number(currentPlayingItem.duration) || 0;
        dur = savedDuration > 10 ? savedDuration : nicoDuration;
        if (dur > 0 && cur >= dur + 1.2 && !nicoEndedFlag) { void completeWebPlayback('nico-progress-ended'); return; }
    } else return;
    if (dur > 0) { const pct = (cur / dur) * 100; document.getElementById('progress-bar').style.width = `${pct}%`; document.getElementById('pocket-progress-bar').style.width = `${pct}%`; document.getElementById('time-current').textContent = formatTime(cur); document.getElementById('time-duration').textContent = formatTime(dur); document.getElementById('pocket-time-current').textContent = formatTime(cur); document.getElementById('pocket-time-duration').textContent = formatTime(dur); savePlaybackState({ currentTime: cur }); armPlaybackWatchdog(false); }
}
function formatTime(s) { if (!s || isNaN(s)) return "0:00"; const m = Math.floor(s / 60); const sc = Math.floor(s % 60); return `${m}:${sc.toString().padStart(2, '0')}`; }

function renderProgressPosition(currentTime, duration) {
    if (!(duration > 0)) return;
    const current = Math.min(Math.max(0, Number(currentTime) || 0), duration);
    const pct = Math.min(100, Math.max(0, current / duration * 100));
    document.getElementById('progress-bar').style.width = `${pct}%`;
    document.getElementById('pocket-progress-bar').style.width = `${pct}%`;
    document.getElementById('time-current').textContent = formatTime(current);
    document.getElementById('time-duration').textContent = formatTime(duration);
    document.getElementById('pocket-time-current').textContent = formatTime(current);
    document.getElementById('pocket-time-duration').textContent = formatTime(duration);
}

function postPendingNicoSeek() {
    if (!nicoPlayerReady || nicoPendingSeekSeconds === null || nicoSeekAttemptCount >= 4) return false;
    const iframe = document.getElementById('nico-player');
    if (!iframe?.contentWindow) return false;
    iframe.contentWindow.postMessage({
        sourceConnectorType: 1,
        playerId: "1",
        eventName: "seek",
        data: { time: Math.round(nicoPendingSeekSeconds * 1000) }
    }, 'https://embed.nicovideo.jp');
    nicoSeekAttemptCount += 1;
    nicoSeekLastSentAt = Date.now();
    return true;
}

function requestNicoSeek(seconds) {
    if (!currentPlayingItem || currentPlayingItem.site !== 'niconico') return false;
    const duration = nicoDuration > 0 ? nicoDuration : Number(currentPlayingItem.duration) || 0;
    if (!(duration > 0)) return false;
    const target = Math.min(Math.max(0, Number(seconds) || 0), Math.max(0, duration - 0.25));
    nicoCurrentTime = target;
    nicoEndedFlag = false;
    nicoPendingSeekSeconds = target;
    nicoSeekAttemptCount = 0;
    renderProgressPosition(target, duration);
    savePlaybackState({ force: true, currentTime: target });
    postPendingNicoSeek();
    armPlaybackWatchdog(true);
    return true;
}

function confirmOrRetryNicoSeek(actualSeconds) {
    if (nicoPendingSeekSeconds === null || !Number.isFinite(actualSeconds)) return;
    if (Math.abs(actualSeconds - nicoPendingSeekSeconds) <= 1.5) {
        nicoPendingSeekSeconds = null;
        nicoSeekAttemptCount = 0;
        return;
    }
    if (Date.now() - nicoSeekLastSentAt >= 300) postPendingNicoSeek();
}

function handleProgressClick(e) {
    if (!currentPlayingItem) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!(rect.width > 0)) return;
    const position = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    if (currentPlayingItem.site === 'youtube' && ytPlayer && typeof ytPlayer.getDuration === 'function') {
        const duration = Number(ytPlayer.getDuration()) || 0;
        if (duration > 0) {
            const target = duration * position;
            ytPlayer.seekTo(target, true);
            renderProgressPosition(target, duration);
            savePlaybackState({ force: true, currentTime: target });
            armPlaybackWatchdog(true);
        }
        return;
    }
    if (currentPlayingItem.site === 'niconico') {
        const duration = nicoDuration > 0 ? nicoDuration : Number(currentPlayingItem.duration) || 0;
        if (duration > 0) requestNicoSeek(duration * position);
    }
}

function startPlaylist(items, idx = 0, context = {}) {
    if (!items.length) return;
    const hadPlaybackQueue = Boolean(getPlaybackQueueFolder());
    if (!['smartRandom','uniformRandom','generatedFolder'].includes(context.source)) activeRecommendationQueue=null;
    // Playing the same saved selection again is a new playback instance. Keep
    // recommendation provenance separate so old remote commands cannot target it.
    const queueId = CmsStatePolicy.createIdentity('queue');
    currentPlaybackContext = { ...context, recommendationQueueId: context.recommendationQueueId || context.queueId || null,
        queueId, queueRevision: 1, folderId: context.finite ? PLAYBACK_QUEUE_FOLDER_ID : (context.folderId ?? currentFolderId ?? '__all'), source: context.finite ? context.source : (context.source === 'unknown' ? 'unknown' : 'manual') };
    playbackIntent = 'playing'; playbackMediaState = 'loading'; currentPlaylist = CmsStatePolicy.createQueueItems(items, queueId); currentIndex = idx;
    if (context.finite || hadPlaybackQueue) refreshPlaybackQueueFolder({ select: Boolean(context.finite) });
    return loadVideo(currentIndex);
}
function movePlaylist(offset) {
    if (!currentPlaylist.length || isTransitioning) return;
    const next = currentIndex + offset;
    if (currentPlaybackContext?.finite && next < 0) return;
    if (currentPlaybackContext?.finite && (next < 0 || next >= currentPlaylist.length)) {
        cancelPlaybackWatchdog(); playbackIntent = 'stopped'; playbackMediaState = 'idle'; isPlaying = false;
        try { ytPlayer?.pauseVideo?.(); } catch (_) {}
        const nico=document.getElementById('nico-player');
        nico?.contentWindow?.postMessage({sourceConnectorType:1,playerId:'1',eventName:'pause'},'https://embed.nicovideo.jp');
        stopProgressTimer(); stopSilentAudio(); updatePlayPauseIcon(); return;
    }
    if (!currentPlaybackContext?.finite) currentPlaybackContext = { ...currentPlaybackContext, source: 'sequential' };
    cancelPlaybackWatchdog(); playbackIntent = 'playing'; playbackMediaState = 'loading'; isTransitioning = true;
    return loadVideo((next + currentPlaylist.length) % currentPlaylist.length);
}
function playNextVideo() { return movePlaylist(1); }
function playPrevVideo() { return movePlaylist(-1); }

function getYouTubeId(url) { try { return new URL(url).searchParams.get('v') || url.split('/').pop(); } catch(e) { const m = url.match(/[?&]v=([^&]+)/); return m ? m[1] : url.split('/').pop(); } }
function getNicoId(url) { return window.CmsNicoPlayback.videoId(url); }
let nicoReadinessTimer = 0;
let nicoPlaybackNotice = '';
let nicoLastEvent = '';
let nicoLastError = null;
let nicoFrameLoaded = false;
function getNicoPlaybackDiagnostics() {
    const videoId = currentPlayingItem?.site === 'niconico' ? getNicoId(currentPlayingItem.url) : '';
    return {
        videoId, watchUrl: videoId ? `https://www.nicovideo.jp/watch/${videoId}` : '',
        pageOrigin: window.location?.origin || '', playerOrigin: 'https://embed.nicovideo.jp',
        frameLoaded: nicoFrameLoaded, apiReady: nicoPlayerReady, playbackStarted: nicoPlaybackStarted,
        intent: playbackIntent, mediaState: playbackMediaState, lastEvent: nicoLastEvent,
        error: nicoLastError ? { ...nicoLastError } : null,
        pageHasUserActivation: navigator.userActivation?.hasBeenActive ?? null
    };
}
function revealNicoPlayer() {
    appSettings.musicMode = false; saveSettings(); applyThemeSettings();
    document.getElementById('widget-player')?.classList.remove('window-minimized', 'window-closed');
    document.getElementById('widget-player')?.scrollIntoView({ block: 'nearest' });
    document.getElementById('nico-player')?.focus();
}
function showNicoPlaybackNotice(message) {
    nicoPlaybackNotice = message;
    let notice = document.getElementById('nico-playback-notice');
    if (!notice) {
        notice = document.createElement('div'); notice.id = 'nico-playback-notice'; notice.setAttribute('role', 'status');
        notice.style.cssText = 'padding:10px;background:#15232f;color:#fff;line-height:1.6;font-size:13px;flex:none;max-height:180px;overflow:auto;';
        // The player panel is clipped and is hidden entirely in music mode.
        document.getElementById('widget-controls').prepend(notice);
    }
    notice.hidden = !message; notice.replaceChildren();
    if (message) {
        const text = document.createElement('span'); text.textContent = message; notice.append(text);
        for (const [label, action] of [['再生を試す', () => togglePlay(true)], ['プレーヤーを表示', revealNicoPlayer], ['次の曲', playNextVideo]]) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
            button.style.cssText = 'margin:4px;padding:8px;'; button.onclick = action; notice.append(button);
        }
        const diagnostics = getNicoPlaybackDiagnostics();
        if (diagnostics.watchUrl) {
            const link = document.createElement('a'); link.textContent = '公式ページで確認';
            link.href = diagnostics.watchUrl; link.target = '_blank'; link.rel = 'noopener';
            link.style.cssText = 'color:inherit;margin:4px;display:inline-block;'; notice.append(link);
        }
        const details = document.createElement('details');
        const summary = document.createElement('summary'); summary.textContent = '診断情報（共有用）';
        const output = document.createElement('pre'); output.textContent = JSON.stringify(diagnostics, null, 2);
        output.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;';
        details.append(summary, output); notice.append(details);
    }
    window.dispatchEvent(new Event('cms-state-change'));
}
function waitForNicoPlayback(serial, message) {
    clearTimeout(nicoReadinessTimer);
    nicoReadinessTimer = setTimeout(() => {
        if (serial !== recommendationLoadSerial || currentPlayingItem?.site !== 'niconico' || playbackMediaState === 'playing' || playbackIntent !== 'playing') return;
        playbackMediaState = 'waiting'; isPlaying = false; stopProgressTimer(); cancelPlaybackWatchdog(); updatePlayPauseIcon();
        showNicoPlaybackNotice(message);
        schedulePlaybackErrorSkip(3000);
    }, 15000);
}

function createYouTubePlayer(vId, serial = recommendationLoadSerial) {
    if (serial !== recommendationLoadSerial) return;
    if (window.YT && window.YT.Player) {
        const active = callback => event => {
            if (serial === recommendationLoadSerial && (!event?.target || event.target===ytPlayer)) callback(event);
        };
        ytPlayer = new YT.Player('yt-player-mount', { height: '100%', width: '100%', videoId: vId, playerVars: { 'playsinline': 1, 'autoplay': 1, 'rel': 0 }, events: { 'onReady': active((e) => { if(appSettings.dataSaverMode && typeof e.target.setPlaybackQuality === 'function') e.target.setPlaybackQuality('tiny'); playbackIntent = 'playing'; playbackMediaState = 'loading'; isPlaying = true; try { e.target.playVideo(); } catch (_) {} updatePlayPauseIcon(); applyVolume(); startProgressTimer(); startSilentAudio(); schedulePlaybackRecovery(); armPlaybackWatchdog(true); }), 'onStateChange': active(onPlayerStateChange), 'onPlaybackRateChange': active(() => armPlaybackWatchdog(true)), 'onError': active(() => schedulePlaybackErrorSkip(5000)) } });
    } else setTimeout(() => createYouTubePlayer(vId, serial), 1000);
}
function onPlayerStateChange(e) {
    if (e.data === YT.PlayerState.PLAYING) {
        consecutivePlaybackFailures = 0; clearTimeout(playbackErrorSkipTimer);
        playbackIntent = 'playing';
        playbackMediaState = 'playing';
        isPlaying = true;
        updatePlayPauseIcon(); applyVolume(); startProgressTimer(); startSilentAudio(); armPlaybackWatchdog(true);
    } else if (e.data === YT.PlayerState.PAUSED) {
        const clock = getPlaybackClock();
        const nearEnd = clock.valid && clock.currentTime >= Math.max(0, clock.duration - 1.2);
        const hiddenDeadlineReached = document.visibilityState !== 'visible'
            && playbackDeadlineTrusted
            && playbackExpectedEndAt > 0
            && Date.now() >= playbackExpectedEndAt;
        if (nearEnd || hiddenDeadlineReached) {
            completeWebPlayback('youtube-paused-at-end');
            return;
        }
        if (document.visibilityState !== 'visible' && playbackIntent === 'playing') {
            playbackMediaState = 'suspended';
            isPlaying = true;
            updatePlayPauseIcon(); stopProgressTimer();
            savePlaybackState({ force: true, currentTime: clock.currentTime });
            return;
        }
        playbackIntent = 'paused'; playbackMediaState = 'paused'; isPlaying = false;
        updatePlayPauseIcon(); stopProgressTimer(); stopSilentAudio(); cancelPlaybackWatchdog();
    } else if (e.data === YT.PlayerState.ENDED) {
        completeWebPlayback('youtube-ended');
        document.getElementById('progress-bar').style.width = '0%';
    } else if (e.data === YT.PlayerState.BUFFERING || e.data === YT.PlayerState.CUED || e.data === YT.PlayerState.UNSTARTED) {
        playbackMediaState = e.data === YT.PlayerState.BUFFERING ? 'buffering' : 'loading';
        if (document.visibilityState === 'visible') playbackDeadlineTrusted = false;
    }
}

async function loadVideo(idx) {
    if (idx < 0 || idx >= currentPlaylist.length) return;
    const serial = ++recommendationLoadSerial;
    cancelPlaybackWatchdog();
    playbackWatchdogToken='';
    clearTimeout(playbackErrorSkipTimer);
    clearTimeout(nicoReadinessTimer);
    isTransitioning=true;
    sampleWebListening();
    try { await markPlaybackPartial(); } catch(error) { console.warn('[playback] partial history not saved',error); }
    if(serial !== recommendationLoadSerial)return;
    let selected = currentPlaylist[idx];
    const selectedContext = { ...(selected._cmsPlayContext || currentPlaybackContext || {source:'unknown'}) };
    delete selectedContext.restoredAttempt;
    const restoredAttempt = currentPlaybackContext?.restoredAttempt;
    if (currentPlaybackContext?.finite) {
        const key=window.CMSRecommendationEngine.normalizeContentKey(selected);
        const fresh=allItems.find(item=>!item.deleted && item.id===selected.id && window.CMSRecommendationEngine.normalizeContentKey(item)===key)
            || allItems.find(item=>!item.deleted && window.CMSRecommendationEngine.normalizeContentKey(item)===key);
        if (!fresh) {
            currentIndex=idx;
            if (idx+1<currentPlaylist.length) return loadVideo(idx+1);
            isTransitioning=false; movePlaylist(1); return;
        }
        selected={...fresh,_cmsPlayContext:selected._cmsPlayContext || null,_cmsQueueId:selected._cmsQueueId,_cmsQueueItemId:selected._cmsQueueItemId};
        currentPlaylist[idx]=selected;
    }
    try {
        await window.CmsRecommendationStore.ensure(allItems);
        if (serial !== recommendationLoadSerial) return;
        const attempt = await window.CmsRecommendationStore.beginAttempt(selected, selectedContext, restoredAttempt);
        if (serial !== recommendationLoadSerial) return;
        if (currentPlaybackContext) delete currentPlaybackContext.restoredAttempt;
        recommendationAttempt = attempt;
    } catch (error) {
        if (serial !== recommendationLoadSerial) return;
        // Playback remains available, but an unpersisted attempt must not be counted.
        recommendationAttempt = null; console.error('[recommendation] attempt unavailable', error);
    }
    cancelPlaybackWatchdog(); clearTimeout(nicoReadinessTimer); showNicoPlaybackNotice('');
    currentIndex = idx; isTransitioning = false; currentPlayingItem = currentPlaylist[idx]; playbackIntent = 'playing'; playbackMediaState = 'loading'; isPlaying = currentPlayingItem.site !== 'niconico'; nicoDuration = 0; nicoCurrentTime = 0; nicoEndedFlag = false; nicoPlayerReady = false; nicoPlaybackStarted = false; nicoPendingSeekSeconds = null; nicoSeekAttemptCount = 0; nicoSeekLastSentAt = 0;
    userTrackScrollHoldUntil = 0;
    nicoLastEvent = ''; nicoLastError = null; nicoFrameLoaded = false;
    playbackWatchdogToken = `${Date.now()}:${idx}:${currentPlayingItem.id || currentPlayingItem.url || currentPlayingItem.title || ''}`;
    savePlaybackState({ force: true, currentTime: 0 });
    updatePlayerUI(currentPlayingItem); updateActiveTrackUI();
    window.dispatchEvent(new Event('cms-state-change'));
    document.getElementById('progress-bar').style.width = '0%'; document.getElementById('pocket-progress-bar').style.width = '0%'; document.getElementById('time-current').textContent = '0:00'; document.getElementById('time-duration').textContent = '0:00'; stopProgressTimer();
    const c = document.getElementById('player-container');
    if (currentPlayingItem.site === 'youtube') {
        const vId = getYouTubeId(currentPlayingItem.url);
        if(ytPlayer){try{ytPlayer.destroy();}catch(_){} ytPlayer=null;}
        c.innerHTML = '<div id="yt-player-mount"></div>';
        createYouTubePlayer(vId,serial);
    } else {
        if (ytPlayer) { try { ytPlayer.destroy(); } catch(e){} ytPlayer = null; }
        c.innerHTML = ''; 
        if (currentPlayingItem.site === 'niconico') {
            const nId = getNicoId(currentPlayingItem.url);
            if (!nId) { playbackMediaState = 'error'; showNicoPlaybackNotice('ニコニコの動画URLを確認してください。'); schedulePlaybackErrorSkip(3000); return; }
            const i = document.createElement('iframe'); i.id = 'nico-player'; i.title = 'ニコニコ動画プレーヤー';
            i.src = `https://embed.nicovideo.jp/watch/${nId}?jsapi=1&playerId=1&loop=0`;
            i.setAttribute('allow', 'autoplay; fullscreen; encrypted-media'); i.referrerPolicy = 'strict-origin-when-cross-origin';
            i.addEventListener('load', () => { if (serial === recommendationLoadSerial && i === document.getElementById('nico-player')) nicoFrameLoaded = true; });
            i.style.cssText = 'width:100%;height:100%;border:none'; c.appendChild(i);
            waitForNicoPlayback(serial, 'ニコニコの準備を確認できません。PCの埋め込み画面とネット接続を確認してください。');
        }
        else { c.innerHTML = `<iframe src="${currentPlayingItem.url}" allowfullscreen allow="autoplay" style="width:100%; height:100%; border:none;"></iframe>`; }
    }
    schedulePlaybackRecovery();
    armPlaybackWatchdog(true);
    // Loading without any provider acknowledgement must not stall the queue forever.
    schedulePlaybackErrorSkip(45000);
}

function handleNicoMessage(e) {
    if(isTransitioning)return;
    if (currentPlayingItem?.site !== 'niconico' || !window.CmsNicoPlayback.messageMatches(e, document.getElementById('nico-player'))) return;
    const ev = e.data.eventName; const d = e.data.data;
    nicoLastEvent = ev.slice(0, 80);
    if (ev === 'loadComplete') {
        const i = document.getElementById('nico-player'); nicoPlayerReady = true;
        if (playbackIntent === 'playing') i.contentWindow.postMessage({ sourceConnectorType: 1, playerId: '1', eventName: 'play' }, 'https://embed.nicovideo.jp');
        postPendingNicoSeek(); applyVolume();
        waitForNicoPlayback(recommendationLoadSerial, '再生開始を確認できません。初回はPCのニコニコ画面内の再生ボタンを押してください。動画側の制限がある場合は公式ページでも確認してください。');
    }
    else if (ev === 'playerMetadataChange') {
        if (Number.isFinite(Number(d?.duration)) && Number(d.duration) > 0) nicoDuration = Number(d.duration) / 1000;
        if (d?.currentTime !== undefined && d?.currentTime !== null && Number.isFinite(Number(d.currentTime))) {
            nicoCurrentTime = Math.max(0, Number(d.currentTime) / 1000);
            confirmOrRetryNicoSeek(nicoCurrentTime);
        }
        armPlaybackWatchdog(true);
    } else if (ev === 'playerPlayTimeChange') {
        if (d?.playTime !== undefined && d?.playTime !== null && Number.isFinite(Number(d.playTime))) {
            nicoCurrentTime = Math.max(0, Number(d.playTime) / 1000);
            confirmOrRetryNicoSeek(nicoCurrentTime);
            armPlaybackWatchdog(false);
        }
    }
    else if (ev === 'playerStatusChange') {
        const status = Number(d?.playerStatus);
        if (status === 4 && !nicoEndedFlag) { completeWebPlayback('niconico-ended'); }
        else if (status === 2) {
            consecutivePlaybackFailures = 0; clearTimeout(playbackErrorSkipTimer);
            nicoPlaybackStarted = true;
            clearTimeout(nicoReadinessTimer); showNicoPlaybackNotice('');
            playbackIntent = 'playing'; playbackMediaState = 'playing'; isPlaying = true;
            updatePlayPauseIcon(); applyVolume(); startProgressTimer(); startSilentAudio(); armPlaybackWatchdog(true);
        } else if (status === 3) {
            if (!nicoPlaybackStarted && playbackIntent === 'playing') {
                // An initial paused player has not acknowledged the play request yet.
                // Keep that request for loadComplete/recovery, and keep its timeout active.
                isPlaying = false; updatePlayPauseIcon(); stopProgressTimer(); cancelPlaybackWatchdog();
            } else if (document.visibilityState !== 'visible' && playbackIntent === 'playing') {
                playbackMediaState = 'suspended'; isPlaying = true; stopProgressTimer();
                savePlaybackState({ force: true, currentTime: nicoCurrentTime });
            } else {
                playbackIntent = 'paused'; playbackMediaState = 'paused'; isPlaying = false;
                updatePlayPauseIcon(); stopProgressTimer(); stopSilentAudio(); cancelPlaybackWatchdog();
            }
        }
    }
    else if (ev === 'error') {
        const error = d ?? e.data;
        nicoLastError = window.CmsNicoPlayback.errorDetails(error);
        clearTimeout(nicoReadinessTimer); playbackMediaState = 'error'; isPlaying = false;
        stopProgressTimer(); stopSilentAudio(); cancelPlaybackWatchdog(); updatePlayPauseIcon();
        showNicoPlaybackNotice('ニコニコを再生できません：' + window.CmsNicoPlayback.errorText(error));
        schedulePlaybackErrorSkip(3000);
    }
}

function togglePlay(fPlay) {
    if (!currentPlayingItem) return;
    isPlaying = typeof fPlay === 'boolean' ? fPlay : playbackIntent !== 'playing';
    playbackIntent = isPlaying ? 'playing' : 'paused';
    playbackMediaState = isPlaying ? 'loading' : 'paused';
    updatePlayPauseIcon();
    if (isPlaying) { startProgressTimer(); startSilentAudio(); applyVolume(); armPlaybackWatchdog(true); } else { stopProgressTimer(); stopSilentAudio(); cancelPlaybackWatchdog(); }
    savePlaybackState({ force: true, currentTime: getPlaybackClock().currentTime });
    if (currentPlayingItem.site === 'youtube' && ytPlayer && typeof ytPlayer.playVideo === 'function') { if (isPlaying) ytPlayer.playVideo(); else ytPlayer.pauseVideo(); } 
    else if (currentPlayingItem.site === 'niconico') { const requested = isPlaying; const i = document.getElementById('nico-player'); if (i && i.contentWindow) i.contentWindow.postMessage({ sourceConnectorType: 1, playerId: "1", eventName: requested ? "play" : "pause" }, 'https://embed.nicovideo.jp'); if (requested) { isPlaying = false; stopProgressTimer(); updatePlayPauseIcon(); waitForNicoPlayback(recommendationLoadSerial, 'PCのニコニコ画面内の再生ボタンで、再生を許可してください。'); } }
}

function updatePlayerUI(i) {
    document.getElementById('widget-title').textContent = i.title; document.getElementById('widget-artist').textContent = i.channelName || i.site; document.getElementById('pocket-title').textContent = i.title;
    const pocketArtist = document.getElementById('pocket-artist'); if (pocketArtist) pocketArtist.textContent = i.channelName || i.uploader || i.site || '---';
    const t = i.thumbnail || "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/>"; document.getElementById('widget-art').src = t; document.getElementById('pocket-art').src = t;
    updatePlayPauseIcon(); scheduleMarqueeUpdate(); window.CmsDesktopLargeUI?.updatePocketQueue?.();
    if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: i.title, artist: i.channelName || i.site, artwork:[{ src: t, sizes: '512x512', type: 'image/jpeg' }] }); navigator.mediaSession.setActionHandler('play', () => togglePlay(true)); navigator.mediaSession.setActionHandler('pause', () => togglePlay(false)); navigator.mediaSession.setActionHandler('previoustrack', playPrevVideo); navigator.mediaSession.setActionHandler('nexttrack', playNextVideo); }
}

function updatePlayPauseIcon() {
    document.getElementById('widget-play-icon').className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
    const mIcon = document.getElementById('m-header-play-icon'); if (mIcon) mIcon.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
    const pocketIcon = document.getElementById('pocket-play-icon'); if (pocketIcon) pocketIcon.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
    const actionLabel = isPlaying ? '一時停止' : '再生';
    window.CmsUI?.setButtonLabel(document.getElementById('widget-btn-play'), actionLabel, { pressed: isPlaying });
    window.CmsUI?.setButtonLabel(document.getElementById('pocket-btn-play'), actionLabel, { pressed: isPlaying });
    const mobilePlay = document.querySelector('.m-play-btn-circle');
    if (mobilePlay) {
        mobilePlay.setAttribute('aria-label', actionLabel);
        mobilePlay.setAttribute('aria-pressed', String(isPlaying));
        mobilePlay.title = actionLabel;
    }
    try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused"; } catch (_) {}
}

function setupClockUI() {
    const setHands = (clock, now) => {
        if (!clock) return;
        const seconds = now.getSeconds(); const minutes = now.getMinutes() + seconds / 60; const hours = (now.getHours() % 12) + minutes / 60;
        const hour = clock.querySelector('.hour-hand'); const minute = clock.querySelector('.minute-hand'); const second = clock.querySelector('.second-hand');
        if (hour) hour.style.transform = `translateX(-50%) rotate(${hours * 30}deg)`;
        if (minute) minute.style.transform = `translateX(-50%) rotate(${minutes * 6}deg)`;
        if (second) second.style.transform = `translateX(-50%) rotate(${seconds * 6}deg)`;
    };
    const update = () => {
        const now = new Date();
        const time = now.toLocaleTimeString('ja-JP', { hour12: false });
        const shortTime = time.slice(0, 5);
        const date = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
        const clockTime = document.getElementById('clock-time'); const analogClock = document.getElementById('analog-clock');
        const clockType = appSettings.clockType || 'digital1';
        if (clockTime) { clockTime.textContent = time; clockTime.className = `theme-text ${clockType}`; clockTime.classList.toggle('hidden', clockType === 'analog'); }
        if (analogClock) analogClock.classList.toggle('hidden', clockType !== 'analog');
        const clockDate = document.getElementById('clock-date'); if (clockDate) clockDate.textContent = date;
        const pocketClock = document.getElementById('pocket-clock-text'); const pocketAnalog = document.getElementById('pocket-analog-clock'); const pocketContainer = document.getElementById('pocket-clock-container');
        const pocketType = appSettings.pocketClockType || 'digital1';
        if (pocketContainer) pocketContainer.classList.toggle('hidden', pocketType === 'none');
        if (pocketClock) { pocketClock.textContent = shortTime; pocketClock.className = `theme-text ${pocketType}`; pocketClock.classList.toggle('hidden', pocketType === 'analog' || pocketType === 'none'); }
        const pocketDate = document.getElementById('pocket-date-text'); if (pocketDate) pocketDate.textContent = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' }).format(now);
        if (pocketAnalog) pocketAnalog.classList.toggle('hidden', pocketType !== 'analog');
        setHands(analogClock, now); setHands(pocketAnalog, now);
    };
    update(); setInterval(update, 1000);
}

function setupPocketMode() {
    const pOverlay = document.getElementById('pocket-overlay');
    const holdStatus = document.getElementById('pocket-hold-status');
    let holdTimer = null; let startY = null; let activePointer = null;
    const open = () => {
        applyPocketAppearance(); pOverlay.classList.remove('hidden'); document.body.classList.add('pocket-active');
        if ((appSettings.pocketFullscreenMode || 'browser') === 'browser') {
            const request = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
            if (request) { try { const result = request.call(document.documentElement); if (result?.catch) result.catch(() => {}); } catch (_) {} }
        }
    };
    const cancelHold = () => {
        const wasHolding = pOverlay.classList.contains('touch-holding');
        pOverlay.classList.remove('touch-holding'); clearTimeout(holdTimer); holdTimer = null; activePointer = null; startY = null;
        if (wasHolding && holdStatus) holdStatus.innerHTML = '<i class="fas fa-lock"></i> 2秒長押し または 上スワイプで解除';
    };
    const unlock = () => {
        cancelHold(); activePointer = null; startY = null;
        pOverlay.classList.add('hidden'); document.body.classList.remove('pocket-active');
        try {
            const exit = document.exitFullscreen || document.webkitExitFullscreen;
            if (exit && (document.fullscreenElement || document.webkitFullscreenElement)) { const result = exit.call(document); if (result?.catch) result.catch(() => {}); }
        } catch (_) {}
    };
    document.getElementById('btn-pocket-mode').addEventListener('click', open);
    document.getElementById('pocket-unlock-btn').addEventListener('click', (e) => { e.stopPropagation(); if (!pOverlay.classList.contains('layout-editing')) unlock(); });
    pOverlay.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button,input,select,textarea,label,a,[data-no-unlock]')) return;
        activePointer = e.pointerId; startY = e.clientY; pOverlay.classList.add('touch-holding');
        if (holdStatus) holdStatus.innerHTML = '<i class="fas fa-unlock"></i> 長押し中…指を離さずお待ちください';
        window.CmsUI?.announce('ロック解除の長押しを開始しました');
        clearTimeout(holdTimer); holdTimer = setTimeout(unlock, 2000);
    });
    pOverlay.addEventListener('pointermove', (e) => {
        if (activePointer !== e.pointerId || startY === null) return;
        if (appSettings.pocketSwipeUnlock && (e.pointerType === 'touch' || e.pointerType === 'pen') && startY - e.clientY > 80) unlock();
    });
    pOverlay.addEventListener('pointerup', cancelHold);
    pOverlay.addEventListener('pointercancel', cancelHold);
    pOverlay.addEventListener('contextmenu', e => e.preventDefault());
}
