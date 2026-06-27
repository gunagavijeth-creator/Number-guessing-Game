/* =========================================================
   Number Guessing Game — game logic
   ========================================================= */

// ---------- Game configuration ----------
// Each difficulty is { max: largest possible number, attempts: tries allowed }.
// Keeping these as objects means adding a new mode is one line.
const DIFFICULTIES = {
  easy:   { max: 50,  attempts: 8  },
  medium: { max: 100, attempts: 10 },
  hard:   { max: 500, attempts: 12 },
};

const MAX_KEY  = 'ngg_max';      // localStorage key for high score's number range
const SCORE_KEY = 'ngg_best';    // localStorage key for best attempts (fewest wins)

// ---------- Game state ----------
// Centralised so reset / display stay in sync from one source of truth.
let state = {
  mode: 'medium',       // 'easy' | 'medium' | 'hard'
  max: 100,             // upper bound of the secret number
  attemptsAllowed: 10,
  secretNumber: 0,
  attempts: 0,
  guesses: [],          // array of { value, hint } objects for previous guesses
  gameOver: false,
};

// ---------- DOM references ----------
// Cache once at startup — these never change.
const guessInput     = document.getElementById('guess-input');
const submitBtn      = document.getElementById('submit-btn');
const messageEl      = document.getElementById('message');
const attemptsEl     = document.getElementById('attempts');
const maxAttemptsEl  = document.getElementById('max-attempts');
const remainingEl    = document.getElementById('remaining');
const statAttemptsEl = document.getElementById('stat-attempts');
const progressFill   = document.getElementById('progress-fill');
const guessesListEl  = document.getElementById('guesses-list');
const playAgainBtn   = document.getElementById('play-again');
const highScoreEl    = document.getElementById('high-score');
const hsModeEl       = document.getElementById('hs-mode');
const confettiLayer  = document.getElementById('confetti-layer');
const diffBtns       = document.querySelectorAll('.diff-btn');

// ---------- Sound effects (synthesised with Web Audio API) ----------
// We avoid shipping audio files — instead we generate short beeps on the fly.
// Each call plays a brief tone at the given frequency.
let audioCtx;   // lazy-initialised on first user interaction (browsers require this)
function playSound(freq, duration = 0.1, type = 'sine') {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    // Quick fade-out so the beep doesn't click
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) { /* audio is non-essential; fail silently */ }
}

// ---------- Local Storage: high score ----------
// High score = fewest attempts needed to win the current mode's range.
// Stored per-range so playing easy doesn't overwrite a hard-mode record.
function loadHighScore() {
  const storedMax = localStorage.getItem(MAX_KEY);
  const storedBest = localStorage.getItem(SCORE_KEY);
  if (storedMax && storedBest && Number(storedMax) === state.max) {
    highScoreEl.textContent = storedBest + ' attempts';
  } else {
    highScoreEl.textContent = '—';
  }
  hsModeEl.textContent = state.mode;
}

function saveHighScore(attempts) {
  localStorage.setItem(MAX_KEY, state.max);
  localStorage.setItem(SCORE_KEY, attempts);
  highScoreEl.textContent = attempts + ' attempts';
}

// ---------- Game setup ----------
function newGame() {
  // 1. Pick a fresh secret number within the current mode's range.
  // Math.random() returns [0, 1); multiply + 1 to get [1, max]; floor to int.
  state.secretNumber   = Math.floor(Math.random() * state.max) + 1;
  state.attempts       = 0;
  state.guesses        = [];
  state.gameOver       = false;

  // 2. Reset UI to its "fresh game" state.
  guessInput.disabled = false;
  submitBtn.disabled  = false;
  guessInput.value    = '';
  guessInput.max      = state.max;
  guessInput.min      = 1;
  maxAttemptsEl.textContent  = state.attemptsAllowed;
  remainingEl.textContent    = state.attemptsAllowed;
  statAttemptsEl.textContent = 0;
  attemptsEl.textContent     = 0;
  progressFill.style.width   = '0%';
  progressFill.className     = '';
  guessesListEl.innerHTML    = '<span class="empty">No guesses yet…</span>';
  playAgainBtn.classList.add('hidden');
  setMessage('Pick a number between 1 and ' + state.max + '!', 'info');
  loadHighScore();
  guessInput.focus();
}

