// ⚠️ วาง Web App URL จาก Google Apps Script (ที่ลงท้ายด้วย /exec) ตรงนี้
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbytKXycoo9s3iPyRL4aSi_fLdKQLtpdPROW0rg4Fp9WQmyTR9H5U4eCtTHNMg24Sn7Dmg/exec';

const MAX_PER_TREE = 50;
const LOGO_URL = 'https://i.postimg.cc/GhpDdJ81/Sriwilai-logo-No-BG.png';

let isTvMode = false;
let tvWishInterval = null;
let tvRefreshInterval = null;

let mainScene, mainCamera, mainRenderer, mainControls;
let prevScene, prevCamera, prevRenderer, prevControls, previewMeshGroup;
let snowSystem;
let fairyLights = [];
let ornamentMeshes = [];
let allOrnaments = [];
let currentTreeIndex = 0;
let currentRole = 'staff';
let isAutoRotate = true;
let currentWishId = null;
let currentWishObj = null;

let adminSession = { loggedIn: false, username: '', password: '', adminName: '' };
let adminOrnaments = [];

const BASE_COLORS = [
  '#d90429', '#ef476f', '#f77f00', '#ffd166',
  '#06d6a0', '#118ab2', '#3a86ff', '#8338ec',
  '#ff99c8', '#ffffff', '#c0c0c0', '#2b2d42'
];
const PATTERN_COLORS = ['#ffffff', '#ffd166', '#e63946', '#06d6a0', '#118ab2', '#3a86ff', '#ff99c8', '#1d1d1d'];
const BRUSH_COLORS = ['#ffffff', '#ffd166', '#06d6a0', '#118ab2', '#ef476f', '#1d1d1d'];

const LUCKY_QUOTES = [
  'ขอให้ปี 2570 เป็นปีที่สุขภาพแข็งแรงทั้งกายและใจ ยิ้มกว้างๆ ในทุกวันทำงานนะครับ ✨',
  'ขอให้ความเหน็ดเหนื่อยในปีที่ผ่านมา แปรเปลี่ยนเป็นความสำเร็จและรอยยิ้มในปี 2570 ครับ 🎄',
  'ขอให้ปีใหม่นี้มีแต่เรื่องราวดีๆ คนรอบข้างน่ารัก และงานราบรื่นทุกประการครับ 💛',
  'ขออำนาจสิ่งศักดิ์สิทธิ์คุ้มครองให้แคล้วคลาดปลอดภัย โชคดี มีความสุขตลอดปี 2570 ครับ 🌟',
  'ขอบคุณที่เป็นพลังสำคัญของ รพ.ศรีวิไล ขอให้ปี 2570 เต็มไปด้วยความสุขและสมหวังทุกประการครับ 🏥❤️',
  'ขอให้ปีใหม่ 2570 นำพาโอกาสดีๆ สุขภาพดีๆ และความอบอุ่นมาสู่คุณและครอบครัวครับ 🎁'
];

let currentDesign = {
  shape: 'bauble',
  material: 'glossy',
  pattern: 'solid',
  color: '#d90429',
  patternColor: '#ffffff',
  frontText: ''
};

const SHARED_GEO = {};
const TEXTURE_CACHE = {};
let textPreviewTimer = null;

let paintCanvas, paintCtx, isPainting = false, brushColor = '#ffffff';

const SHAPE_LABELS = {
  bauble: '🔴 ลูกบอลคริสต์มาส', heart: '💖 หัวใจ', star: '⭐ ดาว 5 แฉก', candycane: '🍬 ไม้เท้าแคนดี้',
  diamond: '💎 คริสตัลเพชร', snowglobe: '🔮 ลูกแก้วหิมะ', gift: '🎁 กล่องของขวัญ', bell: '🔔 กระดิ่งทอง',
  snowman: '⛄ ตุ๊กตาหิมะ', santahat: '🎅 หมวกซานต้า', snowflake: '❄️ เกล็ดหิมะ 3 มิติ', wreath: '🎀 พวงมาลัยคริสต์มาส',
  stocking: '🧦 ถุงเท้าซานต้า', minitree: '🎄 ต้นสนจิ๋ว', moon: '🌙 พระจันทร์เสี้ยว', hospital: '🏥 สัญลักษณ์ รพ.ศรีวิไล'
};

// ฟังก์ชันกลางสำหรับเรียก Google Apps Script API
async function callGasApi(action, params) {
  if (!GAS_API_URL || GAS_API_URL.indexOf('http') !== 0) {
    throw new Error('ยังไม่ได้ตั้งค่า GAS_API_URL ในไฟล์ script.js');
  }
  const res = await fetch(GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action: action }, params || {}))
  });
  if (!res.ok) throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ' + res.status + ')');
  return await res.json();
}

