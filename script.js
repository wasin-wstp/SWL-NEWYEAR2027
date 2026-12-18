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

// ==========================================
// ตัวช่วยวาดข้อความกึ่งกลาง (แก้บัคภาษาไทยบน iOS) & โหลดโลโก้ไม่ติด CORS & บันทึกรูปมือถือ
// ==========================================
let selectedCardTheme = 'red', cachedLogoImg = null, logoLoadPromise = null;

function fillTextCentered(ctx, text, centerX, y, maxWidth) {
  const str = String(text || '');
  if (!str) return;
  ctx.save();
  ctx.textAlign = 'left';
  if ('direction' in ctx) ctx.direction = 'ltr';
  const measured = ctx.measureText(str).width;
  const drawW = (maxWidth && measured > maxWidth) ? maxWidth : measured;
  const x = centerX - drawW / 2;
  if (maxWidth && measured > maxWidth) {
    ctx.fillText(str, x, y, maxWidth);
  } else {
    ctx.fillText(str, x, y);
  }
  ctx.restore();
}

function ensureLogoLoaded() {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  if (logoLoadPromise) return logoLoadPromise;

  const sources = [
    './logo.png',
    'https://wsrv.nl/?url=https://i.postimg.cc/GhpDdJ81/Sriwilai-logo-No-BG.png&output=png',
    LOGO_URL
  ];

  logoLoadPromise = new Promise(function(resolve) {
    let idx = 0;
    function tryNext() {
      if (idx >= sources.length) {
        logoLoadPromise = null;
        resolve(null);
        return;
      }
      const src = sources[idx++];
      const img = new Image();
      if (src.indexOf('http') === 0) img.crossOrigin = 'anonymous';
      img.onload = function() {
        cachedLogoImg = img;
        resolve(img);
      };
      img.onerror = function() {
        tryNext();
      };
      img.src = src;
    }
    tryNext();
  });

  return logoLoadPromise;
}

function isInAppBrowser() {
  return /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent || '');
}

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

function openSaveImageModal(dataUrl) {
  const img = document.getElementById('save-img-preview');
  const modal = document.getElementById('save-image-modal');
  if (img) img.src = dataUrl;
  if (modal) modal.classList.remove('hidden');
}

function closeSaveImageModal() {
  const modal = document.getElementById('save-image-modal');
  if (modal) modal.classList.add('hidden');
}

function canvasToBlobAsync(canvas) {
  return new Promise(function(resolve) {
    if (canvas.toBlob) {
      canvas.toBlob(function(blob) { resolve(blob); }, 'image/jpeg', 0.95);
    } else {
      resolve(null);
    }
  });
}

