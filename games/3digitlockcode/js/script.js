// import { playSound } from './sound.js';
// import { shareScore } from './share.js';
// import { lcrenderLeaderboard, lcsaveToLeaderboard } from '../../../leaderboard/lcleaderboard.js';
// import { db } from "../../../leaderboard/firebase-config.js";
// import { addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const modeEl = document.getElementById('mode');
export const difficultyEl = document.getElementById('difficulty');
export let timer = false;
export let winnerName;
export let gameName = '3digitlockcode';
export let score = 0;

// Safe DOM Helper
function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

// ==========================================
// 1. SoundManager (Web Audio API Synthesis)
// ==========================================
class SoundManager {
    constructor() {
        this.enabled = true;
        this.ctx = null;
    }
    _getContext() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        return this.ctx;
    }
    playTap() {
        if (!this.enabled) return;
        try {
            const ctx = this._getContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, ctx.currentTime);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.06);
        } catch (_) { }
    }
    playError() {
        if (!this.enabled) return;
        try {
            const ctx = this._getContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(160, ctx.currentTime);
            osc.frequency.linearRampToValueAtTime(110, ctx.currentTime + 0.22);
            gain.gain.setValueAtTime(0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.24);
        } catch (_) { }
    }
    playWin() {
        if (!this.enabled) return;
        try {
            const ctx = this._getContext();
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.09);
                gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.09);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + 0.25);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.09);
                osc.stop(ctx.currentTime + idx * 0.09 + 0.25);
            });
        } catch (_) { }
    }
}
const soundManager = new SoundManager();

// ==========================================
// 2. GameService (JSON Loading + LocalStorage)
// ==========================================
const CURRENT_LEVEL_KEY = 'unlocked_level';
const FALLBACK_PUZZLES = [
    {
        level: 1,
        difficulty: "Easy",
        secret_code: "018",
        clues: [
            { guess: "642", correct_digits: 0, correct_position: 0, hint: "Nothing is correct" },
            { guess: "814", correct_digits: 2, correct_position: 1, hint: "Two numbers are correct: one well placed and one wrong placed" },
            { guess: "960", correct_digits: 1, correct_position: 0, hint: "One number is correct but wrong placed" },
            { guess: "657", correct_digits: 0, correct_position: 0, hint: "Nothing is correct" },
            { guess: "628", correct_digits: 1, correct_position: 1, hint: "One number is correct and well placed" }
        ]
    }
];

class GameService {
    static async loadAllPuzzles() {
        try {
            const response = await fetch('js/three_digit_lock_levels.json');
            if (!response.ok) throw new Error('JSON not found');
            const parsed = await response.json();
            return parsed.levels || [];
        } catch (err) {
            console.warn('Could not fetch JSON file directly. Using fallback level.', err);
            return FALLBACK_PUZZLES;
        }
    }

    static getSavedLevel() {
        const val = localStorage.getItem(CURRENT_LEVEL_KEY);
        return val ? parseInt(val, 10) : 1;
    }

    static saveLevelProgress(completedLevel, totalLevels) {
        const currentSaved = this.getSavedLevel();
        if (completedLevel >= currentSaved && completedLevel < totalLevels) {
            localStorage.setItem(CURRENT_LEVEL_KEY, (completedLevel + 1).toString());
        }
    }
}

// ==========================================
// 3. Game State & Stopwatch
// ==========================================
let allPuzzles = [];
let currentLevel = 1;
let unlockedLevel = 1;
let dialValues = [0, 0, 0];
let moves = 0;
let isPaused = false;
let levelCompleted = false;

let elapsedSeconds = 0;
let timerInterval = null;

function getCurrentPuzzle() {
    return allPuzzles[currentLevel - 1];
}