function safeGetStorage(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function safeSetStorage(key, val) { try { localStorage.setItem(key, val); } catch (e) {} }

window.addEventListener('DOMContentLoaded', function() {
  const loadingText = document.getElementById('loading-text');
  try {
    if (typeof THREE === 'undefined' || typeof THREE.OrbitControls === 'undefined') {
      throw new Error('ไม่สามารถโหลดไฟล์ 3 มิติ (Three.js) ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
    }
    initCountdown();
    initMainTreeScene();
    initDesignerUI();
    initPaintCanvas();
    loadOrnamentsFromSheet();
  } catch (err) {
    console.error(err);
    if (loadingText) {
      loadingText.style.color = '#ff6b6b';
      loadingText.textContent = 'เกิดข้อผิดพลาด: ' + err.message;
    }
  }
});

// ==========================================
// 0. นับถอยหลังปีใหม่ 2570 & โหมดจอทีวี
// ==========================================
function initCountdown() {
  const el = document.getElementById('countdown-pill');
  const target = new Date('2027-01-01T00:00:00+07:00').getTime();
  function update() {
    const diff = target - Date.now();
    if (diff <= 0) { el.textContent = '🎉 สวัสดีปีใหม่ 2570 รพ.ศรีวิไล!'; return; }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    el.textContent = '⏳ อีก ' + d + ' วัน ' + h + ' ชม. ' + m + ' นาที สู่วันขึ้นปีใหม่ 2570';
  }
  update();
  setInterval(update, 30000);
}

function toggleTvMode(enable) {
  isTvMode = Boolean(enable);
  const qrBox = document.getElementById('tv-qr-box');
  const qrImg = document.getElementById('tv-qr-img');

  clearInterval(tvWishInterval);
  clearInterval(tvRefreshInterval);
  tvWishInterval = null;
  tvRefreshInterval = null;

  if (isTvMode) {
    closeDesigner(); closeSearchModal(); closeHelpModal();
    closeAdminLogin(); closeAdminPanel(); closeLuckyModal(); closeCardThemeModal();

    const musicPanel = document.getElementById('music-panel');
    if (musicPanel && !musicPanel.classList.contains('hidden')) {
      if (isYouTubePlaying) musicPanel.classList.add('minimized');
      else musicPanel.classList.add('hidden');
    }

    document.body.classList.add('tv-mode');
    const shareUrl = window.location.href.split('?')[0];
    if (qrImg && shareUrl) {
      qrImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=' + encodeURIComponent(shareUrl);
      qrBox.classList.remove('hidden');
    }
    if (mainControls) { mainControls.autoRotate = true; mainControls.autoRotateSpeed = 0.45; }
    if (document.documentElement.requestFullscreen) {
      try { document.documentElement.requestFullscreen(); } catch (e) {}
    }
    if (allOrnaments.length > 0) randomWish();
    tvWishInterval = setInterval(function() { if (allOrnaments.length > 0) randomWish(); }, 9000);
    tvRefreshInterval = setInterval(function() { loadOrnamentsFromSheet(true); }, 120000);
  } else {
    document.body.classList.remove('tv-mode');
    if (qrBox) qrBox.classList.add('hidden');
    if (mainControls) { mainControls.autoRotate = isAutoRotate; mainControls.autoRotateSpeed = 0.6; }
    if (document.fullscreenElement && document.exitFullscreen) {
      try { document.exitFullscreen(); } catch (e) {}
    }
    renderTreeSwitcher();
  }
}

// ==========================================
// 1. ระบบเพลงคริสต์มาส (กล่องดนตรี + YouTube)
// ==========================================
let audioCtx = null, isMusicPlaying = false, isYouTubePlaying = false, musicTimer = null, noteIndex = 0;
const XMAS_MELODY = [
  [659.25, 0.3], [659.25, 0.3], [659.25, 0.6], [659.25, 0.3], [659.25, 0.3], [659.25, 0.6],
  [659.25, 0.3], [783.99, 0.3], [523.25, 0.45], [587.33, 0.15], [659.25, 1.0],
  [698.46, 0.3], [698.46, 0.3], [698.46, 0.45], [698.46, 0.15],
  [698.46, 0.3], [659.25, 0.3], [659.25, 0.3], [659.25, 0.15], [659.25, 0.15],
  [659.25, 0.3], [587.33, 0.3], [587.33, 0.3], [659.25, 0.3], [587.33, 0.6], [783.99, 0.8],
  [392.00, 0.35], [523.25, 0.35], [523.25, 0.18], [587.33, 0.18], [523.25, 0.18], [493.88, 0.18],
  [440.00, 0.35], [440.00, 0.35], [440.00, 0.35],
  [587.33, 0.35], [587.33, 0.18], [659.25, 0.18], [587.33, 0.18], [523.25, 0.18],
  [493.88, 0.35], [392.00, 0.35], [392.00, 0.35],
  [659.25, 0.35], [659.25, 0.18], [698.46, 0.18], [659.25, 0.18], [587.33, 0.18],
  [523.25, 0.35], [440.00, 0.35], [392.00, 0.18], [392.00, 0.18],
  [440.00, 0.35], [587.33, 0.35], [493.88, 0.35], [523.25, 1.0]
];

function toggleMusicPanel() {
  const panel = document.getElementById('music-panel');
  if (!panel) return;
  if (panel.classList.contains('hidden')) panel.classList.remove('hidden', 'minimized');
  else if (panel.classList.contains('minimized')) panel.classList.remove('minimized');
  else {
    if (isYouTubePlaying) panel.classList.add('minimized');
    else panel.classList.add('hidden');
  }
}

function setMusicActiveOption(btnId, isPlaying) {
  document.querySelectorAll('.music-opt').forEach(function(b) { b.classList.remove('active'); });
  const target = btnId ? document.getElementById(btnId) : null;
  if (target) target.classList.add('active');
  const mainBtn = document.getElementById('btn-music');
  if (mainBtn) {
    mainBtn.textContent = isPlaying ? '🎶' : '🎵';
    mainBtn.classList.toggle('music-on', isPlaying);
  }
}

function stopAllMusic() {
  isMusicPlaying = false; isYouTubePlaying = false; clearTimeout(musicTimer);
  const iframe = document.getElementById('yt-iframe'), wrap = document.getElementById('yt-player-wrap');
  if (iframe) iframe.src = '';
  if (wrap) wrap.classList.add('hidden');
  setMusicActiveOption('opt-music-off', false);
}

function playMusicBox() {
  stopAllMusic();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  isMusicPlaying = true;
  setMusicActiveOption('opt-music-box', true);
  playNextNote();
}

function playNextNote() {
  if (!isMusicPlaying || !audioCtx) return;
  const pair = XMAS_MELODY[noteIndex];
  noteIndex = (noteIndex + 1) % XMAS_MELODY.length;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = 'sine'; osc.frequency.setValueAtTime(pair[0], now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + pair[1] + 0.35);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(now); osc.stop(now + pair[1] + 0.4);
  musicTimer = setTimeout(playNextNote, pair[1] * 1000);
}

function extractYouTubeId(input) {
  const str = String(input || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
  const match = str.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function playYouTubeById(videoId, activeBtnId) {
  stopAllMusic();
  const iframe = document.getElementById('yt-iframe'), wrap = document.getElementById('yt-player-wrap');
  if (!iframe || !wrap) return;
  iframe.src = 'https://www.youtube.com/embed/' + videoId + '?autoplay=1&loop=1&playlist=' + videoId + '&rel=0';
  wrap.classList.remove('hidden');
  isYouTubePlaying = true;
  setMusicActiveOption(activeBtnId || null, true);
}

function playCustomYouTube() {
  const inputEl = document.getElementById('yt-url-input');
  const videoId = extractYouTubeId(inputEl ? inputEl.value : '');
  if (!videoId) { alert('ลิงก์ YouTube ไม่ถูกต้อง กรุณาวางลิงก์เต็ม เช่น https://youtu.be/...'); return; }
  playYouTubeById(videoId, null);
}

// ==========================================
// 2. ฉากต้นคริสต์มาส 3 มิติ
// ==========================================
function initMainTreeScene() {
  const container = document.getElementById('tree-canvas-container');
  mainScene = new THREE.Scene();
  mainScene.fog = new THREE.FogExp2(0x07131d, 0.022);

  const isMobile = window.innerWidth < 640;
  mainCamera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  mainCamera.position.set(0, 4.5, isMobile ? 16.5 : 13.5);

  mainRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  mainRenderer.setSize(window.innerWidth, window.innerHeight);
  mainRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  container.appendChild(mainRenderer.domElement);

  mainControls = new THREE.OrbitControls(mainCamera, mainRenderer.domElement);
  mainControls.enableDamping = true; mainControls.dampingFactor = 0.06;
  mainControls.target.set(0, 3.8, 0);
  mainControls.minDistance = 5; mainControls.maxDistance = 24;
  mainControls.maxPolarAngle = Math.PI / 2 + 0.05;
  mainControls.autoRotate = true; mainControls.autoRotateSpeed = 0.6;

  mainScene.add(new THREE.AmbientLight(0xffffff, 0.68));
  const dirLight = new THREE.DirectionalLight(0xfff5e4, 1.1); dirLight.position.set(8, 14, 10); mainScene.add(dirLight);
  const warmLight = new THREE.PointLight(0xffb703, 1.4, 25); warmLight.position.set(0, 6, 4); mainScene.add(warmLight);

  buildChristmasTree();
  buildGiftsUnderTree();
  buildSnowParticles();
  setupRaycaster(container);

  window.addEventListener('resize', function() {
    mainCamera.aspect = window.innerWidth / window.innerHeight;
    mainCamera.updateProjectionMatrix();
    mainRenderer.setSize(window.innerWidth, window.innerHeight);
  });
  animateMain();
}

function buildChristmasTree() {
  const treeGroup = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.2, 16), new THREE.MeshStandardMaterial({ color: 0x4a2c1d, roughness: 0.9 }));
  trunk.position.y = 0.8; treeGroup.add(trunk);

  const snowFloor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ color: 0xe8f1f8, roughness: 0.85 }));
  snowFloor.rotation.x = -Math.PI / 2; treeGroup.add(snowFloor);

  [
    { r: 3.4, h: 2.6, y: 2.3, col: 0x0f3d2e }, { r: 2.9, h: 2.4, y: 3.5, col: 0x134e3a },
    { r: 2.4, h: 2.2, y: 4.6, col: 0x175e45 }, { r: 1.9, h: 2.0, y: 5.6, col: 0x1b6e50 },
    { r: 1.4, h: 1.8, y: 6.5, col: 0x207d5b }, { r: 0.9, h: 1.5, y: 7.3, col: 0x258c66 }
  ].forEach(function(l) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 24), new THREE.MeshStandardMaterial({ color: l.col, roughness: 0.8, flatShading: true }));
    cone.position.y = l.y; treeGroup.add(cone);
  });

  const topper = new THREE.Mesh(createStar3DGeometry(0.55), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa00, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.2 }));
  topper.position.set(0, 8.25, 0); treeGroup.add(topper);

  const lightColors = [0xffd166, 0xff595e, 0x8ac926, 0x1982c4, 0xffffff];
  const bulbGeo = new THREE.SphereGeometry(0.065, 8, 8);
  for (let i = 0; i < 85; i++) {
    const t = i / 85, y = 1.4 + t * 6.3, radius = (1 - t) * 3.15 + 0.28, angle = t * Math.PI * 14;
    const bulb = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: lightColors[i % lightColors.length] }));
    bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    bulb.userData.phase = Math.random() * Math.PI * 2;
    treeGroup.add(bulb); fairyLights.push(bulb);
  }
  mainScene.add(treeGroup);
}

function createGiftMesh(boxColor, ribbonColor) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(getSharedGeo('gift_box', function() { return new THREE.BoxGeometry(0.9, 0.9, 0.9); }), new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.4 })));
  const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.25, metalness: 0.4 });
  g.add(
    new THREE.Mesh(getSharedGeo('gift_r1', function() { return new THREE.BoxGeometry(0.94, 0.94, 0.16); }), ribMat),
    new THREE.Mesh(getSharedGeo('gift_r2', function() { return new THREE.BoxGeometry(0.16, 0.94, 0.94); }), ribMat)
  );
  return g;
}

function buildGiftsUnderTree() {
  [
    { x: 1.9, z: 1.6, s: 0.9, col: 0xe63946, rib: 0xffd166 },
    { x: -2.1, z: 1.4, s: 1.05, col: 0x118ab2, rib: 0xffffff },
    { x: 0.6, z: 2.3, s: 0.75, col: 0x06d6a0, rib: 0xe63946 },
    { x: -1.4, z: -1.9, s: 0.95, col: 0x8338ec, rib: 0xffd166 },
    { x: 2.2, z: -1.3, s: 0.85, col: 0xf77f00, rib: 0xffffff }
  ].forEach(function(g) {
    const box = createGiftMesh(g.col, g.rib);
    box.scale.setScalar(g.s); box.position.set(g.x, g.s * 0.5, g.z); box.rotation.y = Math.random() * Math.PI;
    mainScene.add(box);
  });
}

function buildSnowParticles() {
  const count = window.innerWidth < 640 ? 220 : 380;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i += 3) {
    pos[i] = (Math.random() - 0.5) * 30; pos[i + 1] = Math.random() * 18; pos[i + 2] = (Math.random() - 0.5) * 30;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowSystem = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.8 }));
  mainScene.add(snowSystem);
}

function animateMain() {
  requestAnimationFrame(animateMain);
  const time = Date.now() * 0.003;
  if (snowSystem) {
    const pos = snowSystem.geometry.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) { pos[i] -= 0.025; if (pos[i] < 0) pos[i] = 18; }
    snowSystem.geometry.attributes.position.needsUpdate = true;
  }
  fairyLights.forEach(function(b) { b.scale.setScalar(0.75 + 0.45 * Math.sin(time * 1.8 + b.userData.phase)); });
  ornamentMeshes.forEach(function(m, idx) {
    if (m.userData.popProgress !== undefined && m.userData.popProgress < 1) {
      m.userData.popProgress = Math.min(1, m.userData.popProgress + 0.035);
      const p = m.userData.popProgress;
      const bounce = p < 0.7 ? (p / 0.7) * 1.25 : 1.25 - ((p - 0.7) / 0.3) * 0.43;
      m.scale.setScalar(bounce); m.rotation.y += 0.18 * (1 - p);
    } else {
      m.rotation.y += 0.006;
    }
    m.rotation.z = Math.sin(time + idx) * 0.05;
  });
  mainControls.update();
  mainRenderer.render(mainScene, mainCamera);
}

