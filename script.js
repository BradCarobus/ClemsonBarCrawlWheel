'use strict';

// ============================================================
// FIREBASE SETUP  (required for real-time sync)
// ============================================================
// 1. Go to https://console.firebase.google.com
// 2. Create a new project  (or use an existing one)
// 3. Click "Add app" → choose Web (</>)
// 4. Go to Build → Realtime Database → Create database
//    → choose a region → Start in **test mode** → Done
// 5. Paste your config object below (replace every "YOUR_…")
// ============================================================
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDDI50GiT5dInZKyLQVB50AQVpHuQVy35E",
  authDomain: "clemsonbarcrawl.firebaseapp.com",
  databaseURL: "https://clemsonbarcrawl-default-rtdb.firebaseio.com",
  projectId: "clemsonbarcrawl",
  storageBucket: "clemsonbarcrawl.firebasestorage.app",
  messagingSenderId: "313967497721",
  appId: "1:313967497721:web:2f3b16573b30337877ed28",
  measurementId: "G-023M3W07QZ"
};

// ── Bars ────────────────────────────────────────────────────
const BARS = [
  "TD's",
  "ROAR",
  "Tiger Town Tavern",
  "Loose Change",
  "Backstreets",
  "Nick's Tavern",
  "Itsurwiener",
  "Study Hall",
  "356",
  "Charleston Sports Pub"
];

// Special messages shown when a bar is landed on
const BAR_TIPS = {
  "TD's":                 "The OG — welcome home 🏠",
  "ROAR":                 "Shots, shots, shots 🥃",
  "Tiger Town Tavern":    "Try our Rocket Fuels 🚀",
  "Loose Change":         "Kyle Watch me drink this Beer",
  "Backstreets":          "🕺",
  "Nick's Tavern":        "Cash only, don't forget 💵",
  "Itsurwiener":          "Home of the LITCHERS! 🌭",
  "Study Hall":           "Good Luck Soldier 🫡",
  "356":                  "Fancy tonight, huh? 🍸",
  "Charleston Sports Pub":"Dont get the chicken tenders 📺"
};

// Alternating Clemson purple / orange shades
const SLICE_COLORS = [
  "#522D80", "#F66733",
  "#3D1F6B", "#D4561A",
  "#6B3FA0", "#FF7A40",
  "#2A1545", "#C04B1A"
];

// ── App state ───────────────────────────────────────────────
let db            = null;
let roomCode      = null;
let isHost        = false;
let currentAngle  = 0;       // radians, cumulative rotation of the wheel
let isSpinning    = false;
let lastSpinTime  = null;    // prevents replaying the same spin
let spinRef       = null;    // Firebase ref currently being listened to
let visitedRef    = null;    // Firebase ref for visited bars
let visitedBars   = {};      // { barIndex: true } — synced via Firebase

// ── Firebase init ────────────────────────────────────────────
try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.database();
} catch (e) {
  showConfigError();
}

function showConfigError() {
  document.body.innerHTML = `
    <div style="padding:32px;max-width:380px;margin:auto;text-align:center;color:#fff">
      <div style="font-size:48px">🔧</div>
      <h2 style="color:#F66733;margin:12px 0">Firebase Setup Needed</h2>
      <p style="line-height:1.6;color:rgba(255,255,255,0.7)">
        Open <strong>script.js</strong> and replace
        <code style="background:rgba(255,255,255,0.1);padding:2px 6px;border-radius:4px">FIREBASE_CONFIG</code>
        with your own Firebase project config.<br><br>
        See the comments at the top of the file for step-by-step instructions.
      </p>
    </div>`;
}

// ── Screen helper ────────────────────────────────────────────
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ── Canvas / wheel drawing ───────────────────────────────────
let canvas, ctx;

function activeBars() {
  return BARS.filter((_, i) => !visitedBars[i]);
}

function initCanvas() {
  canvas = document.getElementById('wheel-canvas');
  // Leave room for topbar + pointer + result/button + chips + reset btn
  const size = Math.min(
    window.innerWidth  - 48,
    window.innerHeight - 340,
    340
  );
  canvas.width  = size;
  canvas.height = size;
  ctx = canvas.getContext('2d');
  drawWheel(currentAngle);
}

