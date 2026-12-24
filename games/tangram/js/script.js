// import { startTimer, seconds, minutes, hours, timerInterval, elapsedTime  } from './timer.js';
// import { launchFireworks, showWinText } from './fireworks.js';
import { playSound } from './sound.js';
import { shareScore } from './share.js';
import { lcrenderLeaderboard, lcsaveToLeaderboard } from '../../../leaderboard/lcleaderboard.js';
// to add firebase leaderboard
import { db } from "../../../leaderboard/firebase-config.js";
import { addDoc, collection, serverTimestamp } from
    "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const modeEl = document.getElementById('mode');
export const difficultyEl = document.getElementById('difficulty');
export let timer = false;
export let winnerName;
export let gameName = 'tangram';
export let score = 0;
// --- Web Audio API Sound Effects Engine (Zero External Files Needed) ---
const SoundFX = (() => {
    let ctx = null;
    let muted = localStorage.getItem("tangram_muted") === "true";

    function getContext() {
        if (!ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) ctx = new AudioCtx();
        }
        if (ctx && ctx.state === "suspended") {
            ctx.resume();
        }
        return ctx;
    }

    function playTone({ freq = 440, endFreq = null, duration = 0.08, type = "sine", volume = 0.15, delay = 0 }) {
        if (muted) return;
        const audio = getContext();
        if (!audio) return;

        const now = audio.currentTime + delay;
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 20), now + duration);
        }

        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(audio.destination);

        osc.start(now);
        osc.stop(now + duration);
    }

    return {
        isMuted: () => muted,
        toggleMute() {
            muted = !muted;
            localStorage.setItem("tangram_muted", muted);
            if (!muted) this.buttonClick();
            return muted;
        },
        // 1. General UI Button Click
        buttonClick() {
            playTone({ freq: 520, endFreq: 380, duration: 0.055, type: "triangle", volume: 0.14 });
        },
        // 2. Dropdown Open Click
        dropdownClick() {
            playTone({ freq: 420, endFreq: 480, duration: 0.05, type: "sine", volume: 0.12 });
        },
        // 3. Dropdown Item Select
        dropdownSelect() {
            playTone({ freq: 480, endFreq: 660, duration: 0.08, type: "triangle", volume: 0.15 });
        },
        // 4. Piece Pick Up
        piecePickup() {
            playTone({ freq: 300, endFreq: 420, duration: 0.05, type: "sine", volume: 0.1 });
        },
        // 5. Piece Snap to Corner/Edge
        pieceSnap() {
            playTone({ freq: 680, endFreq: 920, duration: 0.07, type: "sine", volume: 0.18 });
        },
        // 6. Piece Rotate (-45 / +45)
        pieceRotate() {
            playTone({ freq: 360, endFreq: 540, duration: 0.07, type: "triangle", volume: 0.14 });
        },
        // 7. Piece Flip
        pieceFlip() {
            playTone({ freq: 580, endFreq: 310, duration: 0.09, type: "sine", volume: 0.15 });
        },
        // 8. Level Win Fanfare
        levelWin() {
            const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
            notes.forEach((n, idx) => {
                playTone({
                    freq: n,
                    duration: idx === notes.length - 1 ? 0.35 : 0.14,
                    type: "triangle",
                    volume: 0.18,
                    delay: idx * 0.09
                });
            });
        }
    };
})();

// --- System-Clock Timer & Pause Controller ---
const timerDisplay = document.getElementById("timerDisplay");
const pauseModal = document.getElementById("pauseModal");
const pausedElapsedText = document.getElementById("pausedElapsedText");

let timerInterval = null;
let timerStartTimestamp = 0;
let accumulatedElapsedMs = 0;
let isGamePaused = false;
let isLevelFinished = false;
let lastEarnedScore = 0;

function formatElapsedTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${hrs}:${mins}:${secs}`;
}

function getCurrentElapsedMs() {
    if (isGamePaused || isLevelFinished) {
        return accumulatedElapsedMs;
    }
    return accumulatedElapsedMs + (Date.now() - timerStartTimestamp);
}

function updateTimerUI() {
    timerDisplay.textContent = `⏱ ${formatElapsedTime(getCurrentElapsedMs())}`;
}

function resetAndStartTimer() {
    clearInterval(timerInterval);
    playSound('loose');
    accumulatedElapsedMs = 0;
    isGamePaused = false;
    isLevelFinished = false;
    timerStartTimestamp = Date.now();
    updateTimerUI();
    timerInterval = setInterval(updateTimerUI, 250);
}

function pauseGame() {
    if (isGamePaused || isLevelFinished) return;
    SoundFX.buttonClick();
    playSound('click');
    accumulatedElapsedMs += Date.now() - timerStartTimestamp;
    isGamePaused = true;
    clearInterval(timerInterval);
    draggingPiece = null;

    const formatted = formatElapsedTime(accumulatedElapsedMs);
    timerDisplay.textContent = `⏱ ${formatted}`;
    pausedElapsedText.textContent = formatted;
    pauseModal.classList.remove("hidden");
}

function resumeGame() {
    if (!isGamePaused) return;
    SoundFX.buttonClick();
    playSound('click');
    isGamePaused = false;
    timerStartTimestamp = Date.now();
    pauseModal.classList.add("hidden");
    updateTimerUI();
    resetAndStartTimer()
    timerInterval = setInterval(updateTimerUI, 250);
}

function stopTimerOnWin() {
    if (isLevelFinished) return;
    accumulatedElapsedMs += Date.now() - timerStartTimestamp;
    isLevelFinished = true;
    clearInterval(timerInterval);
    updateTimerUI();
}

// Pause & Resume Button Listeners
document.getElementById("pauseBtn").addEventListener("click", pauseGame);
document.getElementById("resumeBtn").addEventListener("click", resumeGame);

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const difficultySelect = document.getElementById("difficultySelect");
const currentLevelBadge = document.getElementById("currentLevelBadge");
const winBanner = document.getElementById("winBanner");
const levelModal = document.getElementById("levelModal");
const modalTitle = document.getElementById("modalTitle");
const levelGrid = document.getElementById("levelGrid");
// document.getElementById("levelPopup").style.display = "none";

const UNIT = 42;
const SNAP_THRESHOLD = 28;
const STORAGE_KEY = "tangram_progress_v1";

const PIECE_DEFS = {
    large_tri_1: { color: "#ef4444", pts: [[0, 0], [4, 0], [2, 2]] },
    large_tri_2: { color: "#3b82f6", pts: [[0, 0], [4, 0], [2, 2]] },
    medium_tri: { color: "#10b981", pts: [[0, 0], [2, 0], [2, 2]] },
    small_tri_1: { color: "#f59e0b", pts: [[0, 0], [2, 0], [1, 1]] },
    small_tri_2: { color: "#8b5cf6", pts: [[0, 0], [2, 0], [1, 1]] },
    square: { color: "#ec4899", pts: [[0, 0], [1, 1], [0, 2], [-1, 1]] },
    parallelogram: { color: "#06b6d4", pts: [[0, 0], [2, 0], [3, 1], [1, 1]] }
};

// Progress structure saved in localStorage per difficulty
let progress = loadProgress();

function loadProgress() {
    const defaultData = {
        easy: { passed: [], solvedWithHelp: [], bestTimes: {}, bestScores: {}, unlockedIndex: 0 },
        medium: { passed: [], solvedWithHelp: [], bestTimes: {}, bestScores: {}, unlockedIndex: 0 },
        hard: { passed: [], solvedWithHelp: [], bestTimes: {}, bestScores: {}, unlockedIndex: 0 },
        expert: { passed: [], solvedWithHelp: [], bestTimes: {}, bestScores: {}, unlockedIndex: 0 }
    };
    // const defaultData = {
    //     easy: { passed: [], solvedWithHelp: [], unlockedIndex: 0 },
    //     medium: { passed: [], solvedWithHelp: [], unlockedIndex: 0 },
    //     hard: { passed: [], solvedWithHelp: [], unlockedIndex: 0 },
    //     expert: { passed: [], solvedWithHelp: [], unlockedIndex: 0 }
    // };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaultData;
        const parsed = JSON.parse(raw);
        return { ...defaultData, ...parsed };
    } catch {
        return defaultData;
    }
}

function saveProgress() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

let allLevels = [];
let filteredLevels = [];
let currentDifficulty = "easy";
let currentLevelIndex = 0;
let currentLevel = null;

let targetScreenPoly = [];
let targetOrigin = { x: 0, y: 0 };

let pieces = [];
let selectedPiece = null;
let draggingPiece = null;
let dragOffset = { x: 0, y: 0 };
let showHint = false;
let showSolveGuide = false;
const solveUsedBadge = document.getElementById("solveUsedBadge");
let usedSolveInCurrentAttempt = false;
let usedHintInCurrentAttempt = false;

function calculateLevelScore(difficulty, elapsedMs, usedHint, usedSolve) {
    const baseByDiff = {
        easy: 500,
        medium: 800,
        hard: 1200,
        expert: 1600
    };

    const base = baseByDiff[difficulty] || 500;
    const elapsedSec = Math.floor(elapsedMs / 1000);
    // 180 seconds (3 min) ke andar complete karne par har bache second ke +3 points
    const timeBonus = Math.max(0, 180 - elapsedSec) * 3;
    const hintPenalty = usedHint ? 100 : 0;
    const solvePenalty = usedSolve ? 250 : 0;

    return Math.max(100, base + timeBonus - hintPenalty - solvePenalty);
}
// async function initGame() {
//     try {
//         const res = await fetch("tangram_levels.json");
//         const data = await res.json();
//         allLevels = data.levels || [];
//         selectDifficulty("easy");
//     } catch (err) {
//         console.error("JSON load error:", err);
//         alert("tangram_levels.json load nahi ho paayi. Local server par run karein.");
//     }
// }

async function initGame() {
    try {
        const res = await fetch("tangram_levels.json", { cache: "no-store" });
        const data = await res.json();
        allLevels = data.levels || [];
        selectDifficulty("easy");
    } catch (err) {
        console.error("JSON load error:", err);
    }
}

function selectDifficulty(diff) {
    currentDifficulty = diff;
    difficultySelect.value = diff;
    filteredLevels = allLevels.filter(l => l.difficulty === diff);

    if (filteredLevels.length === 0) return;

    // Automatically open the latest unlocked level for this difficulty
    const diffProg = progress[diff];
    const startIdx = Math.min(diffProg.unlockedIndex, filteredLevels.length - 1);
    loadLevel(startIdx);
}

function loadLevel(index) {
    ConfettiFX.stop();
    currentLevelIndex = index;
    currentLevel = filteredLevels[index];
    winBanner.classList.add("hidden");
    levelModal.classList.add("hidden");
    lastEarnedScore = 0
    showHint = false;
    showSolveGuide = false;
    usedSolveInCurrentAttempt = false;
    usedHintInCurrentAttempt = false;
    const diffProg = progress[currentDifficulty];
    if (!diffProg.solvedWithHelp) diffProg.solvedWithHelp = [];
    const wasSolvedWithHelp = diffProg.solvedWithHelp.includes(currentLevel.id);
    solveUsedBadge.classList.toggle("hidden", !wasSolvedWithHelp);

    resetAndStartTimer();

    const isPassed = progress[currentDifficulty].passed.includes(currentLevel.id);
    const labelDiff = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
    currentLevelBadge.textContent = `${labelDiff} • Level ${index + 1}${isPassed ? " ✓" : ""}`;

    const rawPoly = currentLevel.target_polygon;
    const maxX = Math.max(...rawPoly.map(p => p[0]));
    const maxY = Math.max(...rawPoly.map(p => p[1]));

    targetOrigin = {
        x: Math.round((canvas.width - maxX * UNIT) / 2),
        y: Math.round((360 - maxY * UNIT) / 2) + 20
    };

    targetScreenPoly = rawPoly.map(([ux, uy]) => [
        targetOrigin.x + ux * UNIT,
        targetOrigin.y + uy * UNIT
    ]);

    const keys = Object.keys(PIECE_DEFS);
    pieces = keys.map((key, i) => ({
        name: key,
        color: PIECE_DEFS[key].color,
        basePts: PIECE_DEFS[key].pts,
        x: 90 + i * 100,
        y: 490,
        angle: 0,
        flip: false
    }));

    // Custom non-overlapping X, Y positions inside the 800px wide bottom tray
    const TRAY_SPAWN = {
        large_tri_1: { x: 25, y: 435 }, // Width: 168px (25 to 193)
        large_tri_2: { x: 205, y: 435 }, // Width: 168px (205 to 373)
        medium_tri: { x: 385, y: 435 }, // Width: 84px  (385 to 469)
        small_tri_1: { x: 485, y: 445 }, // Width: 84px  (485 to 569)
        small_tri_2: { x: 580, y: 445 }, // Width: 84px  (580 to 664)
        square: { x: 720, y: 435 }, // Width: 84px  (678 to 762, centered at 720)
        parallelogram: { x: 335, y: 540 }  // Second row center (Width: 126px)
    };

    // const keys = Object.keys(PIECE_DEFS);
    pieces = keys.map(key => ({
        name: key,
        color: PIECE_DEFS[key].color,
        basePts: PIECE_DEFS[key].pts,
        x: TRAY_SPAWN[key].x,
        y: TRAY_SPAWN[key].y,
        angle: 0,
        flip: false
    }));

    selectedPiece = pieces[0];
    draw();
}

function renderLevelGrid() {
    const labelDiff = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
    const diffProg = progress[currentDifficulty];
    modalTitle.textContent = `Levels (${diffProg.passed.length}/${filteredLevels.length})`;
    levelGrid.innerHTML = "";

    filteredLevels.forEach((lvl, idx) => {
        const btn = document.createElement("button");
        btn.className = "lvl-btn";
        if (idx === currentLevelIndex) {
            btn.classList.add("active-playing");
        }

        const isPassed = diffProg.passed.includes(lvl.id);
        const isUnlocked = idx <= diffProg.unlockedIndex;
        const isGuideUsed = (diffProg.solvedWithHelp || []).includes(lvl.id);
        const savedBestMs = diffProg.bestTimes ? diffProg.bestTimes[lvl.id] : undefined;
        const savedScore = diffProg.bestScores ? diffProg.bestScores[lvl.id] : undefined;
        if (isPassed) {
            // Green & Clickable
            btn.classList.add("passed");
            const guideBadge = isGuideUsed ? `<span class="lvl-guide-icon" title="Solved with Guide">💡</span>` : "";
            const scoreLabel = savedScore !== undefined ? `⭐ ${savedScore}` : "✓";
            const timeLabel = savedBestMs !== undefined ? formatElapsedTime(savedBestMs) : "";
            btn.innerHTML = `${guideBadge}<span>${idx + 1}</span><small class="lvl-score-tag">${scoreLabel}</small><small class="lvl-best-time">${timeLabel}</small>`;
            btn.addEventListener("click", () => {
                if (typeof SoundFX !== "undefined") SoundFX.buttonClick();
                loadLevel(idx);
            });
            // Green & Clickable (+ 💡 icon if solved with guide)
            // btn.classList.add("passed");
            // const guideBadge = isGuideUsed ? `<span class="lvl-guide-icon" title="Solved with Guide">💡</span>` : "";
            // btn.innerHTML = `${guideBadge}<span>${idx + 1}</span><small>✓</small>`;
            // btn.addEventListener("click", () => {
            //     if (typeof SoundFX !== "undefined") SoundFX.buttonClick();
            //     loadLevel(idx);
            // });
        } else if (isUnlocked) {
            // Orange & Clickable
            btn.classList.add("unlocked");
            btn.innerHTML = `<span>${idx + 1}</span><small>Play</small>`;
            // btn.addEventListener("click", () => loadLevel(idx));
            btn.addEventListener("click", () => {
                SoundFX.buttonClick();
                playSound('click');
                loadLevel(idx);
            });
        } else {
            // Gray, Lock Icon & Not Clickable
            btn.classList.add("locked");
            btn.disabled = true;
            btn.innerHTML = `<span>🔒</span><small>${idx + 1}</small>`;
        }

        levelGrid.appendChild(btn);
    });
}

function markCurrentLevelComplete(elapsedMs, earnedScore) {
    const diffProg = progress[currentDifficulty];
    if (!diffProg.passed.includes(currentLevel.id)) {
        diffProg.passed.push(currentLevel.id);
    }
    if (currentLevelIndex + 1 > diffProg.unlockedIndex) {
        diffProg.unlockedIndex = Math.min(currentLevelIndex + 1, filteredLevels.length - 1);
    }

    // Guide usage tracking
    if (!diffProg.solvedWithHelp) diffProg.solvedWithHelp = [];
    if (usedSolveInCurrentAttempt) {
        if (!diffProg.solvedWithHelp.includes(currentLevel.id)) {
            diffProg.solvedWithHelp.push(currentLevel.id);
        }
    } else {
        diffProg.solvedWithHelp = diffProg.solvedWithHelp.filter(id => id !== currentLevel.id);
        solveUsedBadge.classList.add("hidden");
    }

    // Best Time tracking
    if (!diffProg.bestTimes) diffProg.bestTimes = {};
    const prevBestTime = diffProg.bestTimes[currentLevel.id];
    const isNewBestTime = prevBestTime === undefined || elapsedMs < prevBestTime;
    if (isNewBestTime) {
        diffProg.bestTimes[currentLevel.id] = elapsedMs;
    }

    // Best Score tracking (store highest score)
    if (!diffProg.bestScores) diffProg.bestScores = {};
    const prevHighScore = diffProg.bestScores[currentLevel.id];
    const isNewHighScore = prevHighScore === undefined || earnedScore > prevHighScore;
    if (isNewHighScore) {
        diffProg.bestScores[currentLevel.id] = earnedScore;
    }

    saveProgress();

    const labelDiff = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
    currentLevelBadge.textContent = `${labelDiff} • Level ${currentLevelIndex + 1} ✓`;

    return {
        bestMs: diffProg.bestTimes[currentLevel.id],
        isNewBestTime,
        highScore: diffProg.bestScores[currentLevel.id],
        isNewHighScore
    };
}

// function markCurrentLevelComplete(elapsedMs) {
//     const diffProg = progress[currentDifficulty];
//     if (!diffProg.passed.includes(currentLevel.id)) {
//         diffProg.passed.push(currentLevel.id);
//     }
//     if (currentLevelIndex + 1 > diffProg.unlockedIndex) {
//         diffProg.unlockedIndex = Math.min(currentLevelIndex + 1, filteredLevels.length - 1);
//     }

//     // Guide usage tracking
//     if (!diffProg.solvedWithHelp) diffProg.solvedWithHelp = [];
//     if (usedSolveInCurrentAttempt) {
//         if (!diffProg.solvedWithHelp.includes(currentLevel.id)) {
//             diffProg.solvedWithHelp.push(currentLevel.id);
//         }
//     } else {
//         diffProg.solvedWithHelp = diffProg.solvedWithHelp.filter(id => id !== currentLevel.id);
//         solveUsedBadge.classList.add("hidden");
//     }

//     // Best Time tracking (store fastest milliseconds)
//     if (!diffProg.bestTimes) diffProg.bestTimes = {};
//     const prevBest = diffProg.bestTimes[currentLevel.id];
//     const isNewBest = prevBest === undefined || elapsedMs < prevBest;
//     if (isNewBest) {
//         diffProg.bestTimes[currentLevel.id] = elapsedMs;
//     }

//     saveProgress();

//     const labelDiff = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
//     currentLevelBadge.textContent = `${labelDiff} • Level ${currentLevelIndex + 1} ✓`;

//     return { bestMs: diffProg.bestTimes[currentLevel.id], isNewBest };
// }

// --- Geometry, Snapping & SAT Overlap Detection ---
function getWorldVertices(piece) {
    const rad = (piece.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    return piece.basePts.map(([bx, by]) => {
        const fx = piece.flip ? -bx : bx;
        const rx = (fx * cos - by * sin) * UNIT + piece.x;
        const ry = (fx * sin + by * cos) * UNIT + piece.y;
        return [rx, ry];
    });
}

function pointInPolygon(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        const intersect = ((yi > py) !== (yj > py)) &&
            (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-10) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

function isPointInsideOrOnEdge(px, py, poly, edgeTol = 3.0) {
    if (pointInPolygon(px, py, poly)) return true;
    for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) continue;
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
        const projX = x1 + t * dx;
        const projY = y1 + t * dy;
        if (Math.hypot(px - projX, py - projY) <= edgeTol) return true;
    }
    return false;
}

function getEdges(poly) {
    const edges = [];
    for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];
        edges.push([p2[0] - p1[0], p2[1] - p1[1]]);
    }
    return edges;
}

function projectPolygon(poly, axis) {
    let min = Infinity;
    let max = -Infinity;
    for (const [x, y] of poly) {
        const proj = x * axis[0] + y * axis[1];
        if (proj < min) min = proj;
        if (proj > max) max = proj;
    }
    return [min, max];
}

function polygonsOverlapSAT(polyA, polyB, tolerance = 2.5) {
    const edges = [...getEdges(polyA), ...getEdges(polyB)];
    for (const [ex, ey] of edges) {
        const len = Math.hypot(ex, ey);
        if (len < 1e-6) continue;
        const axis = [-ey / len, ex / len];
        const [minA, maxA] = projectPolygon(polyA, axis);
        const [minB, maxB] = projectPolygon(polyB, axis);
        if (Math.min(maxA, maxB) - Math.max(minA, minB) <= tolerance) {
            return false;
        }
    }
    return true;
}

function hasAnyPieceOverlap() {
    const polys = pieces.map(p => getWorldVertices(p));
    for (let i = 0; i < polys.length; i++) {
        for (let j = i + 1; j < polys.length; j++) {
            if (polygonsOverlapSAT(polys[i], polys[j], 2.5)) return true;
        }
    }
    return false;
}

// function snapPiece(piece) {
//     const myVerts = getWorldVertices(piece);
//     const snapTargets = [...targetScreenPoly];
//     pieces.forEach(other => {
//         if (other !== piece) snapTargets.push(...getWorldVertices(other));
//     });

//     let bestDist = SNAP_THRESHOLD;
//     let shiftX = 0;
//     let shiftY = 0;

//     for (const [mx, my] of myVerts) {
//         for (const [tx, ty] of snapTargets) {
//             const dist = Math.hypot(tx - mx, ty - my);
//             if (dist < bestDist) {
//                 bestDist = dist;
//                 shiftX = tx - mx;
//                 shiftY = ty - my;
//             }
//         }
//     }

//     piece.x += shiftX;
//     piece.y += shiftY;

//     if (shiftX !== 0 || shiftY !== 0) {
//         piece.x += shiftX;
//         piece.y += shiftY;
//         SoundFX.pieceSnap();
//         playSound('flip');
//     }
// }

function snapPiece(piece) {
    const myVerts = getWorldVertices(piece);
    const snapTargets = [];

    // 1. Target silhouette ke sabhi corners + edge midpoints
    for (let i = 0; i < targetScreenPoly.length; i++) {
        const p1 = targetScreenPoly[i];
        const p2 = targetScreenPoly[(i + 1) % targetScreenPoly.length];
        snapTargets.push(p1);
        snapTargets.push([(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]);
    }

    // 2. Baaki placed pieces ke sabhi vertices
    pieces.forEach(other => {
        if (other !== piece) {
            snapTargets.push(...getWorldVertices(other));
        }
    });

    // 3. Target bounding box ke andar 0.5-unit (21px) exact grid points
    const halfUnit = UNIT / 2;
    const maxGridX = Math.ceil(canvas.width / halfUnit);
    const maxGridY = Math.ceil(400 / halfUnit);
    for (let gx = -2; gx <= maxGridX; gx++) {
        for (let gy = -2; gy <= maxGridY; gy++) {
            snapTargets.push([
                targetOrigin.x + gx * halfUnit,
                targetOrigin.y + gy * halfUnit
            ]);
        }
    }

    let bestDist = SNAP_THRESHOLD;
    let shiftX = 0;
    let shiftY = 0;

    for (const [mx, my] of myVerts) {
        for (const [tx, ty] of snapTargets) {
            const dist = Math.hypot(tx - mx, ty - my);
            if (dist < bestDist) {
                bestDist = dist;
                shiftX = tx - mx;
                shiftY = ty - my;
            }
        }
    }

    if (shiftX !== 0 || shiftY !== 0) {
        piece.x += shiftX;
        piece.y += shiftY;
        if (typeof SoundFX !== "undefined") SoundFX.pieceSnap();
    }
}

function checkWin() {
    if (hasAnyPieceOverlap()) return false;

    // for (const piece of pieces) {
    //     const verts = getWorldVertices(piece);
    //     const cx = verts.reduce((s, v) => s + v[0], 0) / verts.length;
    //     const cy = verts.reduce((s, v) => s + v[1], 0) / verts.length;

    //     if (!isPointInsideOrOnEdge(cx, cy, targetScreenPoly)) return false;

    //     for (const [vx, vy] of verts) {
    //         if (!isPointInsideOrOnEdge(vx, vy, targetScreenPoly)) return false;
    //         const midX = (cx + vx) / 2;
    //         const midY = (cy + vy) / 2;
    //         if (!isPointInsideOrOnEdge(midX, midY, targetScreenPoly)) return false;
    //     }
    // }
    for (const piece of pieces) {
        const verts = getWorldVertices(piece);
        const cx = verts.reduce((s, v) => s + v[0], 0) / verts.length;
        const cy = verts.reduce((s, v) => s + v[1], 0) / verts.length;

        if (!isPointInsideOrOnEdge(cx, cy, targetScreenPoly, 6.0)) return false;

        for (const [vx, vy] of verts) {
            if (!isPointInsideOrOnEdge(vx, vy, targetScreenPoly, 6.0)) return false;
            const midX = (cx + vx) / 2;
            const midY = (cy + vy) / 2;
            if (!isPointInsideOrOnEdge(midX, midY, targetScreenPoly, 6.0)) return false;
        }
    }

    markCurrentLevelComplete();
    stopTimerOnWin();
    const finalMs = getCurrentElapsedMs();
    const earnedScore = calculateLevelScore(
        currentDifficulty,
        finalMs,
        usedHintInCurrentAttempt,
        usedSolveInCurrentAttempt
    );
    lastEarnedScore = earnedScore;
    const { bestMs, isNewBestTime, highScore, isNewHighScore } = markCurrentLevelComplete(finalMs, earnedScore);
    if (typeof SoundFX !== "undefined") SoundFX.levelWin();

    const winScoreText = document.getElementById("winScoreText");
    const winHighScoreText = document.getElementById("winHighScoreText");
    const winTimeText = document.getElementById("winTimeText");
    const winBestTimeText = document.getElementById("winBestTimeText");
    const winGuideStatus = document.getElementById("winGuideStatus");

    if (winScoreText) {
        winScoreText.textContent = `Score: ${earnedScore}`;
    }
    if (winHighScoreText) {
        winHighScoreText.textContent = isNewHighScore
            ? `🌟 New High Score: ${highScore}`
            : `High Score: ${highScore}`;
    }
    if (winTimeText) {
        winTimeText.textContent = `Time: ${formatElapsedTime(finalMs)}`;
    }
    if (winBestTimeText) {
        const formattedBest = formatElapsedTime(bestMs);
        winBestTimeText.textContent = isNewBestTime
            ? `🏆 Best Time: ${formattedBest}`
            : `Best Time: ${formattedBest}`;
    }
    if (winGuideStatus) {
        winGuideStatus.classList.toggle("hidden", !usedSolveInCurrentAttempt);
    }
    // const finalMs = getCurrentElapsedMs();
    // const { bestMs, isNewBest } = markCurrentLevelComplete(finalMs);
    // if (typeof SoundFX !== "undefined") SoundFX.levelWin();

    // const winTimeText = document.getElementById("winTimeText");
    // const winBestTimeText = document.getElementById("winBestTimeText");
    // const winGuideStatus = document.getElementById("winGuideStatus");

    // if (winTimeText) {
    //     winTimeText.textContent = `Time: ${formatElapsedTime(finalMs)}`;
    // }
    // if (winBestTimeText) {
    //     const formattedBest = formatElapsedTime(bestMs);
    //     winBestTimeText.textContent = isNewBest
    //         ? `🏆 New Best: ${formattedBest}`
    //         : `Best Time: ${formattedBest}`;
    // }
    // if (winGuideStatus) {
    //     winGuideStatus.classList.toggle("hidden", !usedSolveInCurrentAttempt);
    // }

    // winBanner.classList.remove("hidden");
    // return true;

    SoundFX.levelWin();
    playSound('win');
    // launchFireworks();
    // launchConfetti()
    setTimeout(() => {
        shareScore(gameName, score);
    }, 2500);

    // // Update Win Banner with elapsed time & guide status
    // const winTimeText = document.getElementById("winTimeText");
    // const winGuideStatus = document.getElementById("winGuideStatus");

    // if (winTimeText) {
    //     winTimeText.textContent = `Time: ${formatElapsedTime(getCurrentElapsedMs())}`;
    // }
    // if (winGuideStatus) {
    //     winGuideStatus.classList.toggle("hidden", !usedSolveInCurrentAttempt);
    // }

    ConfettiFX.launch(180);
    winBanner.classList.remove("hidden");
    return true;
}

function drawPolygon(pts, fillStyle, strokeStyle = "#0f172a", lineWidth = 2, dashed = false) {
    ctx.save();
    ctx.beginPath();
    if (dashed) ctx.setLineDash([6, 6]);
    pts.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Target silhouette
    drawPolygon(targetScreenPoly, "#0f172a", "#38bdf8", 3);

    // 2. Hint outlines
    if ((showHint || showSolveGuide) && currentLevel.solution) {
        currentLevel.solution.forEach(sol => {
            const guidePts = sol.vertices.map(([ux, uy]) => [
                targetOrigin.x + ux * UNIT,
                targetOrigin.y + uy * UNIT
            ]);

            if (showSolveGuide) {
                const pieceColor = PIECE_DEFS[sol.piece]?.color || "#ffffff";
                // Light transparent fill + piece's exact color border
                drawPolygon(guidePts, pieceColor + "26", pieceColor, 2.5, false);
            } else {
                drawPolygon(guidePts, null, "rgba(255,255,255,0.45)", 1.5, true);
            }
        });
    }
    // if (showHint && currentLevel.solution) {
    //     currentLevel.solution.forEach(sol => {
    //         const hintPts = sol.vertices.map(([ux, uy]) => [
    //             targetOrigin.x + ux * UNIT,
    //             targetOrigin.y + uy * UNIT
    //         ]);
    //         drawPolygon(hintPts, null, "rgba(255,255,255,0.45)", 1.5, true);
    //     });
    // }

    // 3. Tray divider
    ctx.strokeStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(20, 410);
    ctx.lineTo(canvas.width - 20, 410);
    ctx.stroke();

    // 4. Pieces with overlap warning outline
    const allWorldPolys = pieces.map(p => getWorldVertices(p));
    pieces.forEach((piece, idx) => {
        const verts = allWorldPolys[idx];
        const isSelected = piece === selectedPiece;
        const isOverlapping = allWorldPolys.some(
            (otherVerts, j) => idx !== j && polygonsOverlapSAT(verts, otherVerts, 2.5)
        );

        const strokeColor = isOverlapping
            ? "#ff0055"
            : isSelected
                ? "#ffffff"
                : "#0f172a";

        drawPolygon(verts, piece.color, strokeColor, isSelected || isOverlapping ? 3 : 1.5);
    });
}

// Pointer Events
function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
}

// canvas.addEventListener("pointerdown", e => {
//     if (isGamePaused) return;
//     const pos = getPointerPos(e);
//     for (let i = pieces.length - 1; i >= 0; i--) {
//         const p = pieces[i];
//         if (pointInPolygon(pos.x, pos.y, getWorldVertices(p))) {
//             selectedPiece = p;
//             draggingPiece = p;
//             dragOffset = { x: pos.x - p.x, y: pos.y - p.y };
//             pieces.splice(i, 1);
//             pieces.push(p);
//             draw();
//             SoundFX.piecePickup()
//             playSound('click');
//             return;
//         }
//     }
// });

// canvas.addEventListener("pointermove", e => {
//     if (!draggingPiece) return;
//     const pos = getPointerPos(e);
//     draggingPiece.x = pos.x - dragOffset.x;
//     draggingPiece.y = pos.y - dragOffset.y;
//     draw();
// });

let pointerDownPos = { x: 0, y: 0 };
let hasMovedBeyondDeadzone = false;
const TOUCH_DEADZONE = 5; // 5px se kam finger hilne par piece jump nahi karega

canvas.addEventListener("pointerdown", e => {
    if (isGamePaused) return;
    const pos = getPointerPos(e);
    pointerDownPos = pos;
    hasMovedBeyondDeadzone = false;

    // Pehle exact hit check karein, phir 14px finger padding ke saath check karein
    for (let pass = 0; pass < 2; pass++) {
        const tol = pass === 0 ? 1.0 : 14.0;
        for (let i = pieces.length - 1; i >= 0; i--) {
            const p = pieces[i];
            if (isPointInsideOrOnEdge(pos.x, pos.y, getWorldVertices(p), tol)) {
                selectedPiece = p;
                draggingPiece = p;
                dragOffset = { x: pos.x - p.x, y: pos.y - p.y };
                pieces.splice(i, 1);
                pieces.push(p);
                if (typeof SoundFX !== "undefined") SoundFX.piecePickup();
                draw();
                return;
            }
        }
    }
});

canvas.addEventListener("pointermove", e => {
    if (!draggingPiece) return;
    const pos = getPointerPos(e);

    if (!hasMovedBeyondDeadzone) {
        if (Math.hypot(pos.x - pointerDownPos.x, pos.y - pointerDownPos.y) < TOUCH_DEADZONE) {
            return;
        }
        hasMovedBeyondDeadzone = true;
    }

    draggingPiece.x = pos.x - dragOffset.x;
    draggingPiece.y = pos.y - dragOffset.y;
    draw();
});

canvas.addEventListener("pointerup", () => {
    if (!draggingPiece) return;
    if (hasMovedBeyondDeadzone) {
        snapPiece(draggingPiece);
    }
    draggingPiece = null;
    draw();
    checkWin();
});

canvas.addEventListener("pointerup", () => {
    if (!draggingPiece) return;
    snapPiece(draggingPiece);
    draggingPiece = null;
    draw();
    checkWin();
});

// Sound Mute/Unmute Toggle
const soundToggleBtn = document.getElementById("soundToggleBtn");
soundToggleBtn.textContent = SoundFX.isMuted() ? "🔇" : "🔊";
soundToggleBtn.addEventListener("click", () => {
    const isMuted = SoundFX.toggleMute();
    soundToggleBtn.textContent = isMuted ? "🔇" : "🔊";
});

// Controls & Modal Events
document.getElementById("rotateLeftBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    SoundFX.pieceRotate();
    playSound('click');
    selectedPiece.angle = (selectedPiece.angle - 45 + 360) % 360;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("rotateRightBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    SoundFX.pieceRotate();
    playSound('click');
    selectedPiece.angle = (selectedPiece.angle + 45) % 360;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("flipBtn").addEventListener("click", () => {
    if (!selectedPiece) return;
    SoundFX.pieceFlip();
    playSound('flip');
    selectedPiece.flip = !selectedPiece.flip;
    snapPiece(selectedPiece);
    draw();
    checkWin();
});

document.getElementById("hintBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    showHint = !showHint;
    if (showHint) usedHintInCurrentAttempt = true;
    draw();
});

document.getElementById("solveBtn").addEventListener("click", () => {
    if (typeof SoundFX !== "undefined") {
        SoundFX.buttonClick();
        playSound('click');
    }
    playSound('loose');
    showSolveGuide = !showSolveGuide;
    if (showSolveGuide) {
        usedSolveInCurrentAttempt = true;
        solveUsedBadge.classList.remove("hidden");
    }
    draw();
});

document.getElementById("resetBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    loadLevel(currentLevelIndex);
});

document.getElementById("nextLevelBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    const nextIdx = (currentLevelIndex + 1) % filteredLevels.length;
    loadLevel(nextIdx);
});

document.getElementById("openLevelsBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    renderLevelGrid();
    levelModal.classList.remove("hidden");
});

document.getElementById("closeLevelsBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    levelModal.classList.add("hidden");
});

const rulesModal = document.getElementById("rulesModal");

document.getElementById("openRulesBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    rulesModal.classList.remove("hidden");
});

document.getElementById("closeRulesBtn").addEventListener("click", () => {
    SoundFX.buttonClick();
    playSound('click');
    rulesModal.classList.add("hidden");
});

// Difficulty Dropdown Click & Item Select
difficultySelect.addEventListener("pointerdown", () => {
    SoundFX.dropdownClick();
    playSound('click');
});

difficultySelect.addEventListener("change", e => {
    SoundFX.dropdownSelect();
    playSound('click');
    selectDifficulty(e.target.value);
    renderLevelGrid();
    levelModal.classList.remove("hidden");
});

// function nudgeSelectedPiece(dx, dy) {
//     if (!selectedPiece || isGamePaused) return;
//     if (typeof SoundFX !== "undefined") SoundFX.pieceSnap();
//     selectedPiece.x += dx * (UNIT / 2);
//     selectedPiece.y += dy * (UNIT / 2);
//     draw();
//     checkWin();
// }

// document.getElementById("nudgeLeftBtn")?.addEventListener("click", () => nudgeSelectedPiece(-1, 0));
// document.getElementById("nudgeRightBtn")?.addEventListener("click", () => nudgeSelectedPiece(1, 0));
// document.getElementById("nudgeUpBtn")?.addEventListener("click", () => nudgeSelectedPiece(0, -1));
// document.getElementById("nudgeDownBtn")?.addEventListener("click", () => nudgeSelectedPiece(0, 1));

const FINE_NUDGE_PX = 2; // Ek click par sirf 2 pixels sarkega
let nudgeHoldTimer = null;
let nudgeHoldInterval = null;

function nudgeSelectedPiece(dx, dy) {
    if (!selectedPiece || isGamePaused) return;
    selectedPiece.x += dx * FINE_NUDGE_PX;
    selectedPiece.y += dy * FINE_NUDGE_PX;
    draw();
    checkWin();
}

function bindFineNudgeButton(btnId, dx, dy) {
    const btn = document.getElementById(btnId);
    if (!btn) return;

    const stopHold = () => {
        clearTimeout(nudgeHoldTimer);
        clearInterval(nudgeHoldInterval);
        nudgeHoldTimer = null;
        nudgeHoldInterval = null;
    };

    btn.addEventListener("pointerdown", e => {
        e.preventDefault();
        if (typeof SoundFX !== "undefined") SoundFX.buttonClick();
        nudgeSelectedPiece(dx, dy);

        // Button dabaye rakhne par smoothly aage badhega
        nudgeHoldTimer = setTimeout(() => {
            nudgeHoldInterval = setInterval(() => nudgeSelectedPiece(dx, dy), 45);
        }, 300);
    });

    btn.addEventListener("pointerup", stopHold);
    btn.addEventListener("pointerleave", stopHold);
    btn.addEventListener("pointercancel", stopHold);
}

bindFineNudgeButton("nudgeLeftBtn", -1, 0);
bindFineNudgeButton("nudgeRightBtn", 1, 0);
bindFineNudgeButton("nudgeUpBtn", 0, -1);
bindFineNudgeButton("nudgeDownBtn", 0, 1);

async function handleTangramShare(isWinShare = false) {
    if (typeof SoundFX !== "undefined") SoundFX.buttonClick();

    // Temporarily hide selection white border so captured shape & pieces look clean
    const prevSelected = selectedPiece;
    selectedPiece = null;
    draw();

    const diffProg = progress[currentDifficulty] || {};
    const savedBestScore = diffProg.bestScores ? diffProg.bestScores[currentLevel?.id] : undefined;
    const scoreToShare = isWinShare
        ? lastEarnedScore
        : (savedBestScore !== undefined ? savedBestScore : 0);

    const labelDiff = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
    const levelLabel = `${labelDiff} • Level ${currentLevelIndex + 1}`;

    if (window.RavindraGameShare) {
        await window.RavindraGameShare.shareCanvasResult({
            canvas: canvas,
            gameName: "Tangram Puzzle",
            score: scoreToShare,
            levelLabel: levelLabel,
            hubName: "Ravindra Games Hub",
            gameUrl: window.location.href
        });
    }

    // Restore selection highlight
    selectedPiece = prevSelected;
    draw();
}

document.getElementById("shareBtn1").addEventListener("click", () => handleTangramShare(false));
document.getElementById("winShareBtn").addEventListener("click", () => handleTangramShare(true));

// difficultySelect.addEventListener("change", e => selectDifficulty(e.target.value));

function updateleaderboard() {
    winnerName = currentPlayer === 'x' ? player1 : player2;
    // let score = 0;
    let opponent = player2;
    let game_id = '5inarow';
    let gsize = `${size}x${size}`;
    let elapsed = hours * 3600 + minutes * 60 + seconds;
    let moves = history.length;
    // let moves = 0;
    let filed1 = 0;
    let filed2 = 0
    let filed3 = "-";
    let filed4 = "-";
    let email = localStorage.getItem('email') || '-';
    const created_at = new Date();
    if (modeEl.value === 'pvc' && currentPlayer === 'o') {
        messageEl.textContent = `Computer ${currentPlayer.toUpperCase()} wins!`;
        filed3 = 'Player vs Computer';
        filed4 = currentPlayer.toUpperCase();
        winnerName = 'Computer';
        opponent = player1;
        score = (size * size - history.length) * 10 + 50;
    } else {
        messageEl.textContent = `${currentPlayer === 'x' ? player1 : player2} ${currentPlayer.toUpperCase()} wins!`;
        winnerName = currentPlayer === 'x' ? player1 : player2;
        opponent = currentPlayer !== 'x' ? player1 : player2;
        filed3 = 'Player vs Player';
        filed4 = currentPlayer.toUpperCase();
        score = (size * size - history.length) * 10 + 50;
    }
    let player_name = winnerName;
    let player_opponent = opponent;
    lcsaveToLeaderboard(player_name, player_opponent, email, gsize, difficulty, game_id, score, elapsed, moves, filed1, filed2, filed3, filed4, created_at);

    // saveScore(player_name, player_opponent, email, gsize, difficulty, game_id, score, elapsed, moves, filed1, filed2, filed3, filed4, created_at);
}
document.addEventListener('DOMContentLoaded', () => {
    lcrenderLeaderboard();
});

// --- Full-Screen Confetti Animation ---
const ConfettiFX = (() => {
    const cCanvas = document.getElementById("confettiCanvas");
    const cCtx = cCanvas ? cCanvas.getContext("2d") : null;
    let particles = [];
    let animId = null;

    const COLORS = [
        "#ef4444", "#3b82f6", "#10b981", "#f59e0b",
        "#8b5cf6", "#ec4899", "#06b6d4", "#fde047"
    ];

    function resize() {
        if (!cCanvas) return;
        cCanvas.width = window.innerWidth;
        cCanvas.height = window.innerHeight;
    }

    window.addEventListener("resize", resize);
    resize();

    function launch(count = 160) {
        if (!cCtx) return;
        resize();
        particles = [];

        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * cCanvas.width,
                y: Math.random() * -cCanvas.height * 0.6 - 10,
                w: Math.random() * 10 + 6,
                h: Math.random() * 6 + 4,
                color: COLORS[Math.floor(Math.random() * COLORS.length)],
                vx: (Math.random() - 0.5) * 4,
                vy: Math.random() * 3.5 + 2.5,
                angle: Math.random() * 360,
                spin: (Math.random() - 0.5) * 10,
                opacity: 1
            });
        }

        if (animId) cancelAnimationFrame(animId);
        animate();
    }

    function animate() {
        cCtx.clearRect(0, 0, cCanvas.width, cCanvas.height);

        particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.angle += p.spin;
            p.vy += 0.04; // gentle gravity

            if (p.y > cCanvas.height * 0.8) {
                p.opacity -= 0.02;
            }

            cCtx.save();
            cCtx.globalAlpha = Math.max(0, p.opacity);
            cCtx.translate(p.x, p.y);
            cCtx.rotate((p.angle * Math.PI) / 180);
            cCtx.fillStyle = p.color;
            cCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            cCtx.restore();
        });

        particles = particles.filter(p => p.y < cCanvas.height + 30 && p.opacity > 0);

        if (particles.length > 0) {
            animId = requestAnimationFrame(animate);
        } else {
            cCtx.clearRect(0, 0, cCanvas.width, cCanvas.height);
            animId = null;
        }
    }

    function stop() {
        if (animId) cancelAnimationFrame(animId);
        animId = null;
        particles = [];
        if (cCtx) cCtx.clearRect(0, 0, cCanvas.width, cCanvas.height);
    }

    return { launch, stop };
})();

initGame();