function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ffffff', '#f77f00'];
  const particles = [];
  for (let i = 0; i < 95; i++) {
    particles.push({
      x: canvas.width / 2, y: canvas.height * 0.45,
      vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.75) * 14,
      size: 5 + Math.random() * 6, color: colors[i % colors.length],
      rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 0.25, life: 1
    });
  }
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life <= 0) continue;
      alive = true; p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.rot += p.vrot; p.life -= 0.015;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.restore();
    }
    if (alive) requestAnimationFrame(step); else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  step();
}

// ==========================================
// 3. ระบบแบ่งต้นคริสต์มาส & โมเดล 16 รูปทรง
// ==========================================
function disposeMaterialOnly(obj) {
  if (!obj) return;
  obj.traverse(function(child) {
    if (child.isMesh && child.material) {
      if (Array.isArray(child.material)) child.material.forEach(function(m) { m.dispose(); });
      else child.material.dispose();
    }
  });
}

function renderTreeSwitcher() {
  const totalTrees = Math.max(1, Math.ceil(allOrnaments.length / MAX_PER_TREE));
  const el = document.getElementById('tree-switcher');
  if (!el || isTvMode) return;
  if (totalTrees <= 1) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden'); el.innerHTML = '';
  for (let i = 0; i < totalTrees; i++) {
    (function(treeNumber) {
      const start = treeNumber * MAX_PER_TREE + 1;
      const end = Math.min((treeNumber + 1) * MAX_PER_TREE, allOrnaments.length);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tree-tab' + (treeNumber === currentTreeIndex ? ' active' : '');
      btn.textContent = '🎄 ต้นที่ ' + (treeNumber + 1) + ' (' + start + '-' + end + ')';
      btn.onclick = function() { switchTree(treeNumber); };
      el.appendChild(btn);
    })(i);
  }
}

function switchTree(treeIdx) {
  currentTreeIndex = treeIdx;
  ornamentMeshes.forEach(function(m) { disposeMaterialOnly(m); mainScene.remove(m); });
  ornamentMeshes = [];
  const start = treeIdx * MAX_PER_TREE;
  allOrnaments.slice(start, start + MAX_PER_TREE).forEach(function(item, localIdx) { placeOrnamentOnTree(item, localIdx, false); });
  renderTreeSwitcher();
}

function getSharedGeo(key, factoryFn) {
  if (!SHARED_GEO[key]) SHARED_GEO[key] = factoryFn();
  return SHARED_GEO[key];
}

function getFinishProps(matType) {
  if (matType === 'matte') return { roughness: 0.88, metalness: 0.04, transparent: false, opacity: 1 };
  if (matType === 'metallic') return { roughness: 0.2, metalness: 0.88, transparent: false, opacity: 1 };
  if (matType === 'glass') return { roughness: 0.06, metalness: 0.12, transparent: true, opacity: 0.68 };
  return { roughness: 0.15, metalness: 0.22, transparent: false, opacity: 1 };
}

function makeFinishMat(colorHex, matType, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({ color: colorHex }, getFinishProps(matType), extra || {}));
}

function createOrnament3D(config, drawingData) {
  const group = new THREE.Group();
  const shape = config.shape || 'bauble', color = config.color || '#d90429';
  const matType = config.material || 'glossy', pattern = config.pattern || 'solid';
  const patternColor = config.patternColor || '#ffffff', frontText = config.frontText || '';

  const texture = generateOrnamentTexture(color, pattern, patternColor, frontText, drawingData);
  const material = makeFinishMat(0xffffff, matType, { map: texture });

  let mainMesh = null;
  if (shape === 'bauble') mainMesh = new THREE.Mesh(getSharedGeo('bauble', function() { return new THREE.SphereGeometry(0.42, 22, 22); }), material);
  else if (shape === 'heart') { mainMesh = new THREE.Mesh(getSharedGeo('heart', createHeartGeometry), material); mainMesh.scale.setScalar(0.45); mainMesh.position.y = -0.15; }
  else if (shape === 'star') mainMesh = new THREE.Mesh(getSharedGeo('star', function() { return createStar3DGeometry(0.48); }), material);
  else if (shape === 'candycane') mainMesh = createCandyCaneMesh(material);
  else if (shape === 'diamond') { mainMesh = new THREE.Mesh(getSharedGeo('diamond', function() { return new THREE.OctahedronGeometry(0.45, 0); }), material); mainMesh.scale.set(0.85, 1.25, 0.85); }
  else if (shape === 'snowglobe') mainMesh = createSnowGlobeMesh(material, matType);
  else if (shape === 'gift') { mainMesh = createGiftMeshWithMat(material, patternColor, matType); mainMesh.scale.setScalar(0.62); }
  else if (shape === 'bell') mainMesh = createBellMesh(material, matType);
  else if (shape === 'snowman') mainMesh = createSnowmanMesh(material, matType);
  else if (shape === 'santahat') mainMesh = createSantaHatMesh(material, matType);
  else if (shape === 'snowflake') mainMesh = createSnowflakeMesh(material);
  else if (shape === 'wreath') mainMesh = createWreathMesh(material, matType);
  else if (shape === 'stocking') mainMesh = createStockingMesh(material, matType);
  else if (shape === 'minitree') mainMesh = createMiniTreeMesh(material, patternColor, matType);
  else if (shape === 'moon') { mainMesh = new THREE.Mesh(getSharedGeo('moon', createMoonGeometry), material); mainMesh.scale.setScalar(0.48); }
  else if (shape === 'hospital') mainMesh = createHospitalCrossMesh(material, matType);

  if (mainMesh) group.add(mainMesh);
  if (shape !== 'snowglobe') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.85, roughness: 0.25 });
    const cap = new THREE.Mesh(getSharedGeo('cap', function() { return new THREE.CylinderGeometry(0.09, 0.11, 0.14, 14); }), capMat); cap.position.y = 0.46; group.add(cap);
    const ring = new THREE.Mesh(getSharedGeo('ring', function() { return new THREE.TorusGeometry(0.07, 0.018, 8, 16); }), capMat); ring.position.y = 0.56; group.add(ring);
  }
  return group;
}

