import { BRAND_CONFIG, DEFAULT_PHOTOS, HOLIDAY_YEAR, THEMES } from './config.js';
import { state } from './state.js';
import { createAudioEngine } from './audio.js';
import { createStardustOverlay } from './stardust.js';
import { createTreeScene, SPIRAL_TURNS, TREE_BASE_RADIUS, TREE_HEIGHT } from './scene.js';
import { createPolaroidManager } from './polaroids.js';
import { createGalleryEditor } from './gallery-editor.js';
import { createCloudPanel } from './cloud-panel.js';
import { createGestureController } from './gestures.js';
import { saveCurrentImage } from './save-image.js';
import { createDemoController, isDemoMode } from './demo.js';

const THREE = window.THREE;

// DOM References
const container = document.getElementById('scene-container');
const bgWarmEl = document.getElementById('bg-warm');
const bgAuroraEl = document.getElementById('bg-aurora');
const stardustCanvas = document.getElementById('stardust-canvas');
const entryKicker = document.getElementById('entry-kicker');
const entryDesc = document.getElementById('entry-desc');
const entryScreen = document.getElementById('entry-screen');
const btnEnterMagic = document.getElementById('btn-enter-magic');
const titleText = document.getElementById('title-text');
const themeBar = document.getElementById('theme-bar');
const marqueeTrack = document.getElementById('marquee-track');
const statusDot = document.getElementById('status-dot');
const statusLabel = document.getElementById('status-label');
const statusSub = document.getElementById('status-sub');
const camBox = document.getElementById('cam-box');
const camToggleBtn = document.getElementById('cam-toggle-btn');
const camVideo = document.getElementById('cam-video');
const camOverlay = document.getElementById('cam-overlay');
const snowflakeIcon = document.getElementById('snowflake-icon');
const gestureBubble = document.getElementById('gesture-bubble');
const gestureBubbleEmoji = document.getElementById('gesture-bubble-emoji');
const gestureBubbleLabel = document.getElementById('gesture-bubble-label');
const galleryPill = document.getElementById('gallery-pill');
const galleryCounter = document.getElementById('gallery-counter');
const btnFlipCard = document.getElementById('btn-flip-card');
const btnQuickReplace = document.getElementById('btn-quick-replace');
const btnMode = document.getElementById('btn-mode');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnFirework = document.getElementById('btn-firework');
const btnDust = document.getElementById('btn-dust');
const btnUpload = document.getElementById('btn-upload');
const btnSfx = document.getElementById('btn-sfx');
const btnMusic = document.getElementById('btn-music');
const btnReset = document.getElementById('btn-reset');
const btnGuide = document.getElementById('btn-guide');
const btnCloud = document.getElementById('btn-cloud');
const btnSave = document.getElementById('btn-save');
const cloudModal = document.getElementById('cloud-modal');
const btnTrackNext = document.getElementById('btn-track-next');
const btnUploadAudio = document.getElementById('btn-upload-audio');
const audioInput = document.getElementById('audio-input');
const musicTrackNameEl = document.getElementById('music-track-name');
const photoInput = document.getElementById('photo-input');
const singlePhotoInput = document.getElementById('single-photo-input');
const dropOverlay = document.getElementById('drop-overlay');
const albumDrawer = document.getElementById('album-drawer');
const albumGrid = document.getElementById('album-grid');
const albumStatus = document.getElementById('album-status');
const albumClose = document.getElementById('album-close');
const btnAlbumBatch = document.getElementById('btn-album-batch');
const btnAlbumReset = document.getElementById('btn-album-reset');
const guideModal = document.getElementById('guide-modal');
const guideClose = document.getElementById('guide-close');
const toastEl = document.getElementById('toast');

if (entryKicker) {
  entryKicker.textContent = `✦ ${HOLIDAY_YEAR} WINTER WONDERLAND ✦`;
}
['entry-brand-crest', 'brand-stage-crest'].forEach((id) => {
  const el = document.getElementById(id);
  if (!el || !BRAND_CONFIG) return;
  el.href = BRAND_CONFIG.href;
  el.setAttribute('aria-label', BRAND_CONFIG.ariaLabel);
  const img = el.querySelector('img');
  if (img) {
    img.src = BRAND_CONFIG.wordmarkSrc;
    img.alt = BRAND_CONFIG.name;
  }
});
if (entryDesc) {
  entryDesc.innerHTML =
    `雪夜松枝、温暖木屋与 ${DEFAULT_PHOTOS.length} 张冬日拍立得明信片已就绪<br />` +
    '轻点下方，点亮四款 3D 魔法圣诞树（支持随时换上你的本地照片）';
}