function drawWheel(angle) {
  if (!canvas || !ctx) return;

  const bars       = activeBars();
  const n          = bars.length;
  const r          = canvas.width / 2;
  const cx = r, cy = r;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (n === 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.font      = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No bars left!', cx, cy);
    return;
  }

  const slice = (2 * Math.PI) / n;

  for (let i = 0; i < n; i++) {
    const start = angle + i * slice - Math.PI / 2;
    const end   = start + slice;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r - 4, start, end);
    ctx.closePath();
    ctx.fillStyle   = SLICE_COLORS[i % SLICE_COLORS.length];
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth   = 1.5;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + slice / 2);
    ctx.textAlign   = 'right';
    ctx.fillStyle   = 'rgba(255,255,255,0.95)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur  = 4;
    const fontSize  = bars[i].length > 10 ? 11 : 13;
    ctx.font        = `bold ${fontSize}px -apple-system, 'Segoe UI', system-ui, sans-serif`;
    ctx.fillText(bars[i], r - 16, Math.round(fontSize / 2.5));
    ctx.restore();
  }

  const grad = ctx.createRadialGradient(cx - 4, cy - 6, 2, cx, cy, 26);
  grad.addColorStop(0, '#9060d0');
  grad.addColorStop(1, '#2a1545');
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, 2 * Math.PI);
  ctx.fillStyle   = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth   = 2;
  ctx.stroke();
}