function generateOrnamentTexture(baseColor, pattern, patternColor, frontText, drawingData) {
  const isPaint = pattern === 'paint' && drawingData;
  const cacheKey = isPaint ? null : [baseColor, pattern, patternColor, frontText].join('|');
  if (cacheKey && TEXTURE_CACHE[cacheKey]) return TEXTURE_CACHE[cacheKey];

  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor; ctx.fillRect(0, 0, 256, 128);

  const pCol = patternColor || '#ffffff';
  if (pattern === 'stripes') {
    ctx.fillStyle = pCol; ctx.globalAlpha = 0.72;
    for (let x = -128; x < 384; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 10, 0); ctx.lineTo(x + 70, 128); ctx.lineTo(x + 60, 128); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'dots') {
    ctx.fillStyle = pCol; ctx.globalAlpha = 0.82;
    for (let y = 16; y < 128; y += 26)
      for (let x = 16; x < 256; x += 26) { ctx.beginPath(); ctx.arc(x + ((y / 26) % 2) * 12, y, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  } else if (pattern === 'snow') {
    ctx.fillStyle = pCol; ctx.font = '18px sans-serif';
    for (let i = 0; i < 16; i++) ctx.fillText('\u2744', (i * 47) % 240, ((i * 31) % 100) + 20);
  } else if (pattern === 'plaid') {
    ctx.fillStyle = pCol; ctx.globalAlpha = 0.42;
    for (let x = 0; x < 256; x += 32) ctx.fillRect(x, 0, 10, 128);
    for (let y = 0; y < 128; y += 32) ctx.fillRect(0, y, 256, 10);
    ctx.globalAlpha = 0.78;
    for (let x = 16; x < 256; x += 32) ctx.fillRect(x, 0, 3, 128);
    ctx.globalAlpha = 1;
  } else if (pattern === 'stars') {
    ctx.fillStyle = pCol; ctx.font = '16px sans-serif';
    for (let i = 0; i < 18; i++) ctx.fillText('\u2605', (i * 41) % 240, ((i * 29) % 105) + 18);
  } else if (pattern === 'glitter') {
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : pCol; ctx.globalAlpha = 0.85;
      ctx.fillRect((i * 73) % 256, (i * 43) % 128, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  if (isPaint) {
    const img = new Image();
    img.onload = function() { ctx.drawImage(img, 0, 0, 256, 128); drawTextOverlay(ctx, frontText); texture.needsUpdate = true; };
    img.src = drawingData;
  } else {
    drawTextOverlay(ctx, frontText);
    TEXTURE_CACHE[cacheKey] = texture;
  }
  return texture;
}

function drawTextOverlay(ctx, text) {
  if (!text) return;
  ctx.save(); ctx.font = 'bold 22px Prompt, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.strokeText(text, 128, 66);
  ctx.fillStyle = '#ffffff'; ctx.fillText(text, 128, 66); ctx.restore();
}

function createHeartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.35); s.bezierCurveTo(0, 0.7, -0.7, 0.9, -0.9, 0.35); s.bezierCurveTo(-1.1, -0.25, -0.35, -0.75, 0, -1.0);
  s.bezierCurveTo(0.35, -0.75, 1.1, -0.25, 0.9, 0.35); s.bezierCurveTo(0.7, 0.9, 0, 0.7, 0, 0.35);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 4 });
  geo.center(); return geo;
}
function createStar3DGeometry(radius) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45, a = (i * Math.PI) / 5 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 2 });
  geo.center(); return geo;
}
function createMoonGeometry() {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.85, -Math.PI * 0.65, Math.PI * 0.65, false); s.absarc(0.32, 0, 0.68, Math.PI * 0.55, -Math.PI * 0.55, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 3 });
  geo.center(); return geo;
}
function createCandyCaneMesh(mat) {
  const geo = getSharedGeo('candycane', function() {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.42, 0), new THREE.Vector3(0, 0.18, 0), new THREE.Vector3(0.06, 0.34, 0), new THREE.Vector3(0.22, 0.35, 0), new THREE.Vector3(0.30, 0.20, 0)]);
    return new THREE.TubeGeometry(curve, 24, 0.09, 10, false);
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.x = -0.1; return mesh;
}
function createSnowGlobeMesh(baseMat, matType) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(getSharedGeo('sg_glass', function() { return new THREE.SphereGeometry(0.4, 20, 20); }), new THREE.MeshStandardMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.42, roughness: 0.05 })); glass.position.y = 0.08;
  const miniTree = new THREE.Mesh(getSharedGeo('sg_tree', function() { return new THREE.ConeGeometry(0.16, 0.35, 10); }), makeFinishMat(0x1b6e50, matType)); miniTree.position.y = 0.08;
  const base = new THREE.Mesh(getSharedGeo('sg_base', function() { return new THREE.CylinderGeometry(0.26, 0.32, 0.22, 16); }), baseMat); base.position.y = -0.3;
  g.add(glass, miniTree, base); return g;
}
function createGiftMeshWithMat(boxMat, ribbonColor, matType) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(getSharedGeo('gift_box', function() { return new THREE.BoxGeometry(0.9, 0.9, 0.9); }), boxMat));
  const ribMat = makeFinishMat(ribbonColor || '#ffd166', matType);
  g.add(
    new THREE.Mesh(getSharedGeo('gift_r1', function() { return new THREE.BoxGeometry(0.94, 0.94, 0.16); }), ribMat),
    new THREE.Mesh(getSharedGeo('gift_r2', function() { return new THREE.BoxGeometry(0.16, 0.94, 0.94); }), ribMat)
  );
  return g;
}
function createBellMesh(mat, matType) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(getSharedGeo('bell_body', function() { return new THREE.CylinderGeometry(0.14, 0.38, 0.55, 20); }), mat);
  const clapper = new THREE.Mesh(getSharedGeo('bell_clap', function() { return new THREE.SphereGeometry(0.1, 10, 10); }), makeFinishMat(0xffd166, matType)); clapper.position.y = -0.28;
  g.add(body, clapper); return g;
}
function createSnowmanMesh(scarfMat, matType) {
  const g = new THREE.Group(), white = makeFinishMat(0xffffff, matType);
  const body = new THREE.Mesh(getSharedGeo('sm_body', function() { return new THREE.SphereGeometry(0.28, 16, 16); }), white); body.position.y = -0.18;
  const head = new THREE.Mesh(getSharedGeo('sm_head', function() { return new THREE.SphereGeometry(0.2, 16, 16); }), white); head.position.y = 0.2;
  const scarf = new THREE.Mesh(getSharedGeo('sm_scarf', function() { return new THREE.TorusGeometry(0.17, 0.045, 8, 16); }), scarfMat); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.04;
  const nose = new THREE.Mesh(getSharedGeo('sm_nose', function() { return new THREE.ConeGeometry(0.04, 0.16, 8); }), makeFinishMat(0xf77f00, matType)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.2, 0.22);
  g.add(body, head, scarf, nose); return g;
}
function createSantaHatMesh(hatMat, matType) {
  const g = new THREE.Group(), white = makeFinishMat(0xffffff, matType);
  const cone = new THREE.Mesh(getSharedGeo('sh_cone', function() { return new THREE.ConeGeometry(0.34, 0.65, 20); }), hatMat); cone.position.y = 0.05;
  const brim = new THREE.Mesh(getSharedGeo('sh_brim', function() { return new THREE.TorusGeometry(0.32, 0.09, 10, 20); }), white); brim.rotation.x = Math.PI / 2; brim.position.y = -0.26;
  const pom = new THREE.Mesh(getSharedGeo('sh_pom', function() { return new THREE.SphereGeometry(0.1, 12, 12); }), white); pom.position.y = 0.38;
  g.add(cone, brim, pom); return g;
}
function createSnowflakeMesh(mat) {
  const g = new THREE.Group(), barGeo = getSharedGeo('sf_bar', function() { return new THREE.BoxGeometry(0.82, 0.09, 0.09); });
  for (let i = 0; i < 3; i++) { const bar = new THREE.Mesh(barGeo, mat); bar.rotation.z = (i * Math.PI) / 3; g.add(bar); }
  g.add(new THREE.Mesh(getSharedGeo('sf_mid', function() { return new THREE.OctahedronGeometry(0.16, 0); }), mat)); return g;
}
function createWreathMesh(bowMat, matType) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(getSharedGeo('wr_ring', function() { return new THREE.TorusGeometry(0.32, 0.11, 12, 22); }), makeFinishMat(0x1b6e50, matType));
  const bow = new THREE.Mesh(getSharedGeo('wr_bow', function() { return new THREE.BoxGeometry(0.24, 0.14, 0.12); }), bowMat); bow.position.set(0, 0.32, 0.08);
  g.add(ring, bow); return g;
}
function createStockingMesh(mat, matType) {
  const g = new THREE.Group();
  const leg = new THREE.Mesh(getSharedGeo('st_leg', function() { return new THREE.CylinderGeometry(0.14, 0.13, 0.45, 14); }), mat); leg.position.set(-0.05, 0.05, 0);
  const foot = new THREE.Mesh(getSharedGeo('st_foot', function() { return new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14); }), mat); foot.rotation.z = Math.PI / 2; foot.position.set(0.08, -0.18, 0);
  const cuff = new THREE.Mesh(getSharedGeo('st_cuff', function() { return new THREE.CylinderGeometry(0.16, 0.16, 0.14, 14); }), makeFinishMat(0xffffff, matType)); cuff.position.set(-0.05, 0.3, 0);
  g.add(leg, foot, cuff); return g;
}
function createMiniTreeMesh(treeMat, starColor, matType) {
  const g = new THREE.Group();
  const c1 = new THREE.Mesh(getSharedGeo('mt_c1', function() { return new THREE.ConeGeometry(0.34, 0.38, 14); }), treeMat); c1.position.y = -0.16;
  const c2 = new THREE.Mesh(getSharedGeo('mt_c2', function() { return new THREE.ConeGeometry(0.26, 0.34, 14); }), treeMat); c2.position.y = 0.08;
  const c3 = new THREE.Mesh(getSharedGeo('mt_c3', function() { return new THREE.ConeGeometry(0.17, 0.28, 14); }), treeMat); c3.position.y = 0.28;
  const star = new THREE.Mesh(getSharedGeo('mt_star', function() { return new THREE.OctahedronGeometry(0.09, 0); }), makeFinishMat(starColor || '#ffd166', matType, { emissive: starColor || '#ffd166', emissiveIntensity: 0.35 })); star.position.y = 0.44;
  g.add(c1, c2, c3, star); return g;
}
function createHospitalCrossMesh(crossMat, matType) {
  const g = new THREE.Group();
  const bg = new THREE.Mesh(getSharedGeo('hp_bg', function() { return new THREE.CylinderGeometry(0.4, 0.4, 0.14, 22); }), makeFinishMat(0xffffff, matType)); bg.rotation.x = Math.PI / 2;
  g.add(
    bg,
    new THREE.Mesh(getSharedGeo('hp_v', function() { return new THREE.BoxGeometry(0.18, 0.5, 0.18); }), crossMat),
    new THREE.Mesh(getSharedGeo('hp_h', function() { return new THREE.BoxGeometry(0.5, 0.18, 0.18); }), crossMat)
  );
  return g;
}

// ==========================================
// 4. วางของตกแต่ง, การ์ดคำอวยพร, กดหัวใจ & การ์ด PNG 3 โทน
// ==========================================
function placeOrnamentOnTree(ornData, localIndex, withPopAnimation) {
  const meshGroup = createOrnament3D(ornData.config || {}, ornData.drawing || '');
  const pos = computeTreePosition(localIndex);
  meshGroup.position.set(pos.x, pos.y, pos.z);
  if (withPopAnimation) { meshGroup.scale.setScalar(0.01); meshGroup.userData.popProgress = 0; }
  else { meshGroup.scale.setScalar(0.82); }
  meshGroup.userData.ornamentId = ornData.id;
  meshGroup.traverse(function(child) { if (child.isMesh) child.userData.ornamentData = ornData; });
  mainScene.add(meshGroup);
  ornamentMeshes.push(meshGroup);
}

function computeTreePosition(idx) {
  const goldenAngle = 2.39996, t = ((idx * 0.13) % 0.82) + 0.08;
  const y = 1.5 + t * 5.6, radius = (1 - t) * 3.05 + 0.48, angle = idx * goldenAngle;
  return { x: +(Math.cos(angle) * radius).toFixed(2), y: +y.toFixed(2), z: +(Math.sin(angle) * radius).toFixed(2) };
}