let toastTimer = null;
function showToast(msg, duration = 2600) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration);
}

function updateStatus(label, sub, isMagic) {
  statusLabel.textContent = label;
  statusSub.textContent = sub;
  statusDot.classList.toggle('magic', !!isMagic);
}

// Core Modules
const audio = createAudioEngine({
  btnMusic,
  btnSfx,
  btnTrackNext,
  btnUploadAudio,
  audioInput,
  musicTrackNameEl,
  showToast,
});

const stardust = createStardustOverlay(stardustCanvas);
const treeScene = createTreeScene(container);
// 烟花声画同步：每发弹体升空时咻声，炸裂瞬间爆响 + 噼啪余音
treeScene.setSoundHooks({
  onLaunch: (flightTime) => audio.playSfx('firework-launch', flightTime),
  onBurst: () => audio.playSfx('firework-burst'),
});
const polaroidMgr = createPolaroidManager({
  photoGroup: treeScene.photoGroup,
  renderer: treeScene.renderer,
  TREE_HEIGHT,
  TREE_BASE_RADIUS,
  SPIRAL_TURNS,
  galleryCounter,
});

// 迪士尼式错落齐射：一发主弹 + 两到三发副弹依次升空，金彩交替
function triggerCelebrationFireworks() {
  const shots = 4 + Math.floor(Math.random() * 2); // 4–5 发齐射，画面更饱满
  // 每轮齐射编排一组不同花型，避免全是同一种；开场用大丽花双层球抢眼
  const shells = ['dahlia', 'chrysanthemum', 'ring', 'palm', 'glitter', 'peony'];
  for (let i = 0; i < shots; i++) {
    setTimeout(() => {
      const x = (Math.random() - 0.5) * (i === 0 ? 8 : 13);
      const y = 4.2 + Math.random() * 4.6;
      const z = (Math.random() - 0.5) * 5 - 2;
      const isGold = i > 0 && Math.random() < 0.35;
      // 非金色弹显式指定花型，形成「双层球 + 菊花 + 光环 + 棕榈」的层次编排
      treeScene.spawnFirework(x, y, z, {
        gold: isGold,
        shell: isGold ? undefined : shells[i % shells.length],
      });
    }, i * (150 + Math.random() * 90));
  }
}

// Theme Switcher
function applyTheme(themeKey, silent) {
  if (!THEMES[themeKey]) return;
  state.theme = themeKey;
  const cfg = THEMES[themeKey];

  document.body.setAttribute('data-theme', themeKey);
  titleText.textContent = cfg.title;
  marqueeTrack.textContent = cfg.marquee;

  treeScene.applyThemeToScene(themeKey);

  themeBar.querySelectorAll('.theme-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === themeKey);
  });

  if (!silent) {
    audio.playSfx('theme');
    showToast('已切换主题：' + cfg.name + ' ✨');
    treeScene.spawnFirework((Math.random() - 0.5) * 6, 5.0, -1);
  }
}

themeBar.addEventListener('click', (e) => {
  const btn = e.target.closest('.theme-pill');
  if (!btn) return;
  applyTheme(btn.dataset.theme, false);
});

applyTheme('classic', true);

const galleryEditor = createGalleryEditor({
  polaroidMgr,
  audio,
  showToast,
  drawerEl: albumDrawer,
  drawerGridEl: albumGrid,
  drawerStatusEl: albumStatus,
  drawerCloseBtn: albumClose,
  btnBatchUpload: btnAlbumBatch,
  btnResetAlbum: btnAlbumReset,
  batchInput: photoInput,
  singleInput: singlePhotoInput,
  dropOverlayEl: dropOverlay,
  btnQuickReplaceCurrent: btnQuickReplace,
});
galleryEditor.init();

// Cloud sync: phone sign-in, private gallery backup/restore, AI wishes.
const cloudPanel = createCloudPanel({ galleryEditor, showToast });