function formatDuration(totalSec) {
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    const pad = (n) => n.toString().padStart(2, '0');
    if (hours > 0) {
        return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(minutes)}:${pad(seconds)}`;
}

function startClock() {
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (!isPaused && !levelCompleted) {
            elapsedSeconds++;
            setText('infoTime', formatDuration(elapsedSeconds));
        }
    }, 1000);
}

function resetClock() {
    clearInterval(timerInterval);
    elapsedSeconds = 0;
    isPaused = false;
    levelCompleted = false;
    setText('infoTime', '00:00');
    startClock();
}

// ==========================================
// 4. UI Rendering & Controls
// ==========================================
async function initGame() {
    allPuzzles = await GameService.loadAllPuzzles();
    const loader = document.getElementById('loadingScreen');
    if (loader) loader.style.display = 'none';

    if (allPuzzles.length === 0) {
        alert('Unable to load puzzle data. Please check the JSON asset.');
        return;
    }

    const saved = GameService.getSavedLevel();
    unlockedLevel = Math.min(Math.max(1, saved), allPuzzles.length);
    currentLevel = unlockedLevel;

    renderCurrentLevel();
    startClock();
}

function renderCurrentLevel() {
    const puzzle = getCurrentPuzzle();
    if (!puzzle) return;

    dialValues = [0, 0, 0];
    moves = 0;
    levelCompleted = false;
    isPaused = false;

    setText('infoLevel', `${currentLevel}/${allPuzzles.length}`);
    setText('infoDifficulty', puzzle.difficulty);
    setText('infoMoves', '0');
    setText('feedbackMessage', '');
    setText('cluesCount', `${puzzle.clues.length} clues`);

    updateDialsUI();

    const cluesGrid = document.getElementById('cluesGrid');
    if (!cluesGrid) return;
    cluesGrid.innerHTML = '';

    puzzle.clues.forEach(clue => {
        const digitsHtml = clue.guess
            .split('')
            .map(d => `<div class="clue-digit-box">${d}</div>`)
            .join('');

        const card = document.createElement('div');
        card.className = 'clue-card';
        card.innerHTML = `
          <div class="clue-digits">${digitsHtml}</div>
          <div class="clue-hint">${clue.hint}</div>
        `;
        cluesGrid.appendChild(card);
    });
}

function updateDialsUI() {
    for (let i = 0; i < 3; i++) {
        setText(`digit-${i}`, dialValues[i]);
        const upBtn = document.getElementById(`up-${i}`);
        const downBtn = document.getElementById(`down-${i}`);
        if (upBtn) upBtn.disabled = isPaused || levelCompleted;
        if (downBtn) downBtn.disabled = isPaused || levelCompleted;
    }
}

function changeDigit(index, delta) {
    if (isPaused || levelCompleted) return;
    soundManager.playTap();
    if (navigator.vibrate) navigator.vibrate(15);

    dialValues[index] = (dialValues[index] + delta + 10) % 10;
    setText('feedbackMessage', '');
    updateDialsUI();
}

function checkCode() {
    if (isPaused || levelCompleted) return;
    soundManager.playTap();

    const enteredCode = dialValues.join('');
    const puzzle = getCurrentPuzzle();
    if (!puzzle) return;

    moves++;
    setText('infoMoves', moves);

    const feedbackEl = document.getElementById('feedbackMessage');

    if (enteredCode === puzzle.secret_code) {
        clearInterval(timerInterval);
        levelCompleted = true;
        updateDialsUI();

        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        soundManager.playWin();
        launchConfetti();

        GameService.saveLevelProgress(currentLevel, allPuzzles.length);
        if (currentLevel < allPuzzles.length && currentLevel + 1 > unlockedLevel) {
            unlockedLevel = currentLevel + 1;
        }

        showWinDialog();
    } else {
        if (navigator.vibrate) navigator.vibrate(150);
        soundManager.playError();
        if (feedbackEl) {
            feedbackEl.className = 'feedback-msg feedback-error';
            feedbackEl.textContent = 'Incorrect code! Check the clues again.';
        }
    }
}

// ==========================================
// 5. Dialogs (Win, Pause, Rules, Levels)
// ==========================================
function openModal(id) {
    soundManager.playTap();
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('active');
}

function closeModal(id) {
    soundManager.playTap();
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('active');
}

function showWinDialog() {
    const puzzle = getCurrentPuzzle();
    const summaryEl = document.getElementById('winSummary');
    if (summaryEl) {
        summaryEl.innerHTML =
            `Great job! You cracked Level ${currentLevel}.<br>` +
            `Secret Code: <strong>${puzzle.secret_code}</strong><br>` +
            `Moves: ${moves} &nbsp;&nbsp; Time: ${formatDuration(elapsedSeconds)}`;
    }

    const nextBtn = document.getElementById('nextLevelBtn');
    if (nextBtn) {
        nextBtn.style.display = currentLevel < allPuzzles.length ? 'inline-flex' : 'none';
    }

    const winModal = document.getElementById('winModal');
    if (winModal) winModal.classList.add('active');
}

function goToNextLevel() {
    closeModal('winModal');
    if (currentLevel < allPuzzles.length) {
        currentLevel++;
        renderCurrentLevel();
        resetClock();
    }
}

function showPauseDialog() {
    if (isPaused || levelCompleted) return;
    soundManager.playTap();
    isPaused = true;
    updateDialsUI();

    const puzzle = getCurrentPuzzle();
    setText('pauseLevelInfo', `Level ${currentLevel}  •  ${puzzle.difficulty}`);
    setText('pauseTimeDisplay', formatDuration(elapsedSeconds));
    const pauseModal = document.getElementById('pauseModal');
    if (pauseModal) pauseModal.classList.add('active');
}

function resumeGame() {
    soundManager.playTap();
    const pauseModal = document.getElementById('pauseModal');
    if (pauseModal) pauseModal.classList.remove('active');
    isPaused = false;
    updateDialsUI();
}

const DIFFICULTY_RANGES = {
    Easy: [1, 2000],
    Medium: [2001, 5000],
    Hard: [5001, 8000],
    Expert: [8001, 10000]
};

const DIFFICULTY_LABELS = {
    Easy: '0–2000',
    Medium: '2001–5000',
    Hard: '5001–8000',
    Expert: '8001–10000'
};

function openLevelsDialog() {
    const puzzle = getCurrentPuzzle();
    const select = document.getElementById('difficultySelect');
    if (select && puzzle) {
        const matched = Object.keys(DIFFICULTY_RANGES).find(
            k => k.toLowerCase() === puzzle.difficulty.toLowerCase()
        ) || 'Easy';
        select.value = matched;
    }

    renderLevelsGrid();
    openModal('levelsModal');
}

function renderLevelsGrid() {
    const select = document.getElementById('difficultySelect');
    if (!select) return;

    const selectedDiff = select.value;
    const [firstLevel, lastLevel] = DIFFICULTY_RANGES[selectedDiff];
    setText('rangeBadge', DIFFICULTY_LABELS[selectedDiff]);

    const availableSet = new Set();
    allPuzzles.forEach(p => {
        if (p.difficulty.toLowerCase() === selectedDiff.toLowerCase() &&
            p.level >= firstLevel && p.level <= lastLevel) {
            availableSet.add(p.level);
        }
    });

    const grid = document.getElementById('levelsGrid');
    if (!grid) return;
    grid.innerHTML = '';

    const fragment = document.createDocumentFragment();
    for (let level = firstLevel; level <= lastLevel; level++) {
        const exists = availableSet.has(level);
        const completed = exists && level < unlockedLevel;
        const unlocked = exists && level <= unlockedLevel;
        const isCurrent = level === currentLevel;

        const btn = document.createElement('button');
        btn.className = 'level-tile';
        if (completed) btn.classList.add('completed');
        else if (unlocked) btn.classList.add('unlocked');
        if (isCurrent) btn.classList.add('current');

        btn.disabled = !unlocked;
        const icon = unlocked ? (completed ? '✔' : '🔓') : '🔒';
        btn.innerHTML = `<span>${icon}</span><span>${level}</span>`;

        if (unlocked) {
            btn.onclick = () => loadLevel(level);
        }
        fragment.appendChild(btn);
    }
    grid.appendChild(fragment);
}

function loadLevel(level) {
    if (level < 1 || level > unlockedLevel || level > allPuzzles.length) return;
    soundManager.playTap();
    currentLevel = level;
    const modal = document.getElementById('levelsModal');
    if (modal) modal.classList.remove('active');
    renderCurrentLevel();
    resetClock();
}

// ==========================================
// 6. Share & Utility Functions
// ==========================================
async function shareText(text) {
    if (navigator.share) {
        try {
            await navigator.share({ title: 'Crack the Code', text });
            return;
        } catch (_) { }
    }
    try {
        await navigator.clipboard.writeText(text);
        alert('Result copied to clipboard!\n\n' + text);
    } catch (_) {
        alert(text);
    }
}

function shareCurrentGame() {
    soundManager.playTap();
    const puzzle = getCurrentPuzzle();
    const clues = puzzle.clues.map(c => `${c.guess}: ${c.hint}`).join('\n');
    const text =
        `Crack the Code - Ravindra Games Hub\n` +
        `I am playing Level ${currentLevel}\n` +
        `Difficulty: ${puzzle.difficulty}\n` +
        `Moves: ${moves} | Time: ${formatDuration(elapsedSeconds)}\n` +
        `Clues:\n${clues}`;
    shareText(text);
}

function shareWinResult() {
    soundManager.playTap();
    const puzzle = getCurrentPuzzle();
    const text =
        `Crack the Code - Ravindra Games Hub\n` +
        `I cracked Level ${currentLevel} • ${puzzle.difficulty} • ${moves} moves in ${formatDuration(elapsedSeconds)}!`;
    shareText(text);
}

function toggleSound() {
    soundManager.enabled = !soundManager.enabled;
    setText('soundToggleBtn', soundManager.enabled ? '🔊 Sound: On' : '🔇 Sound: Off');
}

function launchConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6'];
    const particles = Array.from({ length: 90 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,
        w: Math.random() * 8 + 5,
        h: Math.random() * 5 + 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        vy: Math.random() * 3 + 2,
        vx: (Math.random() - 0.5) * 2,
        angle: Math.random() * 360
    }));

    let frames = 0;
    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
            p.y += p.vy;
            p.x += p.vx;
            p.angle += 4;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.angle * Math.PI) / 180);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
        });
        frames++;
        if (frames < 140) {
            requestAnimationFrame(draw);
        } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }
    draw();
}

// Expose functions globally for HTML inline onclick handlers (ES Module fix)
Object.assign(window, {
    changeDigit,
    checkCode,
    openModal,
    closeModal,
    goToNextLevel,
    showPauseDialog,
    resumeGame,
    openLevelsDialog,
    renderLevelsGrid,
    loadLevel,
    shareCurrentGame,
    shareWinResult,
    toggleSound
});

// Start Game
window.addEventListener('DOMContentLoaded', () => {
    initGame();
});