function setupRaycaster(container) {
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let downX = 0, downY = 0;
  container.addEventListener('pointerdown', function(e) { downX = e.clientX; downY = e.clientY; });
  container.addEventListener('pointerup', function(e) {
    if (isTvMode || Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, mainCamera);
    const hits = raycaster.intersectObjects(ornamentMeshes, true);
    if (hits.length > 0 && hits[0].object.userData.ornamentData) showWishCard(hits[0].object.userData.ornamentData);
  });
}

function showWishCard(data) {
  currentWishId = data.id; currentWishObj = data;
  const shapeKey = (data.config && data.config.shape) || 'bauble', isPublic = data.role === 'public';
  document.getElementById('card-shape-badge').textContent = SHAPE_LABELS[shapeKey] || '🎄 คำอวยพร';
  const roleEl = document.getElementById('card-role-badge');
  if (roleEl) {
    roleEl.textContent = isPublic ? '❤️ ประชาชน / ผู้รับบริการ' : '🏥 เจ้าหน้าที่ รพ.ศรีวิไล';
    roleEl.className = 'role-badge ' + (isPublic ? 'public' : 'staff');
  }
  document.getElementById('card-date').textContent = data.timestamp || '';
  document.getElementById('card-wish').textContent = '\u201C' + (data.wish || '') + '\u201D';
  document.getElementById('card-name').textContent = 'จาก: ' + (data.name || 'ไม่ระบุชื่อ');
  document.getElementById('card-dept').textContent = data.department
    ? (isPublic ? 'ส่งกำลังใจถึง / จาก: ' + data.department : 'หน่วยงาน: ' + data.department) : '';

  const likeBtn = document.getElementById('btn-like-wish');
  document.getElementById('card-likes-count').textContent = Number(data.likes || 0);
  likeBtn.classList.toggle('liked', safeGetStorage('swl_liked_' + data.id) === '1');
  likeBtn.disabled = false;
  document.getElementById('wish-card').classList.remove('hidden');
}

function closeWishCard() {
  currentWishId = null; currentWishObj = null;
  document.getElementById('wish-card').classList.add('hidden');
}

async function handleLikeCurrentWish() {
  if (!currentWishObj) return;
  const id = currentWishObj.id;
  if (safeGetStorage('swl_liked_' + id) === '1') return;

  const btn = document.getElementById('btn-like-wish'), countEl = document.getElementById('card-likes-count');
  btn.classList.add('liked'); btn.disabled = true;
  currentWishObj.likes = Number(currentWishObj.likes || 0) + 1;
  countEl.textContent = currentWishObj.likes;
  safeSetStorage('swl_liked_' + id, '1');

  try {
    const res = await callGasApi('likeOrnament', { id: id });
    if (res && res.success) { currentWishObj.likes = res.likes; countEl.textContent = res.likes; }
  } catch (e) { console.error(e); }
}

let selectedCardTheme = 'red', cachedLogoImg = null;
const CARD_THEMES = {
  red: {
    bgStops: ['#e63946', '#d62828', '#a4161a'], bokehColor: '255, 225, 130', sparkleColor: 'rgba(255, 255, 255, 0.32)',
    outerBorder: '#ffe082', innerBorder: 'rgba(255, 255, 255, 0.45)', logoBg: 'rgba(255, 255, 255, 0.95)', logoStroke: '#ffd166',
    titleColor: '#fff3b0', subTitleColor: '#ffffff', boxFill: '#fffdf7', boxStroke: '#ffd166', boxShadow: 'rgba(80, 0, 10, 0.28)',
    tagFill: '#1b8a5a', tagText: '#ffffff', wishText: '#1d3557', authorColor: '#fff3b0', deptColor: '#ffffff',
    footerFill: 'rgba(255, 255, 255, 0.18)', footerText: '#ffffff'
  },
  green: {
    bgStops: ['#2d8a61', '#1b6e49', '#0f4c35'], bokehColor: '255, 224, 130', sparkleColor: 'rgba(255, 243, 176, 0.35)',
    outerBorder: '#ffd166', innerBorder: 'rgba(255, 243, 176, 0.45)', logoBg: 'rgba(255, 255, 255, 0.95)', logoStroke: '#ffd166',
    titleColor: '#ffe699', subTitleColor: '#ffffff', boxFill: '#fffef9', boxStroke: '#ffd166', boxShadow: 'rgba(5, 40, 25, 0.28)',
    tagFill: '#d62828', tagText: '#ffffff', wishText: '#1b4332', authorColor: '#ffe699', deptColor: '#e8f5e9',
    footerFill: 'rgba(255, 255, 255, 0.18)', footerText: '#ffffff'
  },
  pastel: {
    bgStops: ['#fff9ec', '#ffeed6', '#fde2e4'], bokehColor: '255, 180, 195', sparkleColor: 'rgba(230, 57, 70, 0.2)',
    outerBorder: '#f4a261', innerBorder: 'rgba(230, 57, 70, 0.25)', logoBg: '#ffffff', logoStroke: '#f4a261',
    titleColor: '#c1121f', subTitleColor: '#1b8a5a', boxFill: '#ffffff', boxStroke: '#f4a261', boxShadow: 'rgba(180, 110, 80, 0.16)',
    tagFill: '#e76f51', tagText: '#ffffff', wishText: '#2b2d42', authorColor: '#c1121f', deptColor: '#475569',
    footerFill: 'rgba(231, 111, 81, 0.14)', footerText: '#b5172a'
  }
};

function openCardThemeModal() {
  if (!currentWishObj) return;
  document.getElementById('card-theme-modal').classList.remove('hidden');
  selectCardTheme(selectedCardTheme);
}
function closeCardThemeModal() {
  const el = document.getElementById('card-theme-modal');
  if (el) el.classList.add('hidden');
}
function selectCardTheme(themeKey) {
  selectedCardTheme = CARD_THEMES[themeKey] ? themeKey : 'red';
  document.querySelectorAll('#card-theme-options .theme-btn').forEach(function(btn) {
    btn.classList.toggle('active', btn.dataset.theme === selectedCardTheme);
  });
  const previewCanvas = document.getElementById('card-preview-canvas');
  if (previewCanvas && currentWishObj) renderWishCardCanvas(previewCanvas, currentWishObj, selectedCardTheme);
}