// Mode & Carousel Controls
function setMode(newMode, reasonLabel, reasonSub, silent) {
  // 收起 / 复位时若正处于星尘态，一并聚拢
  if (newMode !== 'exploded' && state.dustTarget > 0.5) setDust(false, true);
  const changed = state.mode !== newMode;
  state.mode = newMode;
  if (newMode === 'exploded') {
    // 散开照片墙时收起星尘
    if (state.dustTarget > 0.5) setDust(false, true);
    state.targetExplode = 1;
    btnMode.textContent = '✊ 握拳收起';
    btnMode.classList.add('active');
    galleryPill.classList.add('visible');
    polaroidMgr.updateGalleryCounter();
    if (changed && !silent) audio.playSfx('explode');
    if (!silent) updateStatus(reasonLabel || '状态: ✋ 五指张开', reasonSub || '单击照片放大特写 · 按钮翻面', true);
  } else {
    state.targetExplode = 0;
    state.flippedCardIndex = -1;
    // 收起为圣诞树时退出放大特写与捏合抓取
    state.zoomedCardIndex = -1;
    state.targetZoom = 0;
    state.grabbedCardIndex = -1;
    state.grabReturnIndex = -1;
    state.grabOffsetX = 0;
    state.grabOffsetY = 0;
    state.grabVelX = 0;
    state.grabVelY = 0;
    btnMode.textContent = '✨ 五指炸裂';
    btnMode.classList.remove('active');
    galleryPill.classList.remove('visible');
    if (changed && !silent) audio.playSfx('gather');
    if (!silent) updateStatus(reasonLabel || '状态: ✊ 握拳收起', reasonSub || '悬停卡片微倾 · 拖拽丝滑旋转', false);
  }
}

function stepCarousel(delta) {
  if (state.zoomedCardIndex >= 0) zoomOutCard();
  if (state.mode !== 'exploded') {
    setMode('exploded', '状态: ✋ 照片墙展开', '单击照片放大特写 · 左右拖动翻页');
  }
  if (!polaroidMgr.polaroids.length) return;
  state.flippedCardIndex = -1;
  state.carouselIndex = Math.round(state.carouselIndex + delta);
  audio.playSfx('flip');
  polaroidMgr.updateGalleryCounter();
}

function flipCurrentCenterCard() {
  if (state.mode !== 'exploded' || !polaroidMgr.polaroids.length) return;
  const n = polaroidMgr.polaroids.length;
  const centerIdx = ((Math.round(state.carouselIndex) % n) + n) % n;
  state.flippedCardIndex = state.flippedCardIndex === centerIdx ? -1 : centerIdx;
  polaroidMgr.polaroids[centerIdx].flipVel += state.flippedCardIndex === centerIdx ? 2.6 : -2.6;
  polaroidMgr.polaroids[centerIdx].focusPop = 0.14;
  stardust.spawn(window.innerWidth * 0.5, window.innerHeight * 0.5, 16);
  audio.playSfx('flip');
}

btnFlipCard.addEventListener('click', flipCurrentCenterCard);

// ===== 单击照片放大 / 缩小 =====
function zoomInCard(idx) {
  if (state.zoomedCardIndex === idx) return;
  state.zoomedCardIndex = idx;
  state.carouselIndex = idx; // 让该卡片成为轮播中心，退出放大时回到它
  state.flippedCardIndex = -1;
  state.targetZoom = 1;
  // 与捏合抓取互斥
  state.grabbedCardIndex = -1;
  state.grabReturnIndex = -1;
  state.grabOffsetX = 0;
  state.grabOffsetY = 0;
  audio.playSfx('flip');
  stardust.spawn(window.innerWidth * 0.5, window.innerHeight * 0.5, 22);
  updateStatus('状态: 🔍 照片放大', '再次单击照片缩小 · 回车可翻看明信片背面', true);
}

function zoomOutCard() {
  if (state.zoomedCardIndex < 0) return;
  state.zoomedCardIndex = -1;
  state.targetZoom = 0;
  state.flippedCardIndex = -1;
  audio.playSfx('gather');
  updateStatus('状态: ✋ 照片墙展开', '单击照片放大特写 · 左右拖动翻页', true);
  polaroidMgr.updateGalleryCounter();
}