async function smartSaveCanvas(canvas, filename, shareTitle) {
  const jpgName = String(filename || 'SWL-2570.jpg').replace(/\.png$/i, '.jpg');
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const blob = await canvasToBlobAsync(canvas);

  if (blob && isMobileDevice() && !isInAppBrowser() && navigator.share && navigator.canShare) {
    try {
      const file = new File([blob], jpgName, { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: shareTitle || 'ภาพกิจกรรม รพ.ศรีวิไล 2570'
        });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  if (isInAppBrowser()) {
    openSaveImageModal(dataUrl);
    return;
  }

  try {
    const link = document.createElement('a');
    link.download = jpgName;
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      link.href = objUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function() { URL.revokeObjectURL(objUrl); }, 5000);
    } else {
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  } catch (e) {
    openSaveImageModal(dataUrl);
  }
}
window.addEventListener('DOMContentLoaded', function() {
  const loadingText = document.getElementById('loading-text');
  try {
    if (typeof THREE === 'undefined' || typeof THREE.OrbitControls === 'undefined') {
      throw new Error('ไม่สามารถโหลดไฟล์ 3 มิติ (Three.js) ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
    }
    ensureLogoLoaded();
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
    closeAdminLogin(); closeAdminPanel(); closeLuckyModal();
    closeCardThemeModal(); closeSiamsiModal(); closePhotoBooth();
    closeSaveImageModal();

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
  ctx.save();
  ctx.font = 'bold 22px Prompt, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if ('direction' in ctx) ctx.direction = 'ltr';
  const measured = ctx.measureText(text).width;
  const drawW = Math.min(measured, 220);
  const x = 128 - drawW / 2;
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(text, x, 66, 220);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, 66, 220);
  ctx.restore();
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
  const theme = CARD_THEMES[themeKey] || CARD_THEMES.red;
  const ctx = canvas.getContext('2d');
  canvas.width = 900; canvas.height = 1120;

  async function paint(logoImg) {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }

    const grad = ctx.createLinearGradient(0, 0, 900, 1120);
    grad.addColorStop(0, theme.bgStops[0]); grad.addColorStop(0.5, theme.bgStops[1]); grad.addColorStop(1, theme.bgStops[2]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 900, 1120);

    [{ x: 120, y: 140, r: 90, a: 0.16 }, { x: 780, y: 180, r: 110, a: 0.14 }, { x: 140, y: 980, r: 100, a: 0.14 }, { x: 770, y: 940, r: 120, a: 0.16 }, { x: 450, y: 120, r: 150, a: 0.12 }]
      .forEach(function(b) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(' + theme.bokehColor + ', ' + b.a + ')'; ctx.fill(); });

    ctx.fillStyle = theme.sparkleColor; ctx.font = '30px sans-serif';
    for (let i = 0; i < 20; i++) ctx.fillText(i % 2 === 0 ? '\u2744' : '\u2728', 55 + (i * 137) % 790, 75 + (i * 193) % 970);

    traceRoundRect(ctx, 34, 34, 832, 1052, 34); ctx.strokeStyle = theme.outerBorder; ctx.lineWidth = 6; ctx.stroke();
    traceRoundRect(ctx, 48, 48, 804, 1024, 26); ctx.strokeStyle = theme.innerBorder; ctx.lineWidth = 2; ctx.stroke();

    ctx.beginPath(); ctx.arc(450, 145, 72, 0, Math.PI * 2);
    ctx.fillStyle = theme.logoBg; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = theme.logoStroke; ctx.stroke();
    if (logoImg) { try { ctx.drawImage(logoImg, 392, 87, 116, 116); } catch (e) {} }

    ctx.fillStyle = theme.titleColor; ctx.font = 'bold 32px Prompt, sans-serif';
    fillTextCentered(ctx, 'สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่ 2570', 450, 268, 760);
    ctx.fillStyle = theme.subTitleColor; ctx.font = '600 26px Prompt, sans-serif';
    fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล', 450, 310, 700);

    ctx.save(); ctx.shadowColor = theme.boxShadow; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    traceRoundRect(ctx, 82, 355, 736, 455, 28); ctx.fillStyle = theme.boxFill; ctx.fill(); ctx.restore();
    traceRoundRect(ctx, 82, 355, 736, 455, 28); ctx.strokeStyle = theme.boxStroke; ctx.lineWidth = 4; ctx.stroke();

    traceRoundRect(ctx, 300, 333, 300, 44, 22); ctx.fillStyle = theme.tagFill; ctx.fill();
    ctx.fillStyle = theme.tagText; ctx.font = 'bold 21px Prompt, sans-serif';
    fillTextCentered(ctx, '🎄 คำอวยพรและกำลังใจ ✨', 450, 362, 280);

    ctx.fillStyle = theme.wishText; ctx.font = '500 32px Prompt, sans-serif';
    const lines = wrapThaiText(ctx, '\u201C' + (data.wish || '') + '\u201D', 640);
    const startY = 590 - (lines.length * 48) / 2;
    lines.forEach(function(line, i) { fillTextCentered(ctx, line, 450, startY + i * 50, 660); });

    ctx.fillStyle = theme.authorColor; ctx.font = 'bold 30px Prompt, sans-serif';
    fillTextCentered(ctx, 'จาก: ' + (data.name || 'ไม่ระบุชื่อ'), 450, 882, 720);
    if (data.department) {
      ctx.fillStyle = theme.deptColor; ctx.font = '23px Prompt, sans-serif';
      fillTextCentered(ctx, data.department, 450, 926, 720);
    }

    traceRoundRect(ctx, 180, 982, 540, 50, 25); ctx.fillStyle = theme.footerFill; ctx.fill();
    ctx.fillStyle = theme.footerText; ctx.font = '21px Prompt, sans-serif';
    fillTextCentered(ctx, '🎁 กิจกรรมต้นคริสต์มาส 3 มิติ รพ.ศรีวิไล 2570', 450, 1014, 510);

    const previewImg = document.getElementById('card-preview-img');
    if (previewImg) previewImg.src = canvas.toDataURL('image/jpeg', 0.95);
    if (typeof onDone === 'function') onDone();
  }

  ensureLogoLoaded().then(paint);
}

function downloadWishCardPNG() {
  if (!currentWishObj) return;
  const canvas = document.getElementById('card-preview-canvas');
  if (!canvas) return;
  renderWishCardCanvas(canvas, currentWishObj, selectedCardTheme, function() {
    smartSaveCanvas(canvas, 'SWL-Wish-2570-' + selectedCardTheme + '.png', 'การ์ดคำอวยพร รพ.ศรีวิไล 2570');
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

// ==========================================
// 7. กิจกรรมเสี่ยงเซียมซีปีใหม่ 2570
// ==========================================
const SIAMSI_LIST = [
  { num: 1, level: 'มหาเฮง ⭐⭐⭐⭐⭐', title: 'ปีทองของชีวิต งานปัง เงินไหลมาเทมา', desc: 'ปี 2570 ดวงการงานโดดเด่นเป็นพิเศษ มีผู้ใหญ่เมตตา สนับสนุนเต็มที่ เวรไม่หนัก โบนัสและโชคลาภวิ่งเข้าหาแบบไม่ทันตั้งตัว', color: 'แดง–ทอง', lucky: '27, 70' },
  { num: 2, level: 'เฮงมาก ⭐⭐⭐⭐⭐', title: 'สุขภาพแข็งแรง รอยยิ้มสดใสตลอดปี', desc: 'โรคภัยไข้เจ็บไม่กล้าเฉียดใกล้ พลังงานเต็มร้อยทุกเช้า คนรอบข้างใจดี ทำงานร่วมกับใครก็ราบรื่นเหมือนมีผู้ช่วยวิเศษ', color: 'เขียวเหนี่ยวทรัพย์', lucky: '09, 59' },
  { num: 3, level: 'ดีเยี่ยม ⭐⭐⭐⭐', title: 'ดวงเวรเบา คนไข้น่ารัก เพื่อนร่วมงานแสนดี', desc: 'คำอธิษฐานเรื่องความสงบสุขจะเป็นจริง! อะไรที่เคยตึงเครียดจะคลี่คลาย งานที่คั่งค้างจะจบลงด้วยดีแบบงดงาม', color: 'ฟ้าพาสเทล', lucky: '14, 45' },
  { num: 4, level: 'มหาเฮง ⭐⭐⭐⭐⭐', title: 'มีเกณฑ์ได้ลาภลอย หรือของขวัญถูกใจ', desc: 'เตรียมเปิดกระเป๋ารับทรัพย์! มีเกณฑ์ได้รับโชคจากคนใกล้ตัว หรือได้ของรางวัลใหญ่จากกิจกรรมต้นปี 2570', color: 'เหลืองทอง', lucky: '88, 25' },
  { num: 5, level: 'ดีมาก ⭐⭐⭐⭐', title: 'ความรักอบอุ่น ครอบครัวเป็นสุข', desc: 'คนมีคู่จะเข้าใจกันมากขึ้น มีทริปหวานๆ ร่วมกัน ส่วนคนโสดเตรียมตัวให้ดี อาจมีคนน่ารักเข้ามาทักทายในที่ทำงานหรือระหว่างเดินทาง', color: 'ชมพูโรสโกลด์', lucky: '22, 68' },
  { num: 6, level: 'เฮงสุดๆ ⭐⭐⭐⭐⭐', title: 'คิดสิ่งใดสมปรารถนาทุกประการ', desc: 'ปี 2570 เป็นจังหวะฟ้าเปิด แผนที่ตั้งใจไว้ไม่ว่าเรื่องงาน การเรียนต่อ หรือการเก็บเงิน จะสำเร็จเกินความคาดหมาย', color: 'ขาวมุก', lucky: '01, 99' },
  { num: 7, level: 'ดีมาก ⭐⭐⭐⭐', title: 'การเงินคล่องมือ มีเงินเก็บเป็นกอบเป็นกำ', desc: 'รายจ่ายจุกจิกจะลดลง รายรับพิเศษจะเพิ่มขึ้น วางแผนเก็บเงินปี 2570 ได้ตามเป้า มีเงินเหลือไปเที่ยวพักผ่อนสบายใจ', color: 'เขียวมรกต', lucky: '36, 78' },
  { num: 8, level: 'ดีเยี่ยม ⭐⭐⭐⭐⭐', title: 'เสน่ห์เมตตามหานิยม ใครเห็นก็เอ็นดู', desc: 'คำพูดของคุณในปี 2570 จะมีพลังและสร้างรอยยิ้มให้ผู้คน ติดต่อประสานงานเรื่องใดก็ผ่านฉลุยไร้ดราม่า', color: 'ส้มพีช', lucky: '15, 51' },
  { num: 9, level: 'ดีมาก ⭐⭐⭐⭐', title: 'ชีพจรลงเท้า ได้เที่ยวเปิดหูเปิดตา', desc: 'ปีนี้จะได้พักผ่อนชาร์จแบตอย่างคุ้มค่า มีโอกาสได้ไปสถานที่สวยๆ ที่อยากไปมานาน พร้อมได้รูปสวยๆ กลับมาเพียบ', color: 'น้ำเงินกรมท่า', lucky: '19, 64' },
  { num: 10, level: 'มหาเฮง ⭐⭐⭐⭐⭐', title: 'ปัดเป่าอุปสรรค พลิกเรื่องยากเป็นเรื่องง่าย', desc: 'ปัญหาที่เคยกวนใจในปีเก่าจะหายไปเหมือนหิมะละลาย ปี 2570 จะเริ่มต้นใหม่ด้วยความเบาสบายและข่าวดีตั้งแต่ต้นปี', color: 'ม่วงลาเวนเดอร์', lucky: '07, 77' },
  { num: 11, level: 'ดีมาก ⭐⭐⭐⭐', title: 'ไอเดียบรรเจิด สร้างผลงานเข้าตา', desc: 'ความคิดสร้างสรรค์พุ่งพล่าน มีโอกาสได้ริเริ่มสิ่งใหม่ๆ ที่ช่วยให้ทีมทำงานง่ายขึ้น และได้รับคำชื่นชมอย่างล้นหลาม', color: 'เหลืองมัสตาร์ด', lucky: '24, 42' },
  { num: 12, level: 'เฮงมาก ⭐⭐⭐⭐⭐', title: 'กัลยาณมิตรหนุนนำ ไม่เคยเดินลำพัง', desc: 'ไม่ว่าจะเจอภารกิจไหนจะมีทีมที่น่ารักคอยซัพพอร์ตเสมอ ได้มิตรภาพดีๆ ที่พร้อมลุยและหัวเราะไปด้วยกันตลอดปี 2570', color: 'เขียวมินต์', lucky: '11, 33' },
  { num: 13, level: 'ดีเยี่ยม ⭐⭐⭐⭐', title: 'อิ่มท้อง อิ่มใจ มีของอร่อยกินตลอดปี', desc: 'ดวงสายกินมาแรง! มักมีคนซื้อขนมหรือชวนไปเลี้ยงของอร่อยบ่อยๆ จิตใจเบิกบาน แต่แอบกระซิบว่าออกกำลังกายเบาๆ ควบคู่ด้วยจะเพอร์เฟกต์มาก', color: 'ครีมวานิลลา', lucky: '05, 55' },
  { num: 14, level: 'มหาเฮง ⭐⭐⭐⭐⭐', title: 'ก้าวหน้าในหน้าที่การงานอย่างมั่นคง', desc: 'ความขยันและความทุ่มเทที่ผ่านมาจะผลิดอกออกผลในปี 2570 มีโอกาสดีๆ ด้านการเติบโตและผลตอบแทนที่คุ้มค่าเข้ามาหา', color: 'แดงเบอร์กันดี', lucky: '18, 81' },
  { num: 15, level: 'ดีมาก ⭐⭐⭐⭐', title: 'ใจนิ่ง มีสติ รับมือได้ทุกสถานการณ์', desc: 'ปี 2570 คุณจะค้นพบสมดุลระหว่างงานและการพักผ่อน (Work-Life Balance) หลับสบาย ตื่นมาสดชื่น และมีความสุขกับเรื่องเล็กๆ รอบตัว', color: 'เทาเงิน', lucky: '20, 70' },
  { num: 16, level: 'เฮงระดับตำนาน ⭐⭐⭐⭐⭐', title: 'พรวิเศษครบทุกด้าน ทั้งงาน เงิน ความรัก สุขภาพ', desc: 'ใบเซียมซีระดับแรร์! ปี 2570 จะเป็นปีที่คุณหันกลับมามองแล้วยิ้มภูมิใจกับตัวเองที่สุด ขอให้ความสุขอยู่กับคุณทุกวันครับ', color: 'ทองประกาย', lucky: '70, 90' }
];

let currentSiamsi = null;

function openSiamsiModal() {
  closeWishCard();
  resetSiamsi();
  document.getElementById('siamsi-modal').classList.remove('hidden');
}

function closeSiamsiModal() {
  const el = document.getElementById('siamsi-modal');
  if (el) el.classList.add('hidden');
}

function resetSiamsi() {
  const cup = document.getElementById('siamsi-cup');
  const btn = document.getElementById('btn-shake-siamsi');
  if (cup) cup.classList.remove('shaking');
  if (btn) { btn.disabled = false; btn.textContent = '🎋 เขย่ากระบอกเซียมซี!'; }
  const statusEl = document.getElementById('siamsi-status-text');
  if (statusEl) statusEl.textContent = 'ตั้งจิตอธิษฐานถึงปีใหม่ 2570 แล้วกดเขย่าได้เลยครับ ✨';
  document.getElementById('siamsi-cup-stage').classList.remove('hidden');
  document.getElementById('siamsi-result-stage').classList.add('hidden');
}

function playSiamsiRattle() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (let i = 0; i < 6; i++) {
      const t = audioCtx.currentTime + i * 0.14;
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 + (i % 3) * 90, t);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.09);
    }
  } catch (e) {}
}

function shakeSiamsi() {
  const cup = document.getElementById('siamsi-cup');
  const btn = document.getElementById('btn-shake-siamsi');
  const statusEl = document.getElementById('siamsi-status-text');
  if (!cup || !btn) return;

  btn.disabled = true;
  btn.textContent = '⏳ กำลังเขย่าเสี่ยงทาย...';
  if (statusEl) statusEl.textContent = 'กำลังเสี่ยงทายใบเซียมซีปีใหม่ 2570...';
  cup.classList.add('shaking');
  playSiamsiRattle();

  setTimeout(async function() {
    cup.classList.remove('shaking');
    currentSiamsi = SIAMSI_LIST[Math.floor(Math.random() * SIAMSI_LIST.length)];

    await renderSiamsiCanvas(currentSiamsi);
    document.getElementById('siamsi-cup-stage').classList.add('hidden');
    document.getElementById('siamsi-result-stage').classList.remove('hidden');
    launchConfetti();
  }, 1150);
}

async function renderSiamsiCanvas(s) {
  const canvas = document.getElementById('siamsi-canvas');
  if (!canvas || !s) return null;
  canvas.width = 900; canvas.height = 1200;
  const ctx = canvas.getContext('2d');

  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (e) {}
  }
  const logoImg = await ensureLogoLoaded();

  const grad = ctx.createLinearGradient(0, 0, 900, 1200);
  grad.addColorStop(0, '#d62828'); grad.addColorStop(0.5, '#b5172a'); grad.addColorStop(1, '#800f2f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 900, 1200);

  traceRoundRect(ctx, 36, 36, 828, 1128, 32); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 6; ctx.stroke();
  traceRoundRect(ctx, 52, 52, 796, 1096, 24); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.stroke();

  ctx.beginPath(); ctx.arc(450, 140, 68, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
  if (logoImg) { try { ctx.drawImage(logoImg, 396, 86, 108, 108); } catch (e) {} }

  ctx.fillStyle = '#fff3b0'; ctx.font = 'bold 34px Prompt, sans-serif';
  fillTextCentered(ctx, '🎋 เซียมซีมงคลปีใหม่ 2570 🎋', 450, 260, 760);
  ctx.fillStyle = '#ffffff'; ctx.font = '500 24px Prompt, sans-serif';
  fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล', 450, 300, 700);

  traceRoundRect(ctx, 80, 345, 740, 660, 28); ctx.fillStyle = '#fffdf5'; ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.stroke();

  traceRoundRect(ctx, 300, 322, 300, 48, 24); ctx.fillStyle = '#1b8a5a'; ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px Prompt, sans-serif';
  fillTextCentered(ctx, 'ใบที่ ' + s.num + ' • ' + s.level.split(' ')[0], 450, 354, 280);

  ctx.fillStyle = '#f59e0b'; ctx.font = '28px sans-serif';
  fillTextCentered(ctx, s.level.split(' ')[1] || '⭐⭐⭐⭐⭐', 450, 422, 400);

  ctx.fillStyle = '#c1121f'; ctx.font = 'bold 34px Prompt, sans-serif';
  const titleLines = wrapThaiText(ctx, s.title, 640);
  titleLines.forEach(function(l, idx) { fillTextCentered(ctx, l, 450, 490 + idx * 46, 660); });

  ctx.fillStyle = '#1e293b'; ctx.font = '400 28px Prompt, sans-serif';
  const descLines = wrapThaiText(ctx, s.desc, 640);
  const descStart = 595 + (titleLines.length - 1) * 35;
  descLines.forEach(function(l, idx) { fillTextCentered(ctx, l, 450, descStart + idx * 44, 660); });

  traceRoundRect(ctx, 120, 885, 660, 82, 18); ctx.fillStyle = '#fff3d6'; ctx.fill();
  ctx.fillStyle = '#1d3557'; ctx.font = 'bold 24px Prompt, sans-serif';
  fillTextCentered(ctx, '🎨 สีมงคล: ' + s.color + '   |   🍀 เลขนำโชค: ' + s.lucky, 450, 934, 620);

  ctx.fillStyle = '#fff3b0'; ctx.font = '22px Prompt, sans-serif';
  fillTextCentered(ctx, '✨ สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่ รพ.ศรีวิไล 2570 ✨', 450, 1085, 780);

  const imgEl = document.getElementById('siamsi-result-img');
  if (imgEl) imgEl.src = canvas.toDataURL('image/jpeg', 0.95);
  return canvas;
}

async function downloadSiamsiPNG() {
  if (!currentSiamsi) return;
  const canvas = await renderSiamsiCanvas(currentSiamsi);
  if (canvas) {
    await smartSaveCanvas(canvas, 'SWL-Siamsi-2570-No' + currentSiamsi.num + '.png', 'เซียมซีมงคล 2570 รพ.ศรีวิไล');
  }
}

// ==========================================
// 8. กิจกรรมโฟโต้บูธคริสต์มาส & ปีใหม่ 2570 (1 / 2 / 3 ภาพ)
// ==========================================
let pbStream = null;
let pbFacingMode = 'user';
let pbSelectedLayout = 'strip3';
let pbSelectedFrame = 'midnight';
let pbTimerEnabled = true;
let pbShots = [];
let pbIsCapturingSeq = false;
let pbSeqCancelToken = 0;

const PB_LAYOUT_CONFIG = {
  single:    { shots: 1, w: 900, h: 1200 },
  strip2:    { shots: 2, w: 750, h: 1350 },
  strip3:    { shots: 3, w: 600, h: 1800 },
  strip3mid: { shots: 3, w: 600, h: 1800 }
};

const PB_THEMES = {
  midnight: {
    bgStops: ['#07142b', '#0d2552', '#061124'],
    border: '#ffd166',
    slotBorder: '#ffe082',
    sparkle: 'rgba(255, 232, 160, 0.65)',
    bokeh: '120, 180, 255',
    titleColor: '#ffd166',
    subColor: '#ffffff',
    accentColor: '#90e0ef',
    iconsTop: ['🎆', '✨'],
    iconsBottom: ['🎄', '🎁']
  },
  classic: {
    bgStops: ['#c1121f', '#9b0f1b', '#6a040f'],
    border: '#ffd166',
    slotBorder: '#fff3b0',
    sparkle: 'rgba(255, 255, 255, 0.5)',
    bokeh: '255, 215, 110',
    titleColor: '#fff3b0',
    subColor: '#ffffff',
    accentColor: '#ffe082',
    iconsTop: ['🎄', '❄️'],
    iconsBottom: ['🎅', '🎁']
  },
  gold2570: {
    bgStops: ['#2c1e0f', '#4a3214', '#1f150a'],
    border: '#ffd166',
    slotBorder: '#ffe699',
    sparkle: 'rgba(255, 215, 100, 0.65)',
    bokeh: '255, 209, 102',
    titleColor: '#ffd166',
    subColor: '#fff8e7',
    accentColor: '#f4a261',
    iconsTop: ['✨', '🥂'],
    iconsBottom: ['🎆', '🌟']
  },
  polaroid: {
    bgStops: ['#fffdf7', '#fff6e5', '#fdebd2'],
    border: '#f4a261',
    slotBorder: '#e9c46a',
    sparkle: 'rgba(230, 57, 70, 0.25)',
    bokeh: '255, 175, 185',
    titleColor: '#c1121f',
    subColor: '#1b8a5a',
    accentColor: '#e76f51',
    iconsTop: ['🎀', '🎄'],
    iconsBottom: ['⛄', '✨']
  },
  santa: {
    bgStops: ['#1b6e49', '#124e35', '#0a3322'],
    border: '#e63946',
    slotBorder: '#ffd166',
    sparkle: 'rgba(255, 245, 190, 0.55)',
    bokeh: '120, 235, 175',
    titleColor: '#ffe082',
    subColor: '#ffffff',
    accentColor: '#ff99a3',
    iconsTop: ['🎅', '⛄'],
    iconsBottom: ['🔔', '🎁']
  }
};

function getPbRequiredShots() {
  return (PB_LAYOUT_CONFIG[pbSelectedLayout] || PB_LAYOUT_CONFIG.strip3).shots;
}

function openPhotoBooth() {
  closeWishCard();
  pbShots = [];
  pbIsCapturingSeq = false;
  pbSeqCancelToken++;

  const timerBtn = document.getElementById('btn-pb-timer');
  if (timerBtn) {
    timerBtn.textContent = pbTimerEnabled ? '⏱️ 3วิ: เปิด' : '⏱️ 3วิ: ปิด';
    timerBtn.classList.toggle('active', pbTimerEnabled);
  }

  document.getElementById('photobooth-modal').classList.remove('hidden');
  updatePbLayoutUI();
  updatePbFrameButtons();
  showPbCameraMode();
  startPbCamera();
}

function closePhotoBooth() {
  pbSeqCancelToken++;
  pbIsCapturingSeq = false;
  stopPbCamera();
  pbShots = [];
  const el = document.getElementById('photobooth-modal');
  if (el) el.classList.add('hidden');
}

function stopPbCamera() {
  if (pbStream) {
    pbStream.getTracks().forEach(function(t) { t.stop(); });
    pbStream = null;
  }
  const video = document.getElementById('pb-video');
  if (video) video.srcObject = null;
}

async function startPbCamera() {
  stopPbCamera();
  const video = document.getElementById('pb-video');
  const fallback = document.getElementById('pb-fallback');
  const fallbackMsg = document.getElementById('pb-fallback-msg');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    fallbackMsg.textContent = 'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณาเลือกรูปจากเครื่องแทนครับ';
    fallback.classList.remove('hidden');
    return;
  }

  try {
    pbStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: pbFacingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    });
    video.srcObject = pbStream;
    video.classList.toggle('mirrored', pbFacingMode === 'user');
    fallback.classList.add('hidden');
    await video.play();
  } catch (err) {
    console.warn('Camera error:', err);
    fallbackMsg.textContent = 'ไม่สามารถเข้าถึงกล้องได้ (หรือยังไม่ได้อนุญาต) สามารถเลือกรูปจากเครื่องมาใส่กรอบแทนได้ครับ';
    fallback.classList.remove('hidden');
  }
}