// Returns the bar name currently at the top pointer for a given wheel angle.
function barAtAngle(angle) {
  const bars  = activeBars();
  if (bars.length === 0) return null;
  const n     = bars.length;
  const slice = (2 * Math.PI) / n;
  const norm  = ((-angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return bars[Math.floor(norm / slice) % n];
}

// ── Visited bar helpers ──────────────────────────────────────
function updateSpinState() {
  const allDone = activeBars().length === 0;
  document.getElementById('all-visited-msg').classList.toggle('hidden', !allDone);
  if (isHost) {
    document.getElementById('btn-spin').classList.toggle('hidden', allDone || isSpinning);
  }
}

function markVisited(barName) {
  const idx = BARS.indexOf(barName);
  if (idx === -1 || !db || !roomCode) return;
  db.ref(`rooms/${roomCode}/visited/${idx}`).set(true);
}

// ── Spin animation ───────────────────────────────────────────
function handleSpinData(data) {
  if (!data) return;
  if (data.startTime === lastSpinTime) return; // already handled
  lastSpinTime = data.startTime;

  const { startAngle, totalRotation, duration, startTime, result } = data;
  const elapsed = Date.now() - startTime;

  // Hide spin button and previous result while spinning
  document.getElementById('btn-spin').classList.add('hidden');
  document.getElementById('result-card').classList.add('hidden');
  document.getElementById('guest-msg').classList.remove('hidden');

  // Late joiner: spin already finished — jump straight to final state
  if (elapsed >= duration) {
    currentAngle = startAngle + totalRotation;
    drawWheel(currentAngle);
    revealResult(result);
    return;
  }

  isSpinning = true;

  function frame() {
    const t      = Math.min((Date.now() - startTime) / duration, 1);
    const eased  = 1 - Math.pow(1 - t, 4); // ease-out quartic
    currentAngle = startAngle + totalRotation * eased;
    drawWheel(currentAngle);

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      isSpinning   = false;
      currentAngle = startAngle + totalRotation;
      drawWheel(currentAngle);
      revealResult(result);
    }
  }

  requestAnimationFrame(frame);
}

function revealResult(bar) {
  document.getElementById('guest-msg').classList.add('hidden');
  document.getElementById('result-name').textContent = bar;

  const tipEl = document.getElementById('result-tip');
  const tip   = BAR_TIPS[bar];
  if (tip) {
    tipEl.textContent = tip;
    tipEl.classList.remove('hidden');
  } else {
    tipEl.classList.add('hidden');
  }

  document.getElementById('result-card').classList.remove('hidden');
  if (isHost) {
    document.getElementById('btn-spin-again').classList.remove('hidden');
    markVisited(bar);
  }
}

// ── Room management ──────────────────────────────────────────
function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no O/0/I/1 to avoid confusion
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function startGroup() {
  if (!db) return;
  roomCode = genCode();
  isHost   = true;
  db.ref(`rooms/${roomCode}`).set({ created: Date.now() });
  document.getElementById('code-display').textContent = roomCode;
  show('screen-invite');
}

async function joinGroup() {
  if (!db) return;
  const code = document.getElementById('join-input').value.trim().toUpperCase();
  if (code.length < 4) return;

  const snap = await db.ref(`rooms/${code}`).once('value');
  if (!snap.exists()) {
    document.getElementById('join-error').classList.remove('hidden');
    return;
  }

  roomCode = code;
  isHost   = false;
  enterWheelScreen();
}

function enterWheelScreen() {
  localStorage.setItem('clemson_bcw', JSON.stringify({ roomCode, isHost }));

  show('screen-wheel');
  initCanvas();

  document.getElementById('room-pill').textContent = `Room: ${roomCode}`;

  if (isHost) {
    document.getElementById('btn-spin').classList.remove('hidden');
    document.getElementById('guest-msg').classList.add('hidden');
  } else {
    document.getElementById('btn-spin').classList.add('hidden');
    document.getElementById('guest-msg').classList.remove('hidden');
  }

  // Detach any previous listeners before re-attaching
  if (spinRef)    spinRef.off('value');
  if (visitedRef) visitedRef.off('value');

  spinRef = db.ref(`rooms/${roomCode}/spin`);
  spinRef.on('value', snap => handleSpinData(snap.val()));

  visitedRef = db.ref(`rooms/${roomCode}/visited`);
  visitedRef.on('value', snap => {
    visitedBars = snap.val() || {};
    updateSpinState();
    drawWheel(currentAngle);
  });
}

function doSpin() {
  if (isSpinning || !isHost || !db) return;
  if (activeBars().length === 0) return;

  const totalRotation = (5 + Math.random() * 4) * 2 * Math.PI; // 5–9 full rotations
  const duration      = 4500 + Math.random() * 1500;            // 4.5 – 6 s
  const finalAngle    = currentAngle + totalRotation;
  const result        = barAtAngle(finalAngle);

  db.ref(`rooms/${roomCode}/spin`).set({
    startAngle: currentAngle,
    totalRotation,
    duration,
    startTime: Date.now(),
    result
  });
}

function leaveRoom() {
  if (spinRef)    { spinRef.off('value');    spinRef    = null; }
  if (visitedRef) { visitedRef.off('value'); visitedRef = null; }
  localStorage.removeItem('clemson_bcw');
  roomCode     = null;
  isHost       = false;
  currentAngle = 0;
  lastSpinTime = null;
  isSpinning   = false;
  visitedBars  = {};
  document.getElementById('join-input').value = '';
  document.getElementById('join-error').classList.add('hidden');
  document.getElementById('all-visited-msg').classList.add('hidden');
  show('screen-home');
}

// ── Event listeners ──────────────────────────────────────────
document.getElementById('btn-start-group').addEventListener('click', startGroup);

document.getElementById('btn-join-group').addEventListener('click', () => show('screen-join'));

document.getElementById('btn-go-wheel').addEventListener('click', enterWheelScreen);

document.getElementById('btn-invite-back').addEventListener('click', () => {
  roomCode = null; isHost = false;
  show('screen-home');
});

document.getElementById('btn-join-back').addEventListener('click', () => show('screen-home'));

document.getElementById('btn-join-submit').addEventListener('click', joinGroup);

document.getElementById('join-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') joinGroup();
  document.getElementById('join-error').classList.add('hidden');
});

document.getElementById('btn-spin').addEventListener('click', doSpin);

document.getElementById('btn-spin-again').addEventListener('click', () => {
  document.getElementById('result-card').classList.add('hidden');
  document.getElementById('btn-spin-again').classList.add('hidden');
  document.getElementById('btn-spin').classList.remove('hidden');
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (!db || !roomCode) return;
  db.ref(`rooms/${roomCode}/visited`).remove();
  currentAngle = 0;
  drawWheel(0);
});

document.getElementById('btn-leave').addEventListener('click', leaveRoom);

window.addEventListener('resize', () => {
  if (document.getElementById('screen-wheel').classList.contains('active')) {
    initCanvas();
  }
});

// ── Auto-reconnect after page refresh ────────────────────────
(async () => {
  if (!db) return;
  const saved = JSON.parse(localStorage.getItem('clemson_bcw') || 'null');
  if (!saved?.roomCode) return;
  const snap = await db.ref(`rooms/${saved.roomCode}`).once('value');
  if (snap.exists()) {
    roomCode = saved.roomCode;
    isHost   = saved.isHost || false;
    enterWheelScreen();
  } else {
    localStorage.removeItem('clemson_bcw');
  }
})();