// 单指手势连续缩放：dy < 0 食指向上=放大，dy > 0 向下=缩小
function zoomByHand(dy) {
  if (!polaroidMgr.polaroids.length) return;
  if (state.mode !== 'exploded') {
    setMode('exploded', '状态: ☝️ 单指缩放', '食指向上放大 · 向下缩小');
  }
  const n = polaroidMgr.polaroids.length;
  const centerIdx = ((Math.round(state.carouselIndex) % n) + n) % n;
  // 起手放大时锁定当前居中卡片
  if (state.zoomedCardIndex < 0 && dy < 0) {
    state.zoomedCardIndex = centerIdx;
    state.flippedCardIndex = -1;
    audio.playSfx('flip');
  }
  if (state.zoomedCardIndex >= 0) {
    state.targetZoom = Math.max(0, Math.min(1, state.targetZoom - dy * 5.5));
    if (state.targetZoom <= 0.02) {
      state.zoomedCardIndex = -1;
      state.targetZoom = 0;
      state.flippedCardIndex = -1;
      updateStatus('状态: ☝️ 单指缩放', '食指向上放大 · 向下缩小', true);
    } else {
      updateStatus('状态: 🔍 单指缩放 ' + Math.round(state.targetZoom * 100) + '%', '食指向上放大 · 向下缩小', true);
    }
  }
}

// 🤏 捏合抓卡片：指尖位移驱动被抓卡片跟随
function grabMoveBy(dx, dy) {
  if (!polaroidMgr.polaroids.length) return;
  if (state.mode !== 'exploded') {
    setMode('exploded', '状态: 🤏 捏住卡片', '移动手指拖动照片 · 松开可甩出');
  }
  if (state.grabbedCardIndex < 0) {
    const n = polaroidMgr.polaroids.length;
    // 起手锁定当前居中卡片，同时退出放大特写避免冲突
    state.grabbedCardIndex = ((Math.round(state.carouselIndex) % n) + n) % n;
    state.grabReturnIndex = -1;
    state.grabOffsetX = 0;
    state.grabOffsetY = 0;
    state.grabVelX = 0;
    state.grabVelY = 0;
    state.zoomedCardIndex = -1;
    state.targetZoom = 0;
    state.flippedCardIndex = -1;
    audio.playSfx('flip');
    updateStatus('状态: 🤏 捏住卡片', '移动手指拖动照片 · 松开慢则弹回、快则甩出', true);
  }
  // 归一化坐标转世界位移；MediaPipe 的 y 向下为正，3D 的 y 向上为正，故取反
  const ox = dx * 30;
  const oy = -dy * 24;
  state.grabOffsetX = Math.max(-7, Math.min(7, state.grabOffsetX + ox));
  state.grabOffsetY = Math.max(-5, Math.min(5, state.grabOffsetY + oy));
  // 平滑速度用于松手时判断是弹回还是甩出，避免单帧抖动误判
  state.grabVelX = state.grabVelX * 0.6 + ox * 0.4;
  state.grabVelY = state.grabVelY * 0.6 + oy * 0.4;
  if (Math.random() < 0.3) stardust.spawn(window.innerWidth * 0.5, window.innerHeight * 0.5, 2);
}

function grabRelease() {
  if (state.grabbedCardIndex < 0) return;
  const idx = state.grabbedCardIndex;
  const speed = Math.hypot(state.grabVelX, state.grabVelY);
  const flingRight = state.grabVelX > 0;
  state.grabbedCardIndex = -1;
  if (speed > 0.9) {
    // 快速甩出：切到相邻照片并放烟花庆祝
    state.grabOffsetX = 0;
    state.grabOffsetY = 0;
    state.grabVelX = 0;
    state.grabVelY = 0;
    state.grabReturnIndex = -1;
    stepCarousel(flingRight ? -1 : 1);
    triggerCelebrationFireworks();
    updateStatus('状态: 🤏 甩出卡片', '照片已切换 ✨ 再捏住可继续甩', true);
  } else {
    // 慢速松手：交给弹簧动画平滑弹回原位
    state.grabReturnIndex = idx;
    audio.playSfx('gather');
    updateStatus('状态: ✋ 照片墙展开', '捏住卡片拖动 · 松开甩出切换照片', true);
  }
  polaroidMgr.updateGalleryCounter();
}