function switchPbCamera() {
  if (pbIsCapturingSeq) return;
  pbFacingMode = pbFacingMode === 'user' ? 'environment' : 'user';
  startPbCamera();
}

function togglePbTimer() {
  pbTimerEnabled = !pbTimerEnabled;
  const btn = document.getElementById('btn-pb-timer');
  if (btn) {
    btn.textContent = pbTimerEnabled ? '⏱️ 3วิ: เปิด' : '⏱️ 3วิ: ปิด';
    btn.classList.toggle('active', pbTimerEnabled);
  }
}

function selectPbLayout(layoutKey) {
  if (pbIsCapturingSeq || !PB_LAYOUT_CONFIG[layoutKey]) return;
  pbSelectedLayout = layoutKey;
  updatePbLayoutUI();

  const req = getPbRequiredShots();
  if (pbShots.length >= req) {
    showPbResultMode();
  } else {
    showPbCameraMode();
    if (!pbStream) startPbCamera();
  }
}

function updatePbLayoutUI() {
  document.querySelectorAll('#pb-layout-options .opt-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.layout === pbSelectedLayout);
  });

  const stage = document.getElementById('pb-stage');
  const thumbsBar = document.getElementById('pb-thumbs-bar');
  const isSingle = pbSelectedLayout === 'single';
  if (stage) stage.classList.toggle('mode-multi', !isSingle);
  if (thumbsBar) thumbsBar.classList.toggle('hidden', isSingle);

  renderPbThumbnails();
  drawPbOverlayPreview();
}