// ---------- Submit handler ----------
function handleGuess() {
  if (state.gameOver) return;

  // --- Validate input ---
  const raw = guessInput.value.trim();
  if (raw === '')            return showError('Please enter a number.');
  const guess = Number(raw);
  if (!Number.isInteger(guess))
                            return showError('That\'s not a valid integer.');
  if (guess < 1 || guess > state.max)
                            return showError('Out of range! Enter 1–' + state.max + '.');
  // Reject duplicates — guessing the same number twice wastes an attempt.
  if (state.guesses.some((g) => g.value === guess))
                            return showError('You already tried ' + guess + '!');

  // --- Process the guess ---
  state.attempts++;
  let hint;
  if (guess === state.secretNumber) {
    hint = 'correct';
    onWin();
  } else {
    hint = guess > state.secretNumber ? 'high' : 'low';
    playSound(hint === 'high' ? 300 : 500, 0.08);    // different pitch for high vs low
  }

  state.guesses.push({ value: guess, hint });
  addGuessChip(guess, hint === 'correct' ? 'win' : hint);
  updateUI();

  // --- Check for out-of-attempts ---
  if (!state.gameOver && state.attempts >= state.attemptsAllowed) {
    onLose();
  }

  guessInput.value = '';
  guessInput.focus();
}

// Show a temporary error (shake + amber) without ending the game.
function showError(text) {
  setMessage(text, 'error');
  playSound(150, 0.1, 'square');
  // Restart the shake animation on each invalid attempt.
  messageEl.classList.remove('error');
  void messageEl.offsetWidth;
  messageEl.classList.add('error');
}

// ---------- Win / Lose ----------
function onWin() {
  state.gameOver = true;
  const tries = state.attempts;
  setMessage('🎉 Correct! You got it in ' + tries + ' attempt' +
             (tries === 1 ? '' : 's') + '!', 'win');
  // Cheerful ascending arpeggio
  [523, 659, 784, 1047].forEach((f, i) =>
    setTimeout(() => playSound(f, 0.12, 'triangle'), i * 100));
  launchConfetti();
  saveHighScore(tries);
  endGameUI();
}

function onLose() {
  state.gameOver = true;
  setMessage('💀 Game Over! The number was ' + state.secretNumber + '.', 'lose');
  playSound(200, 0.3, 'sawtooth');
  endGameUI();
}

// Shared cleanup when the round ends — disable input, show Play Again.
function endGameUI() {
  guessInput.disabled = true;
  submitBtn.disabled  = true;
  playAgainBtn.classList.remove('hidden');
}

// ---------- UI helpers ----------
function updateUI() {
  attemptsEl.textContent     = state.attempts;
  statAttemptsEl.textContent = state.attempts;
  remainingEl.textContent    = state.attemptsAllowed - state.attempts;

  // Progress bar fills as attempts are used up.
  const pct = (state.attempts / state.attemptsAllowed) * 100;
  progressFill.style.width = pct + '%';
  progressFill.className   = pct >= 80 ? 'danger' : pct >= 50 ? 'warning' : '';
}

function addGuessChip(value, hintClass) {
  // First guess replaces the "No guesses yet…" placeholder.
  const empty = guessesListEl.querySelector('.empty');
  if (empty) empty.remove();
  const chip = document.createElement('span');
  chip.className   = 'guess-chip ' + hintClass;
  chip.textContent = value;
  guessesListEl.appendChild(chip);
}

function setMessage(text, type) {
  messageEl.textContent = text;
  messageEl.className   = 'message ' + (type || '');
}

// ---------- Confetti ----------
// Spawns 80 small coloured squares that fall from the top of the viewport.
function launchConfetti() {
  const colours = ['#ff4757', '#00ff88', '#00ffcc', '#ffcc00', '#6c63ff', '#ff6bcb'];
  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left             = Math.random() * 100 + 'vw';
    piece.style.background       = colours[Math.floor(Math.random() * colours.length)];
    piece.style.animationDuration = (Math.random() * 2 + 2) + 's';
    piece.style.animationDelay    = Math.random() * 0.5 + 's';
    confettiLayer.appendChild(piece);
    // Auto-cleanup after the animation finishes (avoid memory leaks)
    setTimeout(() => piece.remove(), 4000);
  }
}

// ---------- Difficulty switching ----------
function setDifficulty(mode) {
  const cfg = DIFFICULTIES[mode];
  state.mode           = mode;
  state.max            = cfg.max;
  state.attemptsAllowed = cfg.attempts;
  // Update button styling
  diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.max == cfg.max));
  newGame();
}

// ---------- Event wiring ----------
submitBtn.addEventListener('click', handleGuess);
playAgainBtn.addEventListener('click', newGame);

// Keyboard: pressing Enter while focused on the input submits the guess.
guessInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleGuess();
});

// Difficulty buttons
diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.textContent.trim().split(/\s+/)[0].toLowerCase();
    // Easier: match by clicking position to keep things simple
    const max = Number(btn.dataset.max);
    const modeName = max === 50 ? 'easy' : max === 100 ? 'medium' : 'hard';
    setDifficulty(modeName);
  });
});

// ---------- Bootstrap ----------
setDifficulty('medium');   // start on Medium so first paint is meaningful