// 自动演示模式（?demo=1）：复用上面已有的模式/缩放/翻页函数，避免两套逻辑不同步
const demo = createDemoController({
  setMode,
  zoomInCard,
  zoomOutCard,
  stepCarousel,
  getCenterIndex: () => {
    const n = polaroidMgr.polaroids.length;
    return n ? ((Math.round(state.carouselIndex) % n) + n) % n : -1;
  },
});
demo.init();
if (isDemoMode()) {
  showToast('🎬 自动演示中 · 去掉网址里的 ?demo=1 即可正常交互', 4200);
}

// Webcam Hand Gestures (on-demand)
createGestureController({
  camBox,
  camToggleBtn,
  camVideo,
  camOverlay,
  snowflakeIcon,
  gestureBubble,
  gestureBubbleEmoji,
  gestureBubbleLabel,
  setMode,
  zoomOutCard,
  zoomByHand,
  triggerFirework: triggerCelebrationFireworks,
  grabMoveBy,
  grabRelease,
  updateGalleryCounter: polaroidMgr.updateGalleryCounter,
  updateStatus,
  showToast,
});

// Pointer, Raycasting, Hover & Touch
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let parallaxX = 0;
let parallaxY = 0;
let targetParallaxX = 0;
let targetParallaxY = 0;
let lastParallaxX = '';
let lastParallaxY = '';

function updateHoverCard(clientX, clientY) {
  const rect = treeScene.renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, treeScene.camera);
  const meshes = polaroidMgr.polaroids.map((p) => p.frontMesh);
  const hits = raycaster.intersectObjects(meshes, false);
  if (hits.length > 0) {
    state.hoverCardIndex = hits[0].object.userData.polaroidIndex;
    if (hits[0].uv) {
      state.hoverNormX = (hits[0].uv.x - 0.5) * 2;
      state.hoverNormY = (hits[0].uv.y - 0.5) * 2;
    }
    container.classList.add('card-hover');
  } else {
    state.hoverCardIndex = -1;
    container.classList.remove('card-hover');
  }
}

function handleTapPolaroid(clientX, clientY) {
  const rect = treeScene.renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, treeScene.camera);
  const meshes = polaroidMgr.polaroids.map((p) => p.frontMesh);
  const hits = raycaster.intersectObjects(meshes, false);
  if (hits.length > 0) {
    const idx = hits[0].object.userData.polaroidIndex;
    // 放大状态下点任意卡片：缩小还原
    if (state.zoomedCardIndex >= 0) {
      zoomOutCard();
      return;
    }
    if (state.mode === 'tree') {
      state.carouselIndex = idx;
      state.flippedCardIndex = -1;
      setMode('exploded', '状态: ✨ 拍立得特写', '单击照片放大特写 · 双击或按钮翻面');
    } else {
      const n = polaroidMgr.polaroids.length;
      const curMod = ((Math.round(state.carouselIndex) % n) + n) % n;
      if (idx === curMod) {
        // 单击居中卡片：放大特写（翻面改用「翻转明信片背面」按钮或回车键）
        zoomInCard(idx);
      } else {
        let diff = idx - curMod;
        if (diff > n / 2) diff -= n;
        if (diff < -n / 2) diff += n;
        state.flippedCardIndex = -1;
        state.carouselIndex = Math.round(state.carouselIndex) + diff;
        audio.playSfx('flip');
        polaroidMgr.updateGalleryCounter();
      }
    }
  } else if (state.zoomedCardIndex >= 0) {
    // 放大特写时点击空白处也能缩小还原
    zoomOutCard();
  }
}

// Touch: track active fingers so a pinch never turns into a drag/rotate.
let activeTouchCount = 0;

container.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    activeTouchCount++;
    if (activeTouchCount > 1) {
      state.isDragging = false;
      state.multiTouching = true;
      return;
    }
  }
  state.isDragging = true;
  state.dragMoved = false;
  state.pointerStartX = e.clientX;
  state.pointerStartY = e.clientY;
  state.lastPointerX = e.clientX;
  state.lastPointerY = e.clientY;
  stardust.spawn(e.clientX, e.clientY, 5);
});