function selectPbFrame(frameKey) {
  if (!PB_THEMES[frameKey]) return;
  pbSelectedFrame = frameKey;
  updatePbFrameButtons();
  drawPbOverlayPreview();
  if (pbShots.length >= getPbRequiredShots()) {
    renderPbFinalCanvas();
  }
}

function updatePbFrameButtons() {
  document.querySelectorAll('#pb-template-options .opt-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.frame === pbSelectedFrame);
  });
}

function renderPbThumbnails() {
  const req = getPbRequiredShots();
  const listEl = document.getElementById('pb-thumbs-list');
  const badgeEl = document.getElementById('pb-shot-badge');
  const undoBtn = document.getElementById('btn-pb-undo');

  if (badgeEl) {
    if (req === 1) {
      badgeEl.classList.add('hidden');
    } else {
      badgeEl.classList.remove('hidden');
      const nextNum = Math.min(pbShots.length + 1, req);
      badgeEl.textContent = '📸 ช็อตที่ ' + nextNum + ' / ' + req;
    }
  }

  if (undoBtn) undoBtn.classList.toggle('hidden', pbShots.length === 0 || pbIsCapturingSeq);

  if (!listEl) return;
  listEl.innerHTML = '';
  for (let i = 0; i < req; i++) {
    const slot = document.createElement('div');
    slot.className = 'pb-thumb-slot' + (pbShots[i] ? ' filled' : '');
    if (pbShots[i]) {
      const img = document.createElement('img');
      img.src = pbShots[i].toDataURL('image/jpeg', 0.5);
      slot.appendChild(img);
    } else {
      slot.textContent = String(i + 1);
    }
    listEl.appendChild(slot);
  }
}