function renderWishCardCanvas(canvas, data, themeKey, onDone) {
  const theme = CARD_THEMES[themeKey] || CARD_THEMES.red, ctx = canvas.getContext('2d');
  canvas.width = 900; canvas.height = 1120;
  function drawRoundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function paint(logoImg) {
    const grad = ctx.createLinearGradient(0, 0, 900, 1120);
    grad.addColorStop(0, theme.bgStops[0]); grad.addColorStop(0.5, theme.bgStops[1]); grad.addColorStop(1, theme.bgStops[2]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 900, 1120);

    [{ x: 120, y: 140, r: 90, a: 0.16 }, { x: 780, y: 180, r: 110, a: 0.14 }, { x: 140, y: 980, r: 100, a: 0.14 }, { x: 770, y: 940, r: 120, a: 0.16 }, { x: 450, y: 120, r: 150, a: 0.12 }]
      .forEach(function(b) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(' + theme.bokehColor + ', ' + b.a + ')'; ctx.fill(); });

    ctx.fillStyle = theme.sparkleColor; ctx.font = '30px sans-serif';
    for (let i = 0; i < 20; i++) ctx.fillText(i % 2 === 0 ? '\u2744' : '\u2728', 55 + (i * 137) % 790, 75 + (i * 193) % 970);

    drawRoundRect(34, 34, 832, 1052, 34); ctx.strokeStyle = theme.outerBorder; ctx.lineWidth = 6; ctx.stroke();
    drawRoundRect(48, 48, 804, 1024, 26); ctx.strokeStyle = theme.innerBorder; ctx.lineWidth = 2; ctx.stroke();

    ctx.beginPath(); ctx.arc(450, 145, 72, 0, Math.PI * 2);
    ctx.fillStyle = theme.logoBg; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = theme.logoStroke; ctx.stroke();
    if (logoImg) { try { ctx.drawImage(logoImg, 392, 87, 116, 116); } catch (e) {} }

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.titleColor; ctx.font = 'bold 32px Prompt, sans-serif';
    ctx.fillText('สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่ 2570', 450, 268);
    ctx.fillStyle = theme.subTitleColor; ctx.font = '600 26px Prompt, sans-serif';
    ctx.fillText('โรงพยาบาลศรีวิไล', 450, 310);

    ctx.save(); ctx.shadowColor = theme.boxShadow; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    drawRoundRect(82, 355, 736, 455, 28); ctx.fillStyle = theme.boxFill; ctx.fill(); ctx.restore();
    drawRoundRect(82, 355, 736, 455, 28); ctx.strokeStyle = theme.boxStroke; ctx.lineWidth = 4; ctx.stroke();

    drawRoundRect(300, 333, 300, 44, 22); ctx.fillStyle = theme.tagFill; ctx.fill();
    ctx.fillStyle = theme.tagText; ctx.font = 'bold 21px Prompt, sans-serif';
    ctx.fillText('🎄 คำอวยพรและกำลังใจ ✨', 450, 362);

    ctx.fillStyle = theme.wishText; ctx.font = '500 32px Prompt, sans-serif';
    const lines = wrapThaiText(ctx, '\u201C' + (data.wish || '') + '\u201D', 640);
    const startY = 590 - (lines.length * 48) / 2;
    lines.forEach(function(line, i) { ctx.fillText(line, 450, startY + i * 50); });

    ctx.fillStyle = theme.authorColor; ctx.font = 'bold 30px Prompt, sans-serif';
    ctx.fillText('จาก: ' + (data.name || 'ไม่ระบุชื่อ'), 450, 882);
    if (data.department) { ctx.fillStyle = theme.deptColor; ctx.font = '23px Prompt, sans-serif'; ctx.fillText(data.department, 450, 926); }

    drawRoundRect(180, 982, 540, 50, 25); ctx.fillStyle = theme.footerFill; ctx.fill();
    ctx.fillStyle = theme.footerText; ctx.font = '21px Prompt, sans-serif';
    ctx.fillText('🎁 กิจกรรมต้นคริสต์มาส 3 มิติ รพ.ศรีวิไล 2570', 450, 1014);
    if (typeof onDone === 'function') onDone();
  }

  if (cachedLogoImg) paint(cachedLogoImg);
  else {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = function() { cachedLogoImg = img; paint(img); };
    img.onerror = function() { paint(null); };
    img.src = LOGO_URL;
  }
}

function downloadWishCardPNG() {
  if (!currentWishObj) return;
  const canvas = document.getElementById('card-preview-canvas');
  if (!canvas) return;
  renderWishCardCanvas(canvas, currentWishObj, selectedCardTheme, function() {
    const link = document.createElement('a');
    link.download = 'SWL-Wish-2570-' + selectedCardTheme + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
}

function wrapThaiText(ctx, text, maxWidth) {
  const lines = [];
  String(text).split('\n').forEach(function(p) {
    let line = '';
    for (let i = 0; i < p.length; i++) {
      const test = line + p[i];
      if (ctx.measureText(test).width > maxWidth && line.length > 0) { lines.push(line); line = p[i]; }
      else { line = test; }
    }
    if (line) lines.push(line);
  });
  return lines.slice(0, 8);
}

function randomWish() {
  if (allOrnaments.length === 0) {
    if (!isTvMode) alert('ยังไม่มีคำอวยพรบนต้นไม้ มาเป็นคนแรกที่แขวนคำอวยพรกันเลย!');
    return;
  }
  let pool = allOrnaments;
  if (allOrnaments.length > 1 && currentWishId) pool = allOrnaments.filter(function(o) { return o.id !== currentWishId; });
  focusOrnamentById(pool[Math.floor(Math.random() * pool.length)].id);
}

function focusOrnamentById(id) {
  let globalIdx = -1;
  for (let i = 0; i < allOrnaments.length; i++) { if (allOrnaments[i].id === id) { globalIdx = i; break; } }
  if (globalIdx === -1) return;
  const targetTree = Math.floor(globalIdx / MAX_PER_TREE);
  if (targetTree !== currentTreeIndex) switchTree(targetTree);
  const data = allOrnaments[globalIdx];
  let mesh = null;
  for (let j = 0; j < ornamentMeshes.length; j++) { if (ornamentMeshes[j].userData.ornamentId === id) { mesh = ornamentMeshes[j]; break; } }
  closeSearchModal();
  if (mesh) {
    const p = mesh.position, dist = Math.hypot(p.x, p.z) || 1, camDist = window.innerWidth < 640 ? 11.5 : 9.5;
    mainCamera.position.set((p.x / dist) * camDist, p.y + 1.2, (p.z / dist) * camDist);
    mainControls.target.set(p.x * 0.4, p.y, p.z * 0.4); mainControls.update();
  }
  if (data) showWishCard(data);
}

function toggleAutoRotate() {
  isAutoRotate = !isAutoRotate; mainControls.autoRotate = isAutoRotate;
  document.getElementById('btn-autorotate').style.opacity = isAutoRotate ? '1' : '0.45';
}

// ==========================================
// 5. ค้นหา, วิธีเล่น, การ์ดของขวัญ & Admin Dashboard
// ==========================================
function openSearchModal() {
  closeWishCard(); document.getElementById('search-modal').classList.remove('hidden');
  document.getElementById('search-input').value = ''; filterOrnaments();
  setTimeout(function() { document.getElementById('search-input').focus(); }, 80);
}
function closeSearchModal() { document.getElementById('search-modal').classList.add('hidden'); }

function filterOrnaments() {
  const q = document.getElementById('search-input').value.trim().toLowerCase();
  const listEl = document.getElementById('search-results'); listEl.innerHTML = '';
  const matches = allOrnaments.filter(function(o) {
    return (o.name || '').toLowerCase().indexOf(q) !== -1 || (o.department || '').toLowerCase().indexOf(q) !== -1 || (o.wish || '').toLowerCase().indexOf(q) !== -1;
  });
  if (matches.length === 0) {
    const d = document.createElement('div'); d.className = 'search-empty'; d.textContent = 'ไม่พบคำอวยพรที่ค้นหา'; listEl.appendChild(d); return;
  }
  matches.forEach(function(o) {
    const icon = (SHAPE_LABELS[(o.config && o.config.shape) || 'bauble'] || '🎄').split(' ')[0];
    const roleTag = o.role === 'public' ? '❤️ ประชาชน' : '🏥 เจ้าหน้าที่';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'search-item';
    btn.onclick = function() { focusOrnamentById(o.id); };
    const top = document.createElement('div'); top.className = 'search-item-top';
    const ns = document.createElement('strong'); ns.textContent = icon + ' ' + (o.name || 'ไม่ระบุชื่อ');
    const ds = document.createElement('span'); ds.className = 'search-item-dept'; ds.textContent = roleTag + (o.department ? ' • ' + o.department : '');
    top.appendChild(ns); top.appendChild(ds);
    const wd = document.createElement('div'); wd.className = 'search-item-wish'; wd.textContent = '\u201C' + (o.wish || '') + '\u201D';
    btn.appendChild(top); btn.appendChild(wd); listEl.appendChild(btn);
  });
}

function showLuckyModal(isFlagged) {
  const quote = LUCKY_QUOTES[Math.floor(Math.random() * LUCKY_QUOTES.length)];
  document.getElementById('lucky-title').textContent = isFlagged ? 'บันทึกคำอวยพรแล้ว (รอตรวจสอบ)' : 'แขวนคำอวยพรเรียบร้อยแล้ว! 🎄';
  document.getElementById('lucky-sub').textContent = isFlagged
    ? 'ข้อความของคุณอยู่ระหว่างรอผู้ดูแลระบบตรวจสอบก่อนแสดงผล'
    : 'รพ.ศรีวิไล ขอมอบคำอวยพรปีใหม่ 2570 กลับคืนให้คุณครับ:';
  document.getElementById('lucky-quote').textContent = '\u201C' + quote + '\u201D';
  document.getElementById('lucky-modal').classList.remove('hidden');
}
function closeLuckyModal() { document.getElementById('lucky-modal').classList.add('hidden'); }
function openHelpModal() { document.getElementById('help-modal').classList.remove('hidden'); }
function closeHelpModal() { document.getElementById('help-modal').classList.add('hidden'); }

function openAdminEntry() {
  if (adminSession.loggedIn) openAdminPanel();
  else {
    document.getElementById('admin-login-error').classList.add('hidden');
    document.getElementById('admin-pass').value = '';
    document.getElementById('admin-login-modal').classList.remove('hidden');
  }
}
function closeAdminLogin() { document.getElementById('admin-login-modal').classList.add('hidden'); }

async function submitAdminLogin() {
  const user = document.getElementById('admin-user').value.trim();
  const pass = document.getElementById('admin-pass').value.trim();
  const errEl = document.getElementById('admin-login-error'), btn = document.getElementById('btn-admin-login');
  if (!user || !pass) { errEl.textContent = 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'; errEl.classList.remove('hidden'); return; }
  btn.disabled = true; btn.textContent = '⏳ กำลังตรวจสอบ...'; errEl.classList.add('hidden');

  try {
    const res = await callGasApi('adminLogin', { username: user, password: pass });
    btn.disabled = false; btn.textContent = 'เข้าสู่ระบบ';
    if (res && res.success) {
      adminSession = { loggedIn: true, username: user, password: pass, adminName: res.adminName };
      document.getElementById('btn-admin-open').classList.add('admin-logged');
      closeAdminLogin(); openAdminPanel();
    } else { errEl.textContent = (res && res.message) || 'เข้าสู่ระบบไม่สำเร็จ'; errEl.classList.remove('hidden'); }
  } catch (err) {
    btn.disabled = false; btn.textContent = 'เข้าสู่ระบบ';
    errEl.textContent = err.message; errEl.classList.remove('hidden');
  }
}

async function openAdminPanel() {
  document.getElementById('admin-welcome-text').textContent = 'ผู้ดูแลระบบ: ' + adminSession.adminName;
  document.getElementById('admin-panel-modal').classList.remove('hidden');
  document.getElementById('admin-list').innerHTML = '<div class="search-empty">⏳ กำลังโหลดรายการทั้งหมด...</div>';
  try {
    const res = await callGasApi('getAllOrnamentsForAdmin', { username: adminSession.username, password: adminSession.password });
    if (!res.success) throw new Error(res.message || 'โหลดข้อมูลไม่สำเร็จ');
    adminOrnaments = res.data || [];
    renderAdminStats(); renderAdminList();
  } catch (err) { alert('โหลดข้อมูลแอดมินไม่สำเร็จ: ' + err.message); }
}
function closeAdminPanel() { document.getElementById('admin-panel-modal').classList.add('hidden'); }
function adminLogout() {
  adminSession = { loggedIn: false, username: '', password: '', adminName: '' };
  document.getElementById('btn-admin-open').classList.remove('admin-logged');
  closeAdminPanel();
}

function renderAdminStats() {
  let staffCount = 0, publicCount = 0, totalLikes = 0; const deptMap = {};
  adminOrnaments.forEach(function(o) {
    if (o.role === 'public') publicCount++; else staffCount++;
    totalLikes += Number(o.likes || 0);
    const d = (o.department || '').trim(); if (d) deptMap[d] = (deptMap[d] || 0) + 1;
  });
  document.getElementById('admin-stats-grid').innerHTML =
    '<div class="stat-box"><strong>' + adminOrnaments.length + '</strong><span>คำอวยพรทั้งหมด</span></div>' +
    '<div class="stat-box"><strong>' + staffCount + '</strong><span>🏥 เจ้าหน้าที่</span></div>' +
    '<div class="stat-box"><strong>' + publicCount + '</strong><span>❤️ ประชาชน</span></div>' +
    '<div class="stat-box"><strong>' + totalLikes + '</strong><span>❤️ ยอดหัวใจรวม</span></div>';
  const topDepts = Object.keys(deptMap).sort(function(a, b) { return deptMap[b] - deptMap[a]; }).slice(0, 5)
    .map(function(k) { return k + ' (' + deptMap[k] + ')'; });
  document.getElementById('admin-top-depts').textContent = topDepts.length
    ? '🏆 แผนก/หน่วยงานที่ร่วมสนุกมากสุด: ' + topDepts.join(' • ') : '🏆 ยังไม่มีข้อมูลแผนก/หน่วยงาน';
}

function exportAdminCSV() {
  if (!adminOrnaments.length) { alert('ยังไม่มีข้อมูลสำหรับส่งออก'); return; }
  const rows = [['ID', 'วันเวลา', 'สถานะผู้ส่ง', 'ชื่อ', 'หน่วยงาน/แผนก', 'คำอวยพร', 'สถานะแสดงผล', 'ยอดหัวใจ']];
  adminOrnaments.forEach(function(o) {
    rows.push([o.id, o.timestamp, o.role === 'public' ? 'ประชาชน' : 'เจ้าหน้าที่', o.name, o.department, o.wish, o.status, o.likes]);
  });
  const csv = '\uFEFF' + rows.map(function(r) {
    return r.map(function(v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; }).join(',');
  }).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  link.download = 'SWL-Christmas-Wishes-2570.csv';
  link.click();
}

function renderAdminList() {
  const q = document.getElementById('admin-search-input').value.trim().toLowerCase();
  const wrap = document.getElementById('admin-list'); wrap.innerHTML = '';
  const filtered = adminOrnaments.filter(function(o) {
    return (o.name || '').toLowerCase().indexOf(q) !== -1 || (o.department || '').toLowerCase().indexOf(q) !== -1 || (o.wish || '').toLowerCase().indexOf(q) !== -1;
  });
  if (filtered.length === 0) {
    const div = document.createElement('div'); div.className = 'search-empty'; div.textContent = 'ไม่พบรายการคำอวยพร'; wrap.appendChild(div); return;
  }

  filtered.forEach(function(item) {
    const isHidden = String(item.status || 'Show').toLowerCase() === 'hide';
    const card = document.createElement('div'); card.className = 'admin-card' + (isHidden ? ' is-hidden' : '');
    const top = document.createElement('div'); top.className = 'admin-card-top';
    const title = document.createElement('strong'); title.style.color = '#ffd166';
    title.textContent = (item.role === 'public' ? '❤️ ' : '🏥 ') + item.name + (item.department ? ' (' + item.department + ')' : '');
    const meta = document.createElement('span'); meta.style.color = '#94a3b8';
    meta.textContent = (isHidden ? '[ซ่อน] ' : '[แสดง] ') + '❤️' + (item.likes || 0) + ' • ' + item.timestamp;
    top.appendChild(title); top.appendChild(meta);

    const wishP = document.createElement('div'); wishP.className = 'admin-card-wish'; wishP.textContent = '\u201C' + item.wish + '\u201D';
    const actions = document.createElement('div'); actions.className = 'admin-card-actions';

    const btnEdit = document.createElement('button'); btnEdit.type = 'button'; btnEdit.className = 'btn-adm btn-adm-edit'; btnEdit.textContent = '✏️ แก้ไข';
    const btnToggle = document.createElement('button'); btnToggle.type = 'button'; btnToggle.className = 'btn-adm btn-adm-hide';
    btnToggle.textContent = isHidden ? '👁️ แสดงอีกครั้ง' : '🙈 ซ่อนไว้';
    btnToggle.onclick = async function() {
      const nextStatus = isHidden ? 'Show' : 'Hide'; btnToggle.disabled = true;
      try {
        const res = await callGasApi('adminUpdateOrnament', { username: adminSession.username, password: adminSession.password, id: item.id, updates: { status: nextStatus } });
        if (!res.success) throw new Error(res.message);
        item.status = nextStatus; renderAdminList(); loadOrnamentsFromSheet(true);
      } catch (err) { btnToggle.disabled = false; alert(err.message); }
    };

    const btnDel = document.createElement('button'); btnDel.type = 'button'; btnDel.className = 'btn-adm btn-adm-del'; btnDel.textContent = '🗑️ ลบถาวร';
    btnDel.onclick = async function() {
      if (!confirm('ยืนยันการลบคำอวยพรของ "' + item.name + '" ถาวรหรือไม่?')) return;
      btnDel.disabled = true;
      try {
        const res = await callGasApi('adminDeleteOrnament', { username: adminSession.username, password: adminSession.password, id: item.id });
        if (!res.success) throw new Error(res.message);
        adminOrnaments = adminOrnaments.filter(function(x) { return x.id !== item.id; });
        renderAdminStats(); renderAdminList(); loadOrnamentsFromSheet(true);
      } catch (err) { btnDel.disabled = false; alert(err.message); }
    };
    actions.appendChild(btnEdit); actions.appendChild(btnToggle); actions.appendChild(btnDel);

    const editBox = document.createElement('div'); editBox.className = 'admin-edit-box hidden';
    const inpName = document.createElement('input'); inpName.type = 'text'; inpName.value = item.name;
    const inpDept = document.createElement('input'); inpDept.type = 'text'; inpDept.value = item.department;
    const inpWish = document.createElement('textarea'); inpWish.rows = 2; inpWish.value = item.wish;
    const btnSaveEdit = document.createElement('button'); btnSaveEdit.type = 'button'; btnSaveEdit.className = 'btn-adm btn-adm-edit'; btnSaveEdit.textContent = '💾 บันทึกการแก้ไข';
    btnSaveEdit.onclick = async function() {
      btnSaveEdit.disabled = true;
      const updates = { name: inpName.value.trim(), department: inpDept.value.trim(), wish: inpWish.value.trim() };
      try {
        const res = await callGasApi('adminUpdateOrnament', { username: adminSession.username, password: adminSession.password, id: item.id, updates: updates });
        if (!res.success) throw new Error(res.message);
        item.name = updates.name; item.department = updates.department; item.wish = updates.wish;
        renderAdminList(); loadOrnamentsFromSheet(true);
      } catch (err) { btnSaveEdit.disabled = false; alert(err.message); }
    };
    editBox.appendChild(inpName); editBox.appendChild(inpDept); editBox.appendChild(inpWish); editBox.appendChild(btnSaveEdit);
    btnEdit.onclick = function() { editBox.classList.toggle('hidden'); };

    card.appendChild(top); card.appendChild(wishP); card.appendChild(actions); card.appendChild(editBox);
    wrap.appendChild(card);
  });
}

// ==========================================
// 6. หน้าต่างออกแบบ, วาดลาย & โหลด/บันทึกข้อมูลผ่าน API
// ==========================================
function initDesignerUI() {
  document.querySelectorAll('#role-options .role-btn').forEach(function(btn) {
    btn.onclick = function() {
      document.querySelectorAll('#role-options .role-btn').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active'); currentRole = btn.dataset.role;
      const labelDept = document.getElementById('label-dept'), inputDept = document.getElementById('input-dept'), inputWish = document.getElementById('input-wish');
      if (currentRole === 'public') {
        labelDept.textContent = 'ส่งกำลังใจให้แผนกใด / มาจากที่ไหน (ไม่บังคับ)';
        inputDept.placeholder = 'เช่น ฝากกำลังใจถึงพี่ๆ ห้องตรวจ / อ.ศรีวิไล';
        inputWish.placeholder = 'เขียนคำอวยพรปีใหม่ 2570 หรือส่งกำลังใจให้เจ้าหน้าที่ รพ.ศรีวิไล...';
      } else {
        labelDept.textContent = 'หน่วยงาน / แผนก (ไม่บังคับ)';
        inputDept.placeholder = 'เช่น กลุ่มงานเทคนิคฯ / ER / OPD';
        inputWish.placeholder = 'เขียนคำอวยพรให้เพื่อนร่วมงาน หรือคำขอพรในปีใหม่ 2570...';
      }
    };
  });

  const colorWrap = document.getElementById('base-colors');
  BASE_COLORS.forEach(function(hex, idx) {
    const btn = document.createElement('button'); btn.type = 'button';
    btn.className = 'color-swatch' + (idx === 0 ? ' active' : ''); btn.style.background = hex;
    btn.onclick = function() {
      colorWrap.querySelectorAll('.color-swatch').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active'); currentDesign.color = hex;
      if (paintCanvas) paintCanvas.style.background = hex;
      refreshPreviewOrnament();
    };
    colorWrap.appendChild(btn);
  });

  const patColorWrap = document.getElementById('pattern-colors');
  if (patColorWrap) {
    PATTERN_COLORS.forEach(function(hex, idx) {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'color-swatch' + (idx === 0 ? ' active' : ''); btn.style.background = hex;
      btn.onclick = function() {
        patColorWrap.querySelectorAll('.color-swatch').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active'); currentDesign.patternColor = hex;
        refreshPreviewOrnament();
      };
      patColorWrap.appendChild(btn);
    });
  }

  document.querySelectorAll('#shape-options .opt-btn').forEach(function(btn) {
    btn.onclick = function() {
      document.querySelectorAll('#shape-options .opt-btn').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active'); currentDesign.shape = btn.dataset.shape; refreshPreviewOrnament();
    };
  });
  document.querySelectorAll('#material-options .opt-btn').forEach(function(btn) {
    btn.onclick = function() {
      document.querySelectorAll('#material-options .opt-btn').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active'); currentDesign.material = btn.dataset.mat; refreshPreviewOrnament();
    };
  });
  document.querySelectorAll('#pattern-options .opt-btn').forEach(function(btn) {
    btn.onclick = function() {
      document.querySelectorAll('#pattern-options .opt-btn').forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active'); currentDesign.pattern = btn.dataset.pat;
      document.getElementById('paint-section').classList.toggle('hidden', currentDesign.pattern !== 'paint');
      const patGroup = document.getElementById('pattern-color-group');
      if (patGroup) patGroup.classList.toggle('hidden', currentDesign.pattern === 'solid' || currentDesign.pattern === 'paint');
      refreshPreviewOrnament();
    };
  });
  document.getElementById('input-front-text').addEventListener('input', function(e) {
    currentDesign.frontText = e.target.value;
    clearTimeout(textPreviewTimer);
    textPreviewTimer = setTimeout(refreshPreviewOrnament, 180);
  });
}

function initPreviewScene() {
  if (prevRenderer) return;
  const container = document.getElementById('preview-canvas-container');
  prevScene = new THREE.Scene();
  prevCamera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 50);
  prevCamera.position.set(0, 0.2, 2.3);
  prevRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  prevRenderer.setSize(container.clientWidth, container.clientHeight);
  prevRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  container.appendChild(prevRenderer.domElement);
  prevControls = new THREE.OrbitControls(prevCamera, prevRenderer.domElement);
  prevControls.enableZoom = false; prevControls.autoRotate = true; prevControls.autoRotateSpeed = 2.0;
  prevScene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(3, 5, 4); prevScene.add(dl);
  function animatePrev() {
    requestAnimationFrame(animatePrev);
    if (!document.getElementById('designer-modal').classList.contains('hidden')) { prevControls.update(); prevRenderer.render(prevScene, prevCamera); }
  }
  animatePrev();
}

function refreshPreviewOrnament() {
  if (!prevScene) return;
  if (previewMeshGroup) { disposeMaterialOnly(previewMeshGroup); prevScene.remove(previewMeshGroup); }
  previewMeshGroup = createOrnament3D(currentDesign, currentDesign.pattern === 'paint' ? getPaintDataURL() : '');
  previewMeshGroup.scale.setScalar(1.35);
  prevScene.add(previewMeshGroup);
}

function openDesigner() {
  closeWishCard(); document.getElementById('designer-modal').classList.remove('hidden');
  setTimeout(function() {
    initPreviewScene();
    const c = document.getElementById('preview-canvas-container');
    prevCamera.aspect = c.clientWidth / c.clientHeight; prevCamera.updateProjectionMatrix();
    prevRenderer.setSize(c.clientWidth, c.clientHeight); refreshPreviewOrnament();
  }, 50);
}
function closeDesigner() { document.getElementById('designer-modal').classList.add('hidden'); }

function initPaintCanvas() {
  paintCanvas = document.getElementById('paint-canvas'); paintCtx = paintCanvas.getContext('2d');
  paintCtx.lineCap = 'round'; paintCtx.lineJoin = 'round';
  const brushWrap = document.getElementById('brush-colors');
  BRUSH_COLORS.forEach(function(col, i) {
    const d = document.createElement('button'); d.type = 'button';
    d.className = 'brush-dot' + (i === 0 ? ' active' : ''); d.style.background = col;
    d.onclick = function() {
      brushWrap.querySelectorAll('.brush-dot').forEach(function(b) { b.classList.remove('active'); });
      d.classList.add('active'); brushColor = col;
    };
    brushWrap.appendChild(d);
  });
  function getPos(e) {
    const r = paintCanvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (paintCanvas.width / r.width), y: (e.clientY - r.top) * (paintCanvas.height / r.height) };
  }
  paintCanvas.addEventListener('pointerdown', function(e) { isPainting = true; const p = getPos(e); paintCtx.beginPath(); paintCtx.moveTo(p.x, p.y); });
  paintCanvas.addEventListener('pointermove', function(e) {
    if (!isPainting) return; const p = getPos(e);
    paintCtx.strokeStyle = brushColor; paintCtx.lineWidth = document.getElementById('brush-size').value;
    paintCtx.lineTo(p.x, p.y); paintCtx.stroke();
  });
  function endPaint() { if (!isPainting) return; isPainting = false; refreshPreviewOrnament(); }
  paintCanvas.addEventListener('pointerup', endPaint); paintCanvas.addEventListener('pointerleave', endPaint);
}

function clearPaintCanvas() { paintCtx.clearRect(0, 0, paintCanvas.width, paintCanvas.height); refreshPreviewOrnament(); }
function getPaintDataURL() {
  const temp = document.createElement('canvas'); temp.width = 256; temp.height = 128;
  const tctx = temp.getContext('2d'); tctx.fillStyle = currentDesign.color; tctx.fillRect(0, 0, 256, 128);
  tctx.drawImage(paintCanvas, 0, 0); return temp.toDataURL('image/jpeg', 0.65);
}

async function loadOrnamentsFromSheet(silent) {
  try {
    const res = await callGasApi('getOrnaments');
    if (!res.success) throw new Error(res.message || 'โหลดข้อมูลไม่สำเร็จ');
    allOrnaments = res.data || [];
    document.getElementById('ornament-count').textContent = allOrnaments.length;
    const latestTree = Math.max(0, Math.ceil(allOrnaments.length / MAX_PER_TREE) - 1);
    switchTree(silent ? Math.min(currentTreeIndex, latestTree) : latestTree);
    document.getElementById('loading-overlay').classList.add('hidden');
  } catch (err) {
    console.error(err);
    if (!silent) {
      const lt = document.getElementById('loading-text');
      if (lt) { lt.style.color = '#ff6b6b'; lt.textContent = 'โหลดข้อมูลจาก Google Sheet ไม่สำเร็จ: ' + err.message; }
    }
  }
}

async function submitOrnament() {
  const wish = document.getElementById('input-wish').value.trim();
  if (!wish) { alert('กรุณาเขียนคำอวยพรหรือคำขอพรก่อนนะครับ 🎄'); return; }

  const lastSent = Number(safeGetStorage('swl_xmas_last_sent') || 0);
  if (Date.now() - lastSent < 20000) {
    alert('กรุณารอสักครู่ (20 วินาที) ก่อนแขวนคำอวยพรชิ้นถัดไปนะครับ 🎄'); return;
  }

  const btn = document.getElementById('btn-submit');
  btn.disabled = true; btn.textContent = '⏳ กำลังแขวนขึ้นต้นคริสต์มาส...';

  const payload = {
    role: currentRole,
    name: document.getElementById('input-name').value.trim(),
    department: document.getElementById('input-dept').value.trim(),
    wish: wish,
    config: Object.assign({}, currentDesign),
    drawing: currentDesign.pattern === 'paint' ? getPaintDataURL() : ''
  };

  try {
    const res = await callGasApi('saveOrnament', { payload: payload });
    btn.disabled = false; btn.textContent = '🎄 แขวนขึ้นต้นคริสต์มาสเลย!';
    if (!res || !res.success) throw new Error((res && res.message) || 'บันทึกไม่สำเร็จ');

    safeSetStorage('swl_xmas_last_sent', String(Date.now()));
    document.getElementById('input-wish').value = '';
    document.getElementById('input-front-text').value = '';
    currentDesign.frontText = '';
    clearPaintCanvas();
    closeDesigner();

    if (!res.flagged) {
      allOrnaments.push(res.ornament);
      document.getElementById('ornament-count').textContent = allOrnaments.length;
      const targetTree = Math.floor((allOrnaments.length - 1) / MAX_PER_TREE);
      if (targetTree !== currentTreeIndex) switchTree(targetTree);
      else {
        placeOrnamentOnTree(res.ornament, (allOrnaments.length - 1) % MAX_PER_TREE, true);
        renderTreeSwitcher();
      }
      focusOrnamentById(res.ornament.id);
      launchConfetti();
    }
    showLuckyModal(Boolean(res.flagged));
  } catch (err) {
    btn.disabled = false; btn.textContent = '🎄 แขวนขึ้นต้นคริสต์มาสเลย!';
    alert('เกิดข้อผิดพลาด: ' + err.message);
  }
}