window.addEventListener('pointermove', (e) => {
  if (state.multiTouching) return;
  if (Math.random() < 0.45) stardust.spawn(e.clientX, e.clientY, state.isDragging ? 2 : 1);
  targetParallaxX = (e.clientX / window.innerWidth - 0.5) * -28;
  targetParallaxY = (e.clientY / window.innerHeight - 0.5) * -18;

  if (!state.isDragging) {
    updateHoverCard(e.clientX, e.clientY);
    return;
  }
  const dx = e.clientX - state.lastPointerX;
  const dy = e.clientY - state.lastPointerY;
  if (Math.hypot(e.clientX - state.pointerStartX, e.clientY - state.pointerStartY) > 6) {
    state.dragMoved = true;
  }
  state.lastPointerX = e.clientX;
  state.lastPointerY = e.clientY;

  if (state.zoomedCardIndex >= 0) {
    // 放大特写时禁用拖拽旋转与翻页，保持特写稳定
    return;
  }
  if (state.mode === 'exploded') {
    state.carouselIndex -= dx * 0.008;
    state.flippedCardIndex = -1;
    polaroidMgr.updateGalleryCounter();
  } else {
    state.targetRotY += dx * 0.008;
    state.targetRotX = Math.max(-0.42, Math.min(0.52, state.targetRotX + dy * 0.0045));
  }
});

function endPointer(e) {
  if (e.pointerType === 'touch') {
    activeTouchCount = Math.max(0, activeTouchCount - 1);
    if (activeTouchCount === 0) state.multiTouching = false;
  }
  if (!state.isDragging) return;
  state.isDragging = false;
  if (!state.dragMoved) {
    handleTapPolaroid(e.clientX, e.clientY);
  } else if (state.mode === 'exploded') {
    state.carouselIndex = Math.round(state.carouselIndex);
    polaroidMgr.updateGalleryCounter();
  }
}

window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

container.addEventListener('dblclick', triggerCelebrationFireworks);

container.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    state.targetCameraZ = Math.max(12.0, Math.min(35, state.targetCameraZ + e.deltaY * 0.015));
  },
  { passive: false }
);

container.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 2) {
      state.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  },
  { passive: true }
);

container.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2 && state.pinchDist > 0) {
      e.preventDefault(); // stop native pinch/zoom on iOS Safari
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      state.targetCameraZ = Math.max(12.0, Math.min(35, state.targetCameraZ + (state.pinchDist - dist) * 0.04));
      state.pinchDist = dist;
    }
  },
  { passive: false }
);

// 星尘形态：散成缓慢漂浮的粒子云，再聚回圣诞树
function setDust(on, silent) {
  state.dustTarget = on ? 1 : 0;
  if (!btnDust) return;
  btnDust.classList.toggle('active', !!on);
  btnDust.textContent = on ? '🌲 聚拢' : '✨ 星尘';
  if (silent) return;
  if (on) {
    if (state.mode === 'exploded') setMode('tree', '', '', true);
    updateStatus('状态: ✨ 散作星尘', '再点一次「聚拢」把星星收回来', true);
    audio.playSfx('explode');
  } else {
    updateStatus('状态: 🎄 星尘聚拢', '圣诞树回来了', false);
    audio.playSfx('gather');
  }
}

// Dock & Modal Button Handlers
btnMode.addEventListener('click', () => setMode(state.mode === 'tree' ? 'exploded' : 'tree'));
btnPrev.addEventListener('click', () => stepCarousel(-1));
btnNext.addEventListener('click', () => stepCarousel(1));
btnFirework.addEventListener('click', triggerCelebrationFireworks);
if (btnDust) btnDust.addEventListener('click', () => setDust(state.dustTarget < 0.5));

btnUpload.addEventListener('click', () => {
  const focusIdx =
    state.mode === 'exploded' && polaroidMgr.polaroids.length
      ? ((Math.round(state.carouselIndex) % polaroidMgr.polaroids.length) + polaroidMgr.polaroids.length) %
        polaroidMgr.polaroids.length
      : null;
  galleryEditor.openDrawer(focusIdx);
});

btnReset.addEventListener('click', () => {
  state.targetRotX = 0.05;
  state.targetCameraZ = 24.5;
  state.pokeVelocity = 0;
  setMode('tree', '状态: 圣诞魔法已就绪', '视角已复位 · 悬停卡片微倾');
});

if (btnEnterMagic && entryScreen) {
  btnEnterMagic.addEventListener('click', () => {
    sceneStarted = true; // 入场页淡出后恢复 3D 渲染
    entryScreen.classList.add('hidden');
    audio.ensureAudio();
    audio.startMusicPlayback();
    audio.playSfx('explode');
    triggerCelebrationFireworks();
    setTimeout(() => {
      entryScreen.style.display = 'none';
    }, 900);
  });
}