function undoLastPbShot() {
  if (pbIsCapturingSeq || pbShots.length === 0) return;
  pbShots.pop();
  renderPbThumbnails();
}

async function drawPbOverlayPreview() {
  const overlay = document.getElementById('pb-overlay-canvas');
  if (!overlay) return;
  const ctx = overlay.getContext('2d');
  const logoImg = await ensureLogoLoaded();

  if (pbSelectedLayout === 'single') {
    overlay.width = 900; overlay.height = 1200;
    ctx.clearRect(0, 0, 900, 1200);
    drawSingleFrame(ctx, pbSelectedFrame, logoImg);
  } else {
    overlay.width = 800; overlay.height = 600;
    ctx.clearRect(0, 0, 800, 600);
    const t = PB_THEMES[pbSelectedFrame] || PB_THEMES.midnight;
    ctx.strokeStyle = t.slotBorder;
    ctx.lineWidth = 8;
    traceRoundRect(ctx, 22, 22, 756, 556, 32);
    ctx.stroke();
  }
}

function playPbBeep(freq, duration) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + duration + 0.02);
  } catch (e) {}
}

function waitMs(ms) {
  return new Promise(function(resolve) { setTimeout(resolve, ms); });
}

async function triggerPbCapture() {
  const video = document.getElementById('pb-video');
  if (!pbStream || !video || video.readyState < 2) {
    document.getElementById('pb-file-input').click();
    return;
  }
  if (pbIsCapturingSeq) return;

  const req = getPbRequiredShots();
  const shutterBtn = document.getElementById('btn-pb-shutter');
  const cd = document.getElementById('pb-countdown');
  const token = ++pbSeqCancelToken;

  pbIsCapturingSeq = true;
  if (shutterBtn) shutterBtn.disabled = true;
  renderPbThumbnails();

  try {
    if (!pbTimerEnabled) {
      captureOneShotFromVideo();
      if (pbShots.length >= req) showPbResultMode();
    } else {
      while (pbShots.length < req) {
        if (token !== pbSeqCancelToken) return;
        renderPbThumbnails();
        cd.classList.remove('hidden');
        for (let c = 3; c >= 1; c--) {
          if (token !== pbSeqCancelToken) { cd.classList.add('hidden'); return; }
          cd.textContent = c;
          playPbBeep(620, 0.12);
          await waitMs(850);
        }
        cd.classList.add('hidden');
        if (token !== pbSeqCancelToken) return;

        captureOneShotFromVideo();
        if (pbShots.length < req) await waitMs(750);
      }
      if (token === pbSeqCancelToken && pbShots.length >= req) showPbResultMode();
    }
  } finally {
    pbIsCapturingSeq = false;
    if (shutterBtn) shutterBtn.disabled = false;
    if (cd) cd.classList.add('hidden');
    renderPbThumbnails();
  }
}

function captureOneShotFromVideo() {
  const video = document.getElementById('pb-video');
  const isSingle = pbSelectedLayout === 'single';
  const rawW = isSingle ? 1200 : 1280;
  const rawH = isSingle ? 1600 : 960;

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = rawW;
  rawCanvas.height = rawH;
  const rctx = rawCanvas.getContext('2d');

  playPbBeep(1040, 0.16);
  const flash = document.getElementById('pb-flash');
  if (flash) {
    flash.classList.add('active');
    setTimeout(function() { flash.classList.remove('active'); }, 180);
  }

  rctx.save();
  if (pbFacingMode === 'user') {
    rctx.translate(rawW, 0);
    rctx.scale(-1, 1);
  }
  drawCoverMediaAt(rctx, video, video.videoWidth || rawW, video.videoHeight || rawH, 0, 0, rawW, rawH);
  rctx.restore();

  pbShots.push(rawCanvas);
  renderPbThumbnails();
}

function handlePbFileUpload(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (!files.length) return;

  const req = getPbRequiredShots();
  if (pbShots.length >= req) pbShots = [];

  const toLoad = files.slice(0, req - pbShots.length);
  let loadedCount = 0;

  toLoad.forEach(function(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = 960;
        rawCanvas.height = 960;
        const rctx = rawCanvas.getContext('2d');
        drawCoverMediaAt(rctx, img, img.width, img.height, 0, 0, 960, 960);
        pbShots.push(rawCanvas);
        loadedCount++;
        renderPbThumbnails();
        if (loadedCount === toLoad.length && pbShots.length >= req) {
          showPbResultMode();
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function showPbCameraMode() {
  document.getElementById('pb-camera-wrap').classList.remove('hidden');
  document.getElementById('pb-result-wrap').classList.add('hidden');
  document.getElementById('pb-live-controls').classList.remove('hidden');
  document.getElementById('pb-result-controls').classList.add('hidden');
  renderPbThumbnails();
}

function showPbResultMode() {
  renderPbFinalCanvas();
  document.getElementById('pb-camera-wrap').classList.add('hidden');
  document.getElementById('pb-result-wrap').classList.remove('hidden');
  document.getElementById('pb-live-controls').classList.add('hidden');
  document.getElementById('pb-result-controls').classList.remove('hidden');
  launchConfetti();
}

function retakePbPhoto() {
  pbShots = [];
  showPbCameraMode();
  if (!pbStream) startPbCamera();
}

async function downloadPbPhoto() {
  const resCanvas = document.getElementById('pb-result-canvas');
  if (!resCanvas || pbShots.length < getPbRequiredShots()) return;
  await renderPbFinalCanvas();
  await smartSaveCanvas(
    resCanvas,
    'SWL-PhotoBooth-2570-' + pbSelectedLayout + '-' + pbSelectedFrame + '.png',
    'โฟโต้บูธ รพ.ศรีวิไล 2570'
  );
}

// ตัวช่วยวาด Canvas
function traceRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverMediaAt(ctx, media, srcW, srcH, dx, dy, dw, dh) {
  const srcRatio = srcW / srcH;
  const dstRatio = dw / dh;
  let sx = 0, sy = 0, sw = srcW, sh = srcH;
  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(media, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedPhotoSlot(ctx, imgCanvas, x, y, w, h, r, borderColor) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.clip();
  if (imgCanvas) drawCoverMediaAt(ctx, imgCanvas, imgCanvas.width, imgCanvas.height, x, y, w, h);
  ctx.restore();

  ctx.save();
  traceRoundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = borderColor || '#ffd166';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

function drawPbLogoCircle(ctx, cx, cy, radius, logoImg, borderColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = borderColor || '#ffd166';
  ctx.stroke();
  if (logoImg) {
    const size = radius * 1.6;
    try { ctx.drawImage(logoImg, cx - size / 2, cy - size / 2, size, size); } catch (e) {}
  }
  ctx.restore();
}

function paintStripBackground(ctx, w, h, theme) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, theme.bgStops[0]);
  grad.addColorStop(0.5, theme.bgStops[1]);
  grad.addColorStop(1, theme.bgStops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 12; i++) {
    const bx = ((i * 197 + 60) % (w - 40)) + 20;
    const by = ((i * 263 + 80) % (h - 60)) + 30;
    const br = 45 + (i % 4) * 28;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + theme.bokeh + ', 0.14)';
    ctx.fill();
  }

  ctx.fillStyle = theme.sparkle;
  ctx.font = '24px sans-serif';
  for (let j = 0; j < 26; j++) {
    const sx = ((j * 131 + 25) % (w - 30)) + 15;
    const sy = ((j * 173 + 35) % (h - 40)) + 20;
    ctx.fillText(j % 2 === 0 ? '\u2728' : '\u2744', sx, sy);
  }

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);
}

// ประกอบภาพผลลัพธ์ตามเลย์เอาต์และธีมที่เลือก
async function renderPbFinalCanvas() {
  const resCanvas = document.getElementById('pb-result-canvas');
  if (!resCanvas || pbShots.length < getPbRequiredShots()) return;

  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (e) {}
  }
  const logoImg = await ensureLogoLoaded();

  const cfg = PB_LAYOUT_CONFIG[pbSelectedLayout] || PB_LAYOUT_CONFIG.strip3;
  const theme = PB_THEMES[pbSelectedFrame] || PB_THEMES.midnight;
  const scale = 2; // ขยายความละเอียด 2 เท่า (สตริป 3 ภาพ = 1200x3600 px)

  resCanvas.width = cfg.w * scale;
  resCanvas.height = cfg.h * scale;
  const ctx = resCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, cfg.w, cfg.h);

  if (pbSelectedLayout === 'single') {
    drawCoverMediaAt(ctx, pbShots[0], pbShots[0].width, pbShots[0].height, 0, 0, 900, 1200);
    drawSingleFrame(ctx, pbSelectedFrame, logoImg);
  } else {
    paintStripBackground(ctx, cfg.w, cfg.h, theme);

    if (pbSelectedLayout === 'strip2') {
      drawPbLogoCircle(ctx, 375, 86, 44, logoImg, theme.border);
      ctx.fillStyle = theme.titleColor; ctx.font = 'bold 30px Prompt, sans-serif';
      fillTextCentered(ctx, 'Merry Christmas & Happy New Year 2570', 375, 166, 680);

      drawRoundedPhotoSlot(ctx, pbShots[0], 45, 194, 660, 465, 28, theme.slotBorder);
      drawRoundedPhotoSlot(ctx, pbShots[1], 45, 686, 660, 465, 28, theme.slotBorder);

      ctx.font = '44px sans-serif';
      fillTextCentered(ctx, theme.iconsBottom[0], 95, 1260);
      fillTextCentered(ctx, theme.iconsBottom[1], 655, 1260);

      ctx.fillStyle = theme.titleColor; ctx.font = 'bold 34px Prompt, sans-serif';
      fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล ประจำปี 2570', 375, 1244, 520);
      ctx.fillStyle = theme.subColor; ctx.font = '500 22px Prompt, sans-serif';
      fillTextCentered(ctx, '✨ ความสุขและรอยยิ้มส่งท้ายปีเก่า ต้อนรับปีใหม่ ✨', 375, 1288, 660);

    } else if (pbSelectedLayout === 'strip3') {
      drawPbLogoCircle(ctx, 300, 88, 46, logoImg, theme.border);
      ctx.font = '44px sans-serif';
      fillTextCentered(ctx, theme.iconsTop[0], 92, 102);
      fillTextCentered(ctx, theme.iconsTop[1], 508, 102);

      ctx.fillStyle = theme.titleColor; ctx.font = 'bold 54px Prompt, sans-serif';
      fillTextCentered(ctx, '2570', 300, 192, 500);
      ctx.fillStyle = theme.subColor; ctx.font = '600 20px Prompt, sans-serif';
      fillTextCentered(ctx, 'MERRY CHRISTMAS & HAPPY NEW YEAR', 300, 224, 520);

      drawRoundedPhotoSlot(ctx, pbShots[0], 42, 250, 516, 420, 28, theme.slotBorder);
      drawRoundedPhotoSlot(ctx, pbShots[1], 42, 698, 516, 420, 28, theme.slotBorder);
      drawRoundedPhotoSlot(ctx, pbShots[2], 42, 1146, 516, 420, 28, theme.slotBorder);

      ctx.font = '46px sans-serif';
      fillTextCentered(ctx, theme.iconsBottom[0], 92, 1692);
      fillTextCentered(ctx, theme.iconsBottom[1], 508, 1692);

      ctx.fillStyle = theme.titleColor; ctx.font = 'bold 32px Prompt, sans-serif';
      fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล', 300, 1665, 420);
      ctx.fillStyle = theme.subColor; ctx.font = '500 21px Prompt, sans-serif';
      fillTextCentered(ctx, 'สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่', 300, 1705, 440);
      ctx.fillStyle = theme.accentColor; ctx.font = '500 18px Prompt, sans-serif';
      fillTextCentered(ctx, 'SWL PHOTOBOOTH • 2027', 300, 1742, 440);

    } else if (pbSelectedLayout === 'strip3mid') {
      drawRoundedPhotoSlot(ctx, pbShots[0], 42, 48, 516, 420, 28, theme.slotBorder);

      drawPbLogoCircle(ctx, 300, 548, 48, logoImg, theme.border);
      ctx.font = '48px sans-serif';
      fillTextCentered(ctx, theme.iconsTop[0], 94, 645);
      fillTextCentered(ctx, theme.iconsTop[1], 506, 645);

      ctx.fillStyle = theme.titleColor; ctx.font = 'bold 74px Prompt, sans-serif';
      fillTextCentered(ctx, '2570', 300, 672, 420);

      ctx.fillStyle = theme.subColor; ctx.font = '600 22px Prompt, sans-serif';
      fillTextCentered(ctx, 'HAPPY NEW YEAR CELEBRATION', 300, 718, 520);

      ctx.fillStyle = theme.accentColor; ctx.font = 'bold 26px Prompt, sans-serif';
      fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล', 300, 764, 480);

      ctx.strokeStyle = theme.border; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(150, 792); ctx.lineTo(450, 792); ctx.stroke();

      drawRoundedPhotoSlot(ctx, pbShots[1], 42, 826, 516, 420, 28, theme.slotBorder);
      drawRoundedPhotoSlot(ctx, pbShots[2], 42, 1274, 516, 420, 28, theme.slotBorder);

      ctx.fillStyle = theme.titleColor; ctx.font = '600 21px Prompt, sans-serif';
      fillTextCentered(ctx, '🎄 สุขสันต์วันคริสต์มาสและสวัสดีปีใหม่ 2570 ✨', 300, 1748, 520);
    }
  }

  const resImg = document.getElementById('pb-result-img');
  if (resImg) resImg.src = resCanvas.toDataURL('image/jpeg', 0.95);
}

function drawSingleFrame(ctx, frameKey, logoImg) {
  const theme = PB_THEMES[frameKey] || PB_THEMES.midnight;
  ctx.save();

  if (frameKey === 'polaroid') {
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, 900, 56);
    ctx.fillRect(0, 0, 56, 1200);
    ctx.fillRect(844, 0, 56, 1200);
    ctx.fillRect(0, 955, 900, 245);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.strokeRect(56, 56, 788, 899);

    drawPbLogoCircle(ctx, 145, 1078, 56, logoImg, '#f4a261');
    ctx.textAlign = 'left';
    if ('direction' in ctx) ctx.direction = 'ltr';
    ctx.fillStyle = '#c1121f'; ctx.font = 'bold 34px Prompt, sans-serif';
    ctx.fillText('สุขสันต์วันคริสต์มาส & ปีใหม่ 2570', 228, 1062, 620);
    ctx.fillStyle = '#1b8a5a'; ctx.font = '600 26px Prompt, sans-serif';
    ctx.fillText('ความทรงจำดีๆ @ โรงพยาบาลศรีวิไล 🎄✨', 228, 1110, 620);
    ctx.font = '50px sans-serif';
    fillTextCentered(ctx, '🎀', 812, 92);
  } else {
    ctx.strokeStyle = theme.bgStops[0]; ctx.lineWidth = 44; ctx.strokeRect(22, 22, 856, 1156);
    ctx.strokeStyle = theme.border; ctx.lineWidth = 6; ctx.strokeRect(44, 44, 812, 1112);

    const g = ctx.createLinearGradient(0, 960, 0, 1200);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.45, theme.bgStops[1]);
    g.addColorStop(1, theme.bgStops[2]);
    ctx.fillStyle = g;
    ctx.fillRect(44, 960, 812, 196);

    ctx.font = '58px sans-serif';
    fillTextCentered(ctx, theme.iconsTop[0], 106, 118);
    fillTextCentered(ctx, theme.iconsTop[1], 794, 118);
    fillTextCentered(ctx, theme.iconsBottom[0], 106, 1102);
    fillTextCentered(ctx, theme.iconsBottom[1], 794, 1102);

    drawPbLogoCircle(ctx, 450, 98, 52, logoImg, theme.border);

    ctx.fillStyle = theme.titleColor; ctx.font = 'bold 36px Prompt, sans-serif';
    fillTextCentered(ctx, 'Merry Christmas & Happy New Year 2570', 450, 1076, 700);
    ctx.fillStyle = theme.subColor; ctx.font = '600 26px Prompt, sans-serif';
    fillTextCentered(ctx, 'โรงพยาบาลศรีวิไล', 450, 1124, 650);
  }
  ctx.restore();
}