btnGuide.addEventListener('click', () => guideModal.classList.add('open'));
guideClose.addEventListener('click', () => guideModal.classList.remove('open'));
guideModal.addEventListener('click', (e) => {
  if (e.target === guideModal) guideModal.classList.remove('open');
});

btnSave?.addEventListener('click', async () => {
  const ok = await saveCurrentImage({
    renderer: treeScene.renderer,
    render: () => treeScene.render(),
    stardustCanvas,
    theme: state.theme,
  });
  if (ok) showToast('已保存高清图片 🖼️（iOS 请在打开的图中长按保存）', 3200);
  else showToast('保存未成功，请检查浏览器是否拦截了新标签页', 3200);
});

btnCloud?.addEventListener('click', () => cloudPanel.open());
cloudModal?.addEventListener('click', (e) => {
  if (e.target === cloudModal) cloudPanel.close();
});

window.addEventListener('keydown', (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';
  if (e.key === 'Escape') {
    if (state.grabbedCardIndex >= 0) {
      grabRelease();
      return;
    }
    if (state.zoomedCardIndex >= 0) {
      zoomOutCard();
      return;
    }
    guideModal.classList.remove('open');
    cloudPanel.close();
    galleryEditor.closeDrawer();
    return;
  }
  if (isTyping || galleryEditor.isDrawerOpen()) return;
  if (e.key === ' ') {
    e.preventDefault();
    setMode(state.mode === 'tree' ? 'exploded' : 'tree');
  } else if (e.key === 's' || e.key === 'S') {
    setDust(state.dustTarget < 0.5);
  } else if (e.key === 'ArrowLeft') stepCarousel(-1);
  else if (e.key === 'ArrowRight') stepCarousel(1);
  else if (e.key === 'Enter' && state.mode === 'exploded') flipCurrentCenterCard();
});

// Main Spring-Physics Animation Loop (starts immediately without waiting on window.load)
const clock = new THREE.Clock();
// 入场页完全遮挡场景（z-index 60），进入前跳过全部重型渲染，
// 避免首屏停留期间 4500 粒子 + 星尘 + 拍立得在后台空转耗电/掉帧。
// demo 模式没有入场页，直接开启渲染。
let sceneStarted = isDemoMode();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!sceneStarted) return; // 入场页期间：rAF 空转，不更新场景也不提交 WebGL
  const elapsed = clock.getElapsedTime();

  const force = (state.targetExplode - state.explodeFactor) * 18.0;
  state.explodeVel = (state.explodeVel + force * dt) * Math.pow(0.08, dt);
  state.explodeFactor = Math.max(0, Math.min(1.06, state.explodeFactor + state.explodeVel * dt));
  const ef = Math.min(1, Math.max(0, state.explodeFactor));

  // 「星尘」形态独立缓动，与照片墙炸裂互斥
  state.dust += (state.dustTarget - state.dust) * Math.min(1, dt * 2.6);
  if (state.dustTarget === 0 && state.dust < 0.001) state.dust = 0;
  const dust = Math.min(1, Math.max(0, state.dust));
  const morph = Math.max(ef, dust);

  parallaxX += (targetParallaxX - parallaxX) * 0.06;
  parallaxY += (targetParallaxY - parallaxY) * 0.06;
  // 视差收敛后值几乎不变，脏检查避免每帧写两次 DOM 触发样式重算
  const px = parallaxX.toFixed(1);
  const py = parallaxY.toFixed(1);
  if (px !== lastParallaxX || py !== lastParallaxY) {
    const pTransform = 'translate3d(' + px + 'px,' + py + 'px,0)';
    bgWarmEl.style.transform = pTransform;
    bgAuroraEl.style.transform = pTransform;
    lastParallaxX = px;
    lastParallaxY = py;
  }

  demo.update(dt);
  treeScene.updateScene(dt, elapsed, morph);
  polaroidMgr.updatePolaroids(dt, elapsed, ef);
  stardust.render();
  treeScene.render();
}

window.addEventListener('resize', () => {
  treeScene.resize();
  stardust.resize();
});

animate();

// PWA: cache the app shell for offline use. Only register on secure contexts
// (HTTPS or localhost), which is also where the camera API is available.
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline support is optional; the app still works fully online.
    });
  });
}
