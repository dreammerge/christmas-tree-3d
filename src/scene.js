import { THEMES } from './config.js';
import { state } from './state.js';

const THREE = window.THREE;

export const TREE_HEIGHT = 12.4;
export const TREE_BASE_RADIUS = 4.55;
export const SPIRAL_TURNS = 4.6;

/**
 * 画质档位：三档预算，?quality=high|medium|low 可强制指定（参考 #4 的设计）。
 * 每档只列"数量类"参数，材质/配色与档位无关，所以切档不影响观感，只影响流畅度。
 */
export const QUALITY_PRESETS = {
  high: { tree: 4500, ribbon: 560, fairy: 300, firefly: 32, ornament: 114, spiral: 72, snow: 680, maxFw: 12, trail: 46, burstGold: 640, burstColor: 520, pixelRatio: 2, antialias: true },
  medium: { tree: 3200, ribbon: 420, fairy: 220, firefly: 24, ornament: 88, spiral: 56, snow: 480, maxFw: 9, trail: 34, burstGold: 420, burstColor: 340, pixelRatio: 1.5, antialias: false },
  low: { tree: 2200, ribbon: 300, fairy: 160, firefly: 16, ornament: 64, spiral: 40, snow: 320, maxFw: 6, trail: 24, burstGold: 260, burstColor: 200, pixelRatio: 1.5, antialias: false },
};

/** 按设备能力选择默认档位；URL 参数优先。 */
export function detectQualityTier() {
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced && QUALITY_PRESETS[forced]) return forced;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if ((isTouch || isMobileUA) && cores <= 4) return 'low';
  if (isTouch || isMobileUA) return 'medium';
  return 'high';
}

export function createTreeScene(container) {
  const qualityTier = detectQualityTier();
  const Q = QUALITY_PRESETS[qualityTier];

  // 烟花声音钩子：由外部注入，发射/炸裂时回调，保证声画严格同步
  let soundHooks = null;
  function setSoundHooks(hooks) { soundHooks = hooks; }

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x03080e, 0.01);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 0.5, state.cameraZ);

  const renderer = new THREE.WebGLRenderer({
    antialias: Q.antialias,
    alpha: true,
    powerPreference: qualityTier === 'high' ? 'high-performance' : 'default',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xdce8ff, 0.78);
  scene.add(ambientLight);

  const warmKeyLight = new THREE.PointLight(0xffd782, 2.3, 65);
  warmKeyLight.position.set(8, 12, 14);
  scene.add(warmKeyLight);

  const emeraldFill = new THREE.PointLight(0x34d399, 1.35, 48);
  emeraldFill.position.set(-10, -4, 8);
  scene.add(emeraldFill);

  const rimLight = new THREE.PointLight(0x93c5fd, 1.15, 52);
  rimLight.position.set(0, 10, -14);
  scene.add(rimLight);

  const treeGroup = new THREE.Group();
  treeGroup.position.y = -0.7;
  scene.add(treeGroup);

  const decorGroup = new THREE.Group();
  treeGroup.add(decorGroup);

  const topperContainer = new THREE.Group();
  treeGroup.add(topperContainer);

  const pedestalGroup = new THREE.Group();
  treeGroup.add(pedestalGroup);

  const photoGroup = new THREE.Group();
  scene.add(photoGroup);

  const fireworksGroup = new THREE.Group();
  scene.add(fireworksGroup);

  // =========================================================
  // Procedural Textures
  // =========================================================
  function createGlowTexture(innerColor, midColor, outerColor) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, innerColor);
    g.addColorStop(0.28, midColor);
    g.addColorStop(0.65, outerColor);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createSnowflakeTexture() {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.translate(48, 48);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(220,242,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.moveTo(0, -16);
      ctx.lineTo(-9, -24);
      ctx.moveTo(0, -16);
      ctx.lineTo(9, -24);
      ctx.moveTo(0, -25);
      ctx.lineTo(-6, -31);
      ctx.moveTo(0, -25);
      ctx.lineTo(6, -31);
      ctx.stroke();
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  const sparkleTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,248,220,0.85)', 'rgba(180,255,220,0.18)');
  const snowflakeTex = createSnowflakeTexture();
  const bokehTex = createGlowTexture('rgba(255,255,255,0.45)', 'rgba(255,244,210,0.22)', 'rgba(255,220,140,0.0)');
  const sharedTextures = new Set([sparkleTex, snowflakeTex, bokehTex]);

  // =========================================================
  // Tree Particle Cloud + Spiral Ribbon + Fairy Lights + Fireflies
  // =========================================================
  const TREE_PARTICLE_COUNT = Q.tree;
  const treeGeo = new THREE.BufferGeometry();
  const treePositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
  const treeBasePos = new Float32Array(TREE_PARTICLE_COUNT * 3);
  const treeExplodePos = new Float32Array(TREE_PARTICLE_COUNT * 3);
  const treeColors = new Float32Array(TREE_PARTICLE_COUNT * 3);
  const treeBaseColors = new Float32Array(TREE_PARTICLE_COUNT * 3);
  const treePhases = new Float32Array(TREE_PARTICLE_COUNT);
  const treeColorSeed = new Float32Array(TREE_PARTICLE_COUNT);
  // 每颗粒子的散开延迟：让「散作星尘」逐点错峰发生
  const treeDelays = new Float32Array(TREE_PARTICLE_COUNT);

  for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
    const t = Math.pow(Math.random(), 0.78);
    const y = (0.5 - t) * TREE_HEIGHT;
    const tierWave = 1 + 0.12 * Math.sin(t * Math.PI * 11);
    const maxR = t * TREE_BASE_RADIUS * tierWave;
    const r = maxR * (0.42 + 0.58 * Math.pow(Math.random(), 0.35));
    const angle = Math.random() * Math.PI * 2;

    treeBasePos[i * 3] = Math.cos(angle) * r;
    treeBasePos[i * 3 + 1] = y;
    treeBasePos[i * 3 + 2] = Math.sin(angle) * r;
    treePositions[i * 3] = treeBasePos[i * 3];
    treePositions[i * 3 + 1] = y;
    treePositions[i * 3 + 2] = treeBasePos[i * 3 + 2];

    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const explodeR = 7.8 + Math.random() * 17.5;
    treeExplodePos[i * 3] = explodeR * Math.sin(phi) * Math.cos(theta) * 1.35;
    treeExplodePos[i * 3 + 1] = explodeR * Math.cos(phi) * 0.85;
    treeExplodePos[i * 3 + 2] = explodeR * Math.sin(phi) * Math.sin(theta) - 2.5;

    treePhases[i] = Math.random() * Math.PI * 2;
    treeDelays[i] = Math.random();
    treeColorSeed[i] = Math.random();
  }

  // position 保留给 CPU 回退路径逐帧写；GPU 路径改用 aBase（树形态）+ aExplode（散开形态）。
  // 形态插值 / 旋涡 / 闪烁全部在顶点着色器里完成，CPU 每帧只更新 uniform。
  treeGeo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
  treeGeo.setAttribute('aBase', new THREE.BufferAttribute(treeBasePos, 3));
  treeGeo.setAttribute('aExplode', new THREE.BufferAttribute(treeExplodePos, 3));
  treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(treePhases, 1));
  treeGeo.setAttribute('aColor', new THREE.BufferAttribute(treeBaseColors, 3));
  // 兼容 CPU 回退路径：保留一份可写的 color attribute
  treeGeo.setAttribute('color', new THREE.BufferAttribute(treeColors, 3));
  treeGeo.setAttribute('aDelay', new THREE.BufferAttribute(treeDelays, 1));

  // ?shader=off 可强制回退到旧的 CPU 逐帧计算（排障用）
  const shaderOff = new URLSearchParams(window.location.search).get('shader') === 'off';
  const treeUniforms = {
    uMorph: { value: 0 },
    uTime: { value: 0 },
    uSwirlCos: { value: 1 },
    uSwirlSin: { value: 0 },
    uSize: { value: 0.28 },
    uScale: { value: renderer.domElement.height * 0.5 },
    uMap: { value: sparkleTex },
    uOpacity: { value: 0.96 },
  };

  const TREE_VERT = `
    attribute vec3 aBase;
    attribute vec3 aExplode;
    attribute float aPhase;
    attribute float aDelay;
    attribute vec3 aColor;
    uniform float uMorph;
    uniform float uTime;
    uniform float uSwirlCos;
    uniform float uSwirlSin;
    uniform float uSize;
    uniform float uScale;
    varying vec3 vColor;
    void main() {
      // 逐点错峰：每颗粒子按自己的延迟推进，散开时像星尘而不是整体平移
      float m = smoothstep(aDelay * 0.5, aDelay * 0.5 + 0.45, uMorph);
      vec3 p = mix(aBase, aExplode, m);
      // 与旧 CPU 版一致的旋涡：绕 Y 轴旋转，幅度随 morph 先增后减
      float rx = p.x * uSwirlCos - p.z * uSwirlSin;
      float rz = p.x * uSwirlSin + p.z * uSwirlCos;
      p.x = rx; p.z = rz;
      // 散开后缓慢漂浮：聚拢态几乎不动
      float drift = 0.03 + m * 0.72;
      p.x += sin(uTime * 0.55 + aPhase * 6.283) * drift;
      p.y += cos(uTime * 0.47 + aPhase * 5.113) * drift * 0.82;
      p.z += sin(uTime * 0.41 + aPhase * 4.271) * drift;
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      // 散成星尘时颗粒略微放大，远看更像星尘而不是稀疏噪点
      gl_PointSize = uSize * (1.0 + m * 0.5) * (uScale / max(0.001, -mvPosition.z));
      float twinkle = 0.72 + 0.36 * sin(uTime * 3.1 + aPhase);
      vColor = min(vec3(1.0), aColor * twinkle);
    }
  `;
  // 说明：r128 的 WebGLProgram 不会给 ShaderMaterial 注入 tone mapping 的函数别名，
  // 手动 include 这些 chunk 反而可能因 toneMapping() 未定义而编译失败。
  // 发光粒子走 AdditiveBlending，直接用原始颜色输出即可，观感与内置材质一致。
  const TREE_FRAG = `
    uniform sampler2D uMap;
    uniform float uOpacity;
    varying vec3 vColor;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      gl_FragColor = vec4(vColor, uOpacity) * tex;
    }
  `;

  const treeMat = shaderOff
    ? new THREE.PointsMaterial({
        size: 0.28,
        map: sparkleTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    : new THREE.ShaderMaterial({
        uniforms: treeUniforms,
        vertexShader: TREE_VERT,
        fragmentShader: TREE_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
  const treePoints = new THREE.Points(treeGeo, treeMat);
  treePoints.frustumCulled = false; // 顶点在 GPU 里 displaced，包围球不再准确
  treeGroup.add(treePoints);

  function recolorTreeParticles(themeKey) {
    const pal = THEMES[themeKey].particlePalette;
    const tmpCol = new THREE.Color();
    for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
      let acc = 0;
      let chosen = pal[pal.length - 1].hex;
      const seed = treeColorSeed[i];
      for (let j = 0; j < pal.length; j++) {
        acc += pal[j].w;
        if (seed <= acc) {
          chosen = pal[j].hex;
          break;
        }
      }
      tmpCol.setHex(chosen);
      treeBaseColors[i * 3] = tmpCol.r;
      treeBaseColors[i * 3 + 1] = tmpCol.g;
      treeBaseColors[i * 3 + 2] = tmpCol.b;
      treeColors[i * 3] = tmpCol.r;
      treeColors[i * 3 + 1] = tmpCol.g;
      treeColors[i * 3 + 2] = tmpCol.b;
    }
    // ShaderMaterial 读 aColor，CPU 回退读 color，两份都标记更新
    treeGeo.attributes.aColor.needsUpdate = true;
    treeGeo.attributes.color.needsUpdate = true;
  }

  const RIBBON_POINTS = Q.ribbon;
  const ribbonGeo = new THREE.BufferGeometry();
  const ribbonPos = new Float32Array(RIBBON_POINTS * 3);
  const ribbonBasePos = new Float32Array(RIBBON_POINTS * 3);
  const ribbonExplodePos = new Float32Array(RIBBON_POINTS * 3);
  const ribbonColors = new Float32Array(RIBBON_POINTS * 3);

  for (let i = 0; i < RIBBON_POINTS; i++) {
    const t = i / (RIBBON_POINTS - 1);
    const y = (0.48 - t * 0.96) * TREE_HEIGHT;
    const r = (t * TREE_BASE_RADIUS + 0.35) * (1 + 0.04 * Math.sin(t * 20));
    const angle = t * Math.PI * 2 * SPIRAL_TURNS;
    ribbonBasePos[i * 3] = Math.cos(angle) * r;
    ribbonBasePos[i * 3 + 1] = y;
    ribbonBasePos[i * 3 + 2] = Math.sin(angle) * r;
    ribbonPos[i * 3] = ribbonBasePos[i * 3];
    ribbonPos[i * 3 + 1] = y;
    ribbonPos[i * 3 + 2] = ribbonBasePos[i * 3 + 2];

    const exR = 9 + Math.random() * 14;
    const exA = angle + (Math.random() - 0.5) * 1.4;
    ribbonExplodePos[i * 3] = Math.cos(exA) * exR * 1.25;
    ribbonExplodePos[i * 3 + 1] = (Math.random() - 0.5) * 15;
    ribbonExplodePos[i * 3 + 2] = Math.sin(exA) * exR - 3;
  }

  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
  ribbonGeo.setAttribute('color', new THREE.BufferAttribute(ribbonColors, 3));
  const ribbonMat = new THREE.PointsMaterial({
    size: 0.34,
    map: sparkleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  treeGroup.add(new THREE.Points(ribbonGeo, ribbonMat));

  const ribbonCurvePts = [];
  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    const y = (0.47 - t * 0.94) * TREE_HEIGHT;
    const r = t * TREE_BASE_RADIUS + 0.34;
    const a = t * Math.PI * 2 * SPIRAL_TURNS;
    ribbonCurvePts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const ribbonTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbonCurvePts), 160, 0.048, 8, false);
  const ribbonTubeMat = new THREE.MeshStandardMaterial({
    color: 0xf7d070,
    metalness: 0.88,
    roughness: 0.18,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.9,
  });
  const ribbonTubeMesh = new THREE.Mesh(ribbonTubeGeo, ribbonTubeMat);
  treeGroup.add(ribbonTubeMesh);

  // Counter-spiraling fairy lights
  const FAIRY_COUNT = Q.fairy;
  const fairyGeo = new THREE.BufferGeometry();
  const fairyPos = new Float32Array(FAIRY_COUNT * 3);
  const fairyBasePos = new Float32Array(FAIRY_COUNT * 3);
  const fairyExplodePos = new Float32Array(FAIRY_COUNT * 3);
  const fairyCols = new Float32Array(FAIRY_COUNT * 3);
  const fairyBaseCols = new Float32Array(FAIRY_COUNT * 3);
  const fairyPalette = [
    new THREE.Color(0xfff5c0),
    new THREE.Color(0xff4d6d),
    new THREE.Color(0x34d399),
    new THREE.Color(0xfbbf24),
  ];

  for (let i = 0; i < FAIRY_COUNT; i++) {
    const t = i / (FAIRY_COUNT - 1);
    const y = (0.46 - t * 0.92) * TREE_HEIGHT;
    const r = t * TREE_BASE_RADIUS + 0.42;
    const a = -t * Math.PI * 2 * 3.8 + Math.PI;
    fairyBasePos[i * 3] = Math.cos(a) * r;
    fairyBasePos[i * 3 + 1] = y;
    fairyBasePos[i * 3 + 2] = Math.sin(a) * r;
    fairyPos[i * 3] = fairyBasePos[i * 3];
    fairyPos[i * 3 + 1] = y;
    fairyPos[i * 3 + 2] = fairyBasePos[i * 3 + 2];

    const exR = 10 + Math.random() * 13;
    fairyExplodePos[i * 3] = Math.cos(a * 2) * exR;
    fairyExplodePos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    fairyExplodePos[i * 3 + 2] = Math.sin(a * 2) * exR - 2;

    const c = fairyPalette[i % fairyPalette.length];
    fairyBaseCols[i * 3] = c.r;
    fairyBaseCols[i * 3 + 1] = c.g;
    fairyBaseCols[i * 3 + 2] = c.b;
    fairyCols[i * 3] = c.r;
    fairyCols[i * 3 + 1] = c.g;
    fairyCols[i * 3 + 2] = c.b;
  }
  fairyGeo.setAttribute('position', new THREE.BufferAttribute(fairyPos, 3));
  fairyGeo.setAttribute('color', new THREE.BufferAttribute(fairyCols, 3));
  const fairyMat = new THREE.PointsMaterial({
    size: 0.36,
    map: sparkleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  treeGroup.add(new THREE.Points(fairyGeo, fairyMat));

  // Orbiting fireflies
  const fireflies = [];
  const FIREFLY_COUNT = Q.firefly;
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const ffMat = new THREE.SpriteMaterial({
      map: sparkleTex,
      color: 0xffe89c,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(ffMat);
    const s = 0.22 + Math.random() * 0.24;
    sp.scale.set(s, s, 1);
    treeGroup.add(sp);
    fireflies.push({
      sprite: sp,
      mat: ffMat,
      r: 2.2 + Math.random() * 4.2,
      yBase: (Math.random() - 0.5) * TREE_HEIGHT * 0.95,
      speed: (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.45),
      phase: Math.random() * Math.PI * 2,
    });
  }

  function recolorRibbon(themeKey) {
    const cfg = THEMES[themeKey];
    const colA = new THREE.Color(cfg.ribbonA);
    const colB = new THREE.Color(cfg.ribbonB);
    for (let i = 0; i < RIBBON_POINTS; i++) {
      const mix = 0.5 + 0.5 * Math.sin((i / RIBBON_POINTS) * Math.PI * 18);
      const c = colA.clone().lerp(colB, mix);
      ribbonColors[i * 3] = c.r;
      ribbonColors[i * 3 + 1] = c.g;
      ribbonColors[i * 3 + 2] = c.b;
    }
    ribbonGeo.attributes.color.needsUpdate = true;
    ribbonTubeMat.color.setHex(cfg.ribbonA);
    ribbonTubeMat.emissive.setHex(cfg.ribbonB);
    fireflies.forEach((ff) => ff.mat.color.setHex(cfg.ribbonA));
  }

  // =========================================================
  // Shared Geometries & GPU Disposal Helper
  // =========================================================
  const sharedGeos = {
    sphere: new THREE.SphereGeometry(1, 18, 18),
    box: new THREE.BoxGeometry(1, 1, 1),
    ribbonBandX: new THREE.BoxGeometry(1.06, 1.06, 0.22),
    ribbonBandZ: new THREE.BoxGeometry(0.22, 1.06, 1.06),
    octa: new THREE.OctahedronGeometry(1, 0),
    icosa: new THREE.IcosahedronGeometry(1, 0),
    torus: new THREE.TorusGeometry(0.7, 0.28, 12, 24),
    thinRing: new THREE.TorusGeometry(0.95, 0.08, 10, 28),
    cone: new THREE.ConeGeometry(0.7, 1.1, 14),
    stick: new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8),
  };
  const sharedGeoSet = new Set(Object.values(sharedGeos));

  function clearGroupWithDispose(group) {
    const disposedMats = new Set();
    const disposedGeos = new Set();
    const disposedTex = new Set();

    group.traverse((child) => {
      if (child.geometry && !sharedGeoSet.has(child.geometry) && !disposedGeos.has(child.geometry)) {
        disposedGeos.add(child.geometry);
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!m || disposedMats.has(m)) return;
          disposedMats.add(m);
          if (m.map && !sharedTextures.has(m.map) && !disposedTex.has(m.map)) {
            disposedTex.add(m.map);
            m.map.dispose();
          }
          m.dispose();
        });
      }
    });
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  function makeGiftBox(boxColor, ribbonColor) {
    const g = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color: boxColor,
      metalness: 0.34,
      roughness: 0.34,
      emissive: boxColor,
      emissiveIntensity: 0.14,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: ribbonColor,
      metalness: 0.76,
      roughness: 0.18,
      emissive: ribbonColor,
      emissiveIntensity: 0.26,
    });
    g.add(new THREE.Mesh(sharedGeos.box, boxMat));
    g.add(new THREE.Mesh(sharedGeos.ribbonBandX, ribMat));
    g.add(new THREE.Mesh(sharedGeos.ribbonBandZ, ribMat));
    const bow1 = new THREE.Mesh(sharedGeos.torus, ribMat);
    bow1.scale.set(0.32, 0.32, 0.32);
    bow1.position.set(-0.18, 0.62, 0);
    bow1.rotation.z = 0.4;
    const bow2 = bow1.clone();
    bow2.position.x = 0.18;
    bow2.rotation.z = -0.4;
    g.add(bow1, bow2);
    return g;
  }

  // =========================================================
  // Snow Pedestal & Under-Tree Gift Boxes
  // =========================================================
  let pedestalGlowRing = null;
  function buildSnowPedestal() {
    const ringGeo = new THREE.RingGeometry(1.2, 5.6, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    pedestalGlowRing = new THREE.Mesh(ringGeo, ringMat);
    pedestalGlowRing.rotation.x = -Math.PI / 2;
    pedestalGlowRing.position.y = -TREE_HEIGHT * 0.5 - 0.55;
    pedestalGroup.add(pedestalGlowRing);

    const snowBaseCount = 340;
    const sbGeo = new THREE.BufferGeometry();
    const sbPos = new Float32Array(snowBaseCount * 3);
    for (let i = 0; i < snowBaseCount; i++) {
      const r = Math.sqrt(Math.random()) * 5.4;
      const a = Math.random() * Math.PI * 2;
      sbPos[i * 3] = Math.cos(a) * r;
      sbPos[i * 3 + 1] = -TREE_HEIGHT * 0.5 - 0.55 + Math.exp(-r * 0.45) * 0.45;
      sbPos[i * 3 + 2] = Math.sin(a) * r;
    }
    sbGeo.setAttribute('position', new THREE.BufferAttribute(sbPos, 3));
    const sbPoints = new THREE.Points(
      sbGeo,
      new THREE.PointsMaterial({
        size: 0.28,
        map: sparkleTex,
        color: 0xe2f1ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pedestalGroup.add(sbPoints);

    const baseGifts = [
      { x: -2.1, z: 2.3, sx: 0.95, sy: 0.85, sz: 0.95, ry: 0.35, bc: 0xb91c1c, rc: 0xfde047 },
      { x: -1.1, z: 2.9, sx: 0.68, sy: 0.62, sz: 0.68, ry: -0.4, bc: 0x047857, rc: 0xfef08a },
      { x: 1.9, z: 2.4, sx: 1.05, sy: 0.9, sz: 0.9, ry: -0.25, bc: 0x991b1b, rc: 0xf59e0b },
      { x: 2.8, z: 1.3, sx: 0.72, sy: 0.78, sz: 0.72, ry: 0.55, bc: 0x1d4ed8, rc: 0xfde68a },
      { x: 0.4, z: -2.8, sx: 0.92, sy: 0.8, sz: 0.92, ry: 0.15, bc: 0xd97706, rc: 0xfffbeb },
      { x: -2.5, z: -1.4, sx: 0.82, sy: 0.75, sz: 0.82, ry: -0.6, bc: 0xbe123c, rc: 0xfef08a },
      { x: 1.8, z: -1.9, sx: 0.76, sy: 0.68, sz: 0.76, ry: 0.8, bc: 0x0f766e, rc: 0xfde047 },
    ];
    baseGifts.forEach((cfg) => {
      const gift = makeGiftBox(cfg.bc, cfg.rc);
      gift.scale.set(cfg.sx, cfg.sy, cfg.sz);
      gift.position.set(cfg.x, -TREE_HEIGHT * 0.5 - 0.55 + cfg.sy * 0.5, cfg.z);
      gift.rotation.y = cfg.ry;
      pedestalGroup.add(gift);
    });
  }
  buildSnowPedestal();

  // =========================================================
  // Theme Ornaments & Toppers
  // =========================================================
  function makeCandyCane(primaryHex, stripeHex) {
    const g = new THREE.Group();
    const mat1 = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.25, metalness: 0.15, emissive: primaryHex, emissiveIntensity: 0.15 });
    const mat2 = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.25, metalness: 0.15, emissive: stripeHex, emissiveIntensity: 0.15 });
    for (let s = 0; s < 5; s++) {
      const seg = new THREE.Mesh(sharedGeos.stick, s % 2 === 0 ? mat1 : mat2);
      seg.scale.set(1.3, 0.22, 1.3);
      seg.position.y = -0.65 + s * 0.3;
      g.add(seg);
    }
    const hook = new THREE.Mesh(sharedGeos.torus, mat1);
    hook.scale.set(0.45, 0.45, 0.45);
    hook.position.set(0.3, 0.75, 0);
    g.add(hook);
    return g;
  }

  function makeGoldenBell() {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.16, emissive: 0xd97706, emissiveIntensity: 0.24 });
    g.add(new THREE.Mesh(sharedGeos.cone, goldMat));
    const clapper = new THREE.Mesh(sharedGeos.sphere, goldMat);
    clapper.scale.setScalar(0.24);
    clapper.position.y = -0.55;
    g.add(clapper);
    return g;
  }

  function makeDonut(glazeHex) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(sharedGeos.torus, new THREE.MeshStandardMaterial({ color: 0xf6c98e, roughness: 0.65, metalness: 0.05 }));
    const glaze = new THREE.Mesh(sharedGeos.torus, new THREE.MeshStandardMaterial({ color: glazeHex, roughness: 0.22, metalness: 0.12, emissive: glazeHex, emissiveIntensity: 0.2 }));
    glaze.scale.set(1.02, 1.02, 0.75);
    glaze.position.z = 0.09;
    g.add(base, glaze);
    return g;
  }

  function makeLollipop(colorHex) {
    const g = new THREE.Group();
    const candyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.15, metalness: 0.25, emissive: colorHex, emissiveIntensity: 0.3 });
    const stickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const head = new THREE.Mesh(sharedGeos.sphere, candyMat);
    head.scale.set(0.62, 0.62, 0.35);
    head.position.y = 0.45;
    const ring = new THREE.Mesh(sharedGeos.thinRing, stickMat);
    ring.scale.setScalar(0.45);
    ring.position.set(0, 0.45, 0.26);
    const stick = new THREE.Mesh(sharedGeos.stick, stickMat);
    stick.scale.set(0.9, 0.85, 0.9);
    stick.position.y = -0.45;
    g.add(head, ring, stick);
    return g;
  }

  function makeIceCrystal(colorHex) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.55, roughness: 0.1, emissive: colorHex, emissiveIntensity: 0.38, transparent: true, opacity: 0.9 });
    const core = new THREE.Mesh(sharedGeos.octa, mat);
    core.scale.set(0.65, 1.35, 0.65);
    g.add(core);
    return g;
  }

  function makeCyberHolo(colorHex) {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(sharedGeos.icosa, new THREE.MeshBasicMaterial({ color: colorHex, wireframe: true, transparent: true, opacity: 0.9 }));
    const inner = new THREE.Mesh(sharedGeos.octa, new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.2 }));
    inner.scale.setScalar(0.48);
    g.add(outer, inner);
    return g;
  }

  let ornaments = [];
  let currentTopper = null;

  function buildTopperForTheme(themeKey) {
    clearGroupWithDispose(topperContainer);
    const group = new THREE.Group();
    let spinSub = null;
    let spinSub2 = null;

    if (themeKey === 'classic') {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.88 : 0.37;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) shape.moveTo(Math.cos(a) * r, -Math.sin(a) * r);
        else shape.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
      geo.center();
      group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffe484, emissive: 0xffb703, emissiveIntensity: 0.88, metalness: 0.75, roughness: 0.16 })));
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture('rgba(255,252,220,1)', 'rgba(255,212,92,0.75)', 'rgba(255,180,40,0.08)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(4.1, 4.1, 1);
      group.add(halo);
    } else if (themeKey === 'aurora') {
      const crystal = makeIceCrystal(0x7dd3fc);
      crystal.scale.setScalar(0.95);
      const frostRing = new THREE.Mesh(sharedGeos.thinRing, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.85, metalness: 0.6, roughness: 0.15 }));
      frostRing.scale.setScalar(1.15);
      frostRing.rotation.x = Math.PI / 3;
      spinSub = frostRing;
      group.add(crystal, frostRing);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture('rgba(240,252,255,1)', 'rgba(125,211,252,0.75)', 'rgba(129,140,248,0.12)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(4.2, 4.2, 1);
      group.add(halo);
    } else if (themeKey === 'candy') {
      const disc = new THREE.Mesh(sharedGeos.torus, new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xfb7185, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.2 }));
      disc.scale.setScalar(0.95);
      const innerRing = new THREE.Mesh(sharedGeos.torus, new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.55, roughness: 0.2 }));
      innerRing.scale.setScalar(0.5);
      const centerDot = new THREE.Mesh(sharedGeos.sphere, new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x34d399, emissiveIntensity: 0.6 }));
      centerDot.scale.setScalar(0.24);
      const stick = new THREE.Mesh(sharedGeos.stick, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
      stick.scale.set(1.2, 0.9, 1.2);
      stick.position.y = -0.9;
      group.add(disc, innerRing, centerDot, stick);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture('rgba(255,245,250,1)', 'rgba(249,168,212,0.75)', 'rgba(244,114,182,0.1)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(4.0, 4.0, 1);
      group.add(halo);
    } else {
      const core = new THREE.Mesh(sharedGeos.octa, new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.0, metalness: 0.9, roughness: 0.1 }));
      core.scale.setScalar(0.58);
      const ringA = new THREE.Mesh(sharedGeos.thinRing, new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
      ringA.scale.setScalar(1.25);
      ringA.rotation.x = Math.PI / 2.6;
      const ringB = new THREE.Mesh(sharedGeos.thinRing, new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      ringB.scale.setScalar(1.0);
      ringB.rotation.y = Math.PI / 3;
      spinSub = ringA;
      spinSub2 = ringB;
      group.add(core, ringA, ringB);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture('rgba(235,255,255,1)', 'rgba(34,211,238,0.75)', 'rgba(232,121,249,0.14)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(4.3, 4.3, 1);
      group.add(halo);
    }
    group.position.set(0, TREE_HEIGHT * 0.5 + 0.72, 0);
    topperContainer.add(group);
    currentTopper = { group, spinSub, spinSub2 };
  }

  function buildDecorationsForTheme(themeKey) {
    clearGroupWithDispose(decorGroup);
    ornaments = [];
    const TOTAL = Q.ornament;
    const SPIRAL_TOTAL = Q.spiral;
    for (let i = 0; i < TOTAL; i++) {
      const onSpiral = i < SPIRAL_TOTAL;
      let t, r, angle, y;
      if (onSpiral) {
        t = 0.06 + (i / SPIRAL_TOTAL) * 0.9;
        y = (0.48 - t * 0.96) * TREE_HEIGHT;
        r = t * TREE_BASE_RADIUS + 0.38;
        angle = t * Math.PI * 2 * SPIRAL_TURNS;
      } else {
        t = 0.12 + Math.random() * 0.84;
        y = (0.5 - t) * TREE_HEIGHT;
        r = t * TREE_BASE_RADIUS * (0.88 + Math.random() * 0.14);
        angle = Math.random() * Math.PI * 2;
      }

      let obj;
      let baseScale = 0.18;
      let selfSpin = 0;

      if (themeKey === 'classic') {
        if (i % 9 === 0) {
          const boxCols = [0xdc2626, 0x059669, 0x2563eb, 0xd97706];
          obj = makeGiftBox(boxCols[i % boxCols.length], 0xfde047);
          baseScale = 0.34;
          selfSpin = 0.8;
        } else if (i % 11 === 0) {
          obj = makeCandyCane(0xef4444, 0xffffff);
          baseScale = 0.32;
          selfSpin = 0.5;
        } else if (i % 13 === 0) {
          obj = makeGoldenBell();
          baseScale = 0.28;
          selfSpin = 0.7;
        } else {
          const cols = [0xdc2626, 0xf59e0b, 0x38bdf8, 0xfde68a, 0xe11d48, 0x34d399, 0xf8fafc];
          const hex = cols[i % cols.length];
          obj = new THREE.Mesh(sharedGeos.sphere, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.84, roughness: 0.16, emissive: hex, emissiveIntensity: 0.16 }));
          baseScale = 0.14 + (i % 4) * 0.025;
        }
      } else if (themeKey === 'aurora') {
        if (i % 4 === 0) {
          const crysCols = [0x7dd3fc, 0xc4b5fd, 0x5eead4, 0xe0f2fe];
          obj = makeIceCrystal(crysCols[i % crysCols.length]);
          baseScale = 0.24;
          selfSpin = 1.1;
        } else if (i % 7 === 0) {
          obj = new THREE.Mesh(sharedGeos.thinRing, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.65, metalness: 0.7, roughness: 0.15 }));
          baseScale = 0.24;
          selfSpin = 1.4;
        } else {
          const cols = [0xbae6fd, 0x818cf8, 0x2dd4bf, 0xffffff, 0xc084fc];
          const hex = cols[i % cols.length];
          obj = new THREE.Mesh(sharedGeos.sphere, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.72, roughness: 0.12, emissive: hex, emissiveIntensity: 0.28 }));
          baseScale = 0.14 + (i % 3) * 0.03;
        }
      } else if (themeKey === 'candy') {
        if (i % 5 === 0) {
          const glazes = [0xf472b6, 0x6ee7b7, 0xfde047, 0xc084fc, 0xfb7185];
          obj = makeDonut(glazes[i % glazes.length]);
          baseScale = 0.28;
          selfSpin = 0.9;
        } else if (i % 6 === 0) {
          obj = makeCandyCane(i % 12 === 0 ? 0xf43f5e : 0xf472b6, 0xffffff);
          baseScale = 0.34;
          selfSpin = 0.6;
        } else if (i % 7 === 0) {
          const pops = [0xf472b6, 0x34d399, 0xfacc15, 0x38bdf8];
          obj = makeLollipop(pops[i % pops.length]);
          baseScale = 0.32;
          selfSpin = 0.8;
        } else if (i % 8 === 0) {
          const boxCols = [0xf9a8d4, 0xa7f3d0, 0xfef08a, 0xddd6fe];
          obj = makeGiftBox(boxCols[i % boxCols.length], 0xf43f5e);
          baseScale = 0.31;
          selfSpin = 0.7;
        } else {
          const cols = [0xf9a8d4, 0x6ee7b7, 0xfde68a, 0xfb7185, 0xffffff, 0xc4b5fd];
          const hex = cols[i % cols.length];
          obj = new THREE.Mesh(sharedGeos.sphere, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.35, roughness: 0.22, emissive: hex, emissiveIntensity: 0.22 }));
          baseScale = 0.16 + (i % 3) * 0.025;
        }
      } else {
        if (i % 4 === 0) {
          const holos = [0x22d3ee, 0xe879f9, 0xfacc15, 0x4ade80];
          obj = makeCyberHolo(holos[i % holos.length]);
          baseScale = 0.26;
          selfSpin = 1.6;
        } else if (i % 5 === 0) {
          const ringCols = [0x22d3ee, 0xe879f9, 0xa855f7];
          obj = new THREE.Mesh(sharedGeos.thinRing, new THREE.MeshBasicMaterial({ color: ringCols[i % ringCols.length] }));
          baseScale = 0.26;
          selfSpin = 1.9;
        } else if (i % 7 === 0) {
          obj = makeGiftBox(0x111827, i % 14 === 0 ? 0x22d3ee : 0xe879f9);
          baseScale = 0.31;
          selfSpin = 1.2;
        } else {
          const cols = [0x22d3ee, 0xe879f9, 0xa855f7, 0xfacc15, 0x4ade80];
          const hex = cols[i % cols.length];
          obj = new THREE.Mesh(sharedGeos.sphere, new THREE.MeshStandardMaterial({ color: hex, metalness: 0.9, roughness: 0.1, emissive: hex, emissiveIntensity: 0.55 }));
          baseScale = 0.14 + (i % 3) * 0.025;
        }
      }

      obj.scale.setScalar(baseScale);
      const basePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      obj.position.copy(basePos);
      obj.rotation.set(Math.random() * 0.6, angle, Math.random() * 0.4);

      const exR = 8 + Math.random() * 14;
      const exTheta = Math.random() * Math.PI * 2;
      const exPhi = Math.acos(2 * Math.random() - 1);
      const explodePos = new THREE.Vector3(
        exR * Math.sin(exPhi) * Math.cos(exTheta) * 1.3,
        exR * Math.cos(exPhi) * 0.85,
        exR * Math.sin(exPhi) * Math.sin(exTheta) - 2.5
      );

      decorGroup.add(obj);
      ornaments.push({ obj, basePos, explodePos, phase: Math.random() * Math.PI * 2, baseScale, selfSpin });
    }
  }

  // =========================================================
  // Falling Snowflakes + Bokeh Orbs + Fireworks
  // =========================================================
  const SNOW_COUNT = Q.snow;
  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSpeeds = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 62;
    snowPos[i * 3 + 1] = (Math.random() - 0.5) * 42;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 44 - 6;
    snowSpeeds[i] = 0.015 + Math.random() * 0.024;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    size: 0.52,
    map: snowflakeTex,
    color: 0xfffaf0,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  scene.add(new THREE.Points(snowGeo, snowMat));

  const bokehOrbs = [];
  const BOKEH_COUNT = 26;
  for (let i = 0; i < BOKEH_COUNT; i++) {
    const mat = new THREE.SpriteMaterial({
      map: bokehTex,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.25 + Math.random() * 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const sz = 2.6 + Math.random() * 4.2;
    sp.scale.set(sz, sz, 1);
    sp.position.set((Math.random() - 0.5) * 42, (Math.random() - 0.5) * 26, -14 - Math.random() * 18);
    scene.add(sp);
    bokehOrbs.push({ sprite: sp, mat, phase: Math.random() * Math.PI * 2, baseY: sp.position.y, speed: 0.35 + Math.random() * 0.4 });
  }

  const activeFireworks = [];
  const MAX_ACTIVE_FIREWORKS = Q.maxFw;
  const fwColor = new THREE.Color(); // 复用的临时色，避免每帧创建对象
  // 每颗星的拖尾采样数：主星 + N 个延迟尾点，全部在 GPU 解析计算
  const FW_TRAIL_SEG = qualityTier === 'high' ? 5 : qualityTier === 'medium' ? 4 : 3;

  // ===== 高保真烟花：GPU 解析弹道 + 真实花型 =====
  // 参考真实烟火学：每发弹壳的星数/爆裂半径/升空高度/燃烧时长按口径联动，
  // 逐星受空气阻力、重力与稳态风场。位置公式 p(t)=p0+v0*(1-e^-kt)/k-0.5*g*t²+0.5*w*t²
  // 在顶点着色器解析求值，每帧只更新 uTime/uFlash 两个 uniform，
  // 上千颗粒子也不必 CPU 逐帧回填缓冲。
  const FW_VERT = `
    attribute vec3 aVel;
    attribute vec3 aColor;
    attribute float aDelay;
    attribute float aSeed;
    attribute float aSize;
    uniform float uTime;
    uniform vec3 uOrigin;
    uniform float uGravity;
    uniform float uDrag;
    uniform vec3 uWind;
    uniform float uFlash;
    uniform float uLife;
    uniform float uFade;
    uniform float uScale;
    uniform float uHueDrift;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      float t = uTime - aDelay;
      if (t < 0.0) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        vColor = vec3(0.0);
        vAlpha = 0.0;
        return;
      }
      // 带线性阻力的位移积分：v(t)=v0*e^-kt，∫v = v0*(1-e^-kt)/k
      float damp = (1.0 - exp(-uDrag * t)) / uDrag;
      vec3 p = uOrigin + aVel * damp;
      p.y -= 0.5 * uGravity * t * t;
      p += uWind * (0.5 * t * t);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float lifeT = clamp(uTime / uLife, 0.0, 1.0);
      // 逐星闪烁 + 尾点渐弱，营造 glitter 质感
      float tw = 0.78 + 0.22 * sin(uTime * (10.0 + aSeed * 6.0) + aSeed * 37.0);
      float trailFade = 1.0 - aDelay * 2.4;
      float sz = aSize * (1.0 - lifeT * 0.45) * tw * trailFade;
      gl_PointSize = sz * uScale / max(0.001, -mv.z);
      // 流光溢彩：每颗粒子按独立相位在色轮上缓慢流动
      vec3 flow = 0.5 + 0.5 * cos(6.2831 * (uTime * uHueDrift + aSeed + vec3(0.0, 0.33, 0.67)));
      vColor = aColor * trailFade * (0.68 + 0.32 * flow) * (1.0 - lifeT * 0.18);
      vColor = mix(vColor, vec3(1.0), uFlash * 0.9); // 炸裂瞬间白闪
      vAlpha = uFade * (1.0 - lifeT * lifeT);
    }
  `;
  const FW_FRAG = `
    uniform sampler2D uMap;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      gl_FragColor = vec4(vColor, vAlpha) * tex;
    }
  `;

  // 真实花型：参数随"弹壳口径"联动，重力/阻力/寿命/初速各成体系
  // - peony 牡丹：干净球形星点   - chrysanthemum 菊花：球形+拖尾
  // - willow 垂柳：金色长垂尾    - ring 环形：扁平光环
  // - palm 棕榈：粗壮长尾        - dahlia 大丽花：双层球
  // - glitter 碎星：密集闪烁
  const SHELL_TYPES = {
    peony: { gravity: 2.6, drag: 0.95, life: 2.6, spd: [6.5, 9.0], size: 0.62, hueSpread: 0.8 },
    chrysanthemum: { gravity: 3.0, drag: 0.78, life: 3.1, spd: [6.0, 8.8], size: 0.58, hueSpread: 0.55 },
    willow: { gravity: 4.2, drag: 0.55, life: 4.3, spd: [4.8, 7.2], size: 0.7, hueSpread: 0.1 },
    ring: { gravity: 2.2, drag: 1.05, life: 2.5, spd: [7.5, 9.5], size: 0.6, hueSpread: 0.7 },
    palm: { gravity: 3.4, drag: 0.5, life: 3.6, spd: [5.5, 8.0], size: 0.82, hueSpread: 0.25 },
    dahlia: { gravity: 2.7, drag: 0.85, life: 2.9, spd: [7.0, 10.2], size: 0.6, hueSpread: 0.95 },
    glitter: { gravity: 2.4, drag: 1.1, life: 3.2, spd: [6.0, 9.0], size: 0.5, hueSpread: 0.9 },
  };
  const NON_GOLD_SHELLS = ['peony', 'chrysanthemum', 'ring', 'palm', 'dahlia', 'glitter'];

  // 迪士尼风格烟花：升空拖尾弹 → 空中炸裂(白闪) → 花型星雨
  function disposeFirework(fw) {
    if (fw.rocket) {
      fireworksGroup.remove(fw.rocket);
      fw.rocket.material.dispose();
      fw.rocket = null;
    }
    if (fw.trail) {
      fireworksGroup.remove(fw.trail);
      fw.trailGeo.dispose();
      fw.trailMat.dispose();
      fw.trail = null;
    }
    if (fw.points) {
      fireworksGroup.remove(fw.points);
      fw.geo.dispose();
      fw.mat.dispose();
      fw.points = null;
    }
  }

  function spawnFirework(x, y, z, opts = {}) {
    const cfg = THEMES[state.theme];
    if (activeFireworks.length >= MAX_ACTIVE_FIREWORKS) {
      disposeFirework(activeFireworks.shift());
    }

    // 约 40% 为金色柳枝弹（迪士尼经典款），其余随机花型 + 主题色
    const isGold = opts.gold !== undefined ? opts.gold : Math.random() < 0.4;
    const shellName = isGold
      ? (Math.random() < 0.7 ? 'willow' : 'palm')
      : (opts.shell && SHELL_TYPES[opts.shell] ? opts.shell : NON_GOLD_SHELLS[Math.floor(Math.random() * NON_GOLD_SHELLS.length)]);
    const shell = SHELL_TYPES[shellName];
    // 流光溢彩：每发烟花一个起始色相，粒子沿角度铺开成彩虹环，并在生命周期内持续轮转
    // 主题色弹从主题烟花色中提取色相，保留主题基调；金色弹锁定金黄并微幅流动
    const hsl = { h: 0, s: 0, l: 0 };
    const picked = cfg.fireworkColors[Math.floor(Math.random() * cfg.fireworkColors.length)];
    fwColor.setHex(picked).getHSL(hsl);
    const hueBase = isGold ? 0.11 : hsl.h;
    const hueSpread = shell.hueSpread;
    const hueDrift = isGold ? 0.06 : 0.22 + Math.random() * 0.16;

    // ===== 阶段 1：升空火箭（带拖尾）=====
    const rocketMat = new THREE.SpriteMaterial({
      map: sparkleTex,
      color: isGold ? 0xffd700 : new THREE.Color().setHSL(hueBase, 0.9, 0.72),
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rocket = new THREE.Sprite(rocketMat);
    rocket.scale.set(0.72, 0.72, 1);
    const startY = -10.5;
    rocket.position.set(x, startY, z);
    fireworksGroup.add(rocket);

    // 估算升空耗时，供音效同步：v(t)=v0·e^(-kt)，k=-ln(0.36)
    // 到达目标高度 t=-ln(1-s·k/v0)/k；若不可达则由失速阈值决定
    const rocketVel0 = 21 + Math.random() * 4;
    const decayK = -Math.log(0.36);
    const riseRatio = ((y - startY) * decayK) / rocketVel0;
    const flightTime = riseRatio < 0.99
      ? -Math.log(1 - riseRatio) / decayK
      : Math.log(rocketVel0 / 2.2) / decayK;

    const TRAIL_COUNT = Q.trail;
    const trailGeo = new THREE.BufferGeometry();
    const trailPos = new Float32Array(TRAIL_COUNT * 3);
    const trailCol = new Float32Array(TRAIL_COUNT * 3);
    const trailAge = new Float32Array(TRAIL_COUNT);
      for (let i = 0; i < TRAIL_COUNT; i++) {
        trailPos[i * 3 + 1] = -1000; // 初始藏到视野外
        trailAge[i] = 999;
        // 尾迹沿长度铺一段小色相，形成流动光带
        fwColor.setHSL((hueBase + (i / TRAIL_COUNT) * hueSpread * 0.5) % 1, 0.92, 0.68);
        trailCol[i * 3] = fwColor.r;
        trailCol[i * 3 + 1] = fwColor.g;
        trailCol[i * 3 + 2] = fwColor.b;
      }
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trailMat = new THREE.PointsMaterial({
      size: 0.38,
      map: sparkleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trail = new THREE.Points(trailGeo, trailMat);
    fireworksGroup.add(trail);

    activeFireworks.push({
      phase: 'launch',
      x,
      y,
      z,
      rocketY: startY,
      rocketVel: rocketVel0,
      rocket,
      trail,
      trailGeo,
      trailMat,
      trailPos,
      trailAge,
      trailHead: 0,
      isGold,
      shellName,
      shell,
      hueBase,
      hueSpread,
      hueDrift,
      points: null,
      geo: null,
      mat: null,
      uniforms: null,
      age: 0,
      life: 0,
      flashAge: 0,
    });
    if (soundHooks && soundHooks.onLaunch) soundHooks.onLaunch(flightTime);
  }

  // ===== 阶段 2：炸裂成球 =====
  function burstFirework(fw) {
    if (soundHooks && soundHooks.onBurst) soundHooks.onBurst();
    fw.phase = 'burst';
    fireworksGroup.remove(fw.rocket);
    fw.rocket.material.dispose();
    fw.rocket = null;
    fireworksGroup.remove(fw.trail);
    fw.trailGeo.dispose();
    fw.trailMat.dispose();
    fw.trail = null;

    const shell = fw.shell;
    const starCount = fw.isGold ? Q.burstGold : Q.burstColor;
    // 每颗星生成 1 主点 + FW_TRAIL_SEG 个延迟尾点，尾点沿同一弹道依次出现形成彗尾
    const perStar = 1 + FW_TRAIL_SEG;
    const count = starCount * perStar;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3); // 占位：真实位置在顶点着色器解析
    const vel = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const delay = new Float32Array(count);
    const seed = new Float32Array(count);
    const size = new Float32Array(count);

    const spdMin = shell.spd[0];
    const spdRange = shell.spd[1] - spdMin;
    // 稳态风：每发风力固定，粒子受同一风向（真实烟火的特征）
    const windX = (Math.random() - 0.5) * 0.9;
    const windZ = (Math.random() - 0.5) * 0.4;

    for (let s = 0; s < starCount; s++) {
      const theta = Math.random() * Math.PI * 2;
      let phi = Math.acos(2 * Math.random() - 1);
      const r = Math.random();
      const spd = spdMin + Math.sqrt(r) * spdRange; // sqrt 分布：外层星更稀疏，接近真实球壳
      let dx, dy, dz;

      if (fw.shellName === 'ring') {
        // 环形：几乎共面，厚度很薄
        dy = (Math.random() - 0.5) * 0.1;
        dx = Math.cos(theta);
        dz = Math.sin(theta);
      } else if (fw.shellName === 'willow') {
        // 垂柳：上半为主、初速偏小，靠重力拉出长垂尾
        dy = Math.abs(Math.cos(phi)) * 0.9 - 0.1;
        dx = Math.sin(phi) * Math.cos(theta);
        dz = Math.sin(phi) * Math.sin(theta);
      } else if (fw.shellName === 'palm') {
        // 棕榈：少量粗壮放射星
        dy = Math.cos(phi) * 0.75;
        dx = Math.sin(phi) * Math.cos(theta);
        dz = Math.sin(phi) * Math.sin(theta);
      } else {
        dx = Math.sin(phi) * Math.cos(theta);
        dy = Math.cos(phi);
        dz = Math.sin(phi) * Math.sin(theta);
      }

      // 沿爆炸方位角铺开色相，形成彩虹环；金色弹只在金色附近微幅流动
      const ringHue = (theta / (Math.PI * 2)) * fw.hueSpread;
      const hueOffset = (ringHue + Math.random() * 0.08 + (fw.isGold ? 0 : s % 3 === 0 ? 0.5 : 0)) % 1;
      fwColor.setHSL((fw.hueBase + hueOffset) % 1, fw.isGold ? 0.92 : 0.95, 0.7);
      const starSeed = Math.random();
      // dahlia 双层：内层偏亮、速度更小
      const layerBoost = fw.shellName === 'dahlia' && s % 2 === 0 ? 0.62 : 1;

      for (let t = 0; t < perStar; t++) {
        const i = s * perStar + t;
        pos[i * 3] = fw.x;
        pos[i * 3 + 1] = fw.y;
        pos[i * 3 + 2] = fw.z;
        // 尾点速度略衰减，配合延迟形成拖尾
        const tailDecay = 1 - t * 0.03;
        const v = spd * layerBoost * tailDecay;
        vel[i * 3] = dx * v;
        vel[i * 3 + 1] = dy * v;
        vel[i * 3 + 2] = dz * v;
        col[i * 3] = fwColor.r;
        col[i * 3 + 1] = fwColor.g;
        col[i * 3 + 2] = fwColor.b;
        delay[i] = t * 0.035; // 每尾点延迟 35ms
        seed[i] = starSeed;
        size[i] = shell.size * (t === 0 ? 1 : 0.9 - t * 0.12);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));

    const uniforms = {
      uTime: { value: 0 },
      uOrigin: { value: new THREE.Vector3(fw.x, fw.y, fw.z) },
      uGravity: { value: shell.gravity },
      uDrag: { value: shell.drag },
      uWind: { value: new THREE.Vector3(windX, 0, windZ) },
      uFlash: { value: 1 },
      uLife: { value: shell.life },
      uFade: { value: 1 },
      uScale: { value: renderer.domElement.height * 0.5 },
      uHueDrift: { value: fw.hueDrift },
      uMap: { value: sparkleTex },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: FW_VERT,
      fragmentShader: FW_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false; // 顶点在 GPU 里解析位移，包围球不再准确
    fireworksGroup.add(points);
    fw.points = points;
    fw.geo = geo;
    fw.mat = mat;
    fw.uniforms = uniforms;
    fw.age = 0;
    fw.flashAge = 0;
    fw.life = shell.life;
  }

  function applyThemeToScene(themeKey) {
    const cfg = THEMES[themeKey];
    scene.fog.color.setHex(cfg.fog);
    snowMat.color.setHex(cfg.snowColor);
    warmKeyLight.color.setHex(cfg.keyLight);
    emeraldFill.color.setHex(cfg.fillLight);
    rimLight.color.setHex(cfg.rimLight);
    if (pedestalGlowRing) pedestalGlowRing.material.color.setHex(cfg.pedestalGlow);

    bokehOrbs.forEach((b, i) => {
      b.mat.color.setHex(cfg.bokehColors[i % cfg.bokehColors.length]);
    });

    recolorTreeParticles(themeKey);
    recolorRibbon(themeKey);
    buildTopperForTheme(themeKey);
    buildDecorationsForTheme(themeKey);
  }

  function updateScene(dt, elapsed, ef) {
    camera.position.z += (state.targetCameraZ - camera.position.z) * 0.09;

    if (!state.isDragging) {
      state.targetRotY += state.autoSpinSpeed * (1 - ef * 0.65) + state.pokeVelocity;
      state.pokeVelocity *= 0.93;
    }
    state.treeRotY += (state.targetRotY - state.treeRotY) * 0.1;
    state.treeRotX += (state.targetRotX - state.treeRotX) * 0.1;
    treeGroup.rotation.y = state.treeRotY;
    treeGroup.rotation.x = state.treeRotX * (1 - ef);

    pedestalGroup.scale.setScalar(Math.max(0.001, 1 - ef * 0.92));
    pedestalGroup.position.y = -ef * 3.0;

    // Tree particles morph + warm twinkle
    // GPU 路径：每帧只写 4 个 uniform，4500 个粒子的插值/旋转/闪烁全在顶点着色器算。
    // CPU 路径（?shader=off）：保留旧的逐帧循环，便于着色器兼容性排障。
    const swirlAngle = ef * (1 - ef) * 2.4;
    if (shaderOff) {
      const posArr = treeGeo.attributes.position.array;
      const colArr = treeGeo.attributes.color.array;
      const cosS = Math.cos(swirlAngle);
      const sinS = Math.sin(swirlAngle);
      const smoothstep = (e0, e1, x) => {
        const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      };
      for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const m = smoothstep(treeDelays[i] * 0.5, treeDelays[i] * 0.5 + 0.45, ef);
        let x = treeBasePos[i3] + (treeExplodePos[i3] - treeBasePos[i3]) * m;
        let y = treeBasePos[i3 + 1] + (treeExplodePos[i3 + 1] - treeBasePos[i3 + 1]) * m;
        let z = treeBasePos[i3 + 2] + (treeExplodePos[i3 + 2] - treeBasePos[i3 + 2]) * m;
        if (swirlAngle > 0.001) {
          const rx = x * cosS - z * sinS;
          z = x * sinS + z * cosS;
          x = rx;
        }
        const drift = 0.03 + m * 0.72;
        x += Math.sin(elapsed * 0.55 + treePhases[i] * 6.283) * drift;
        y += Math.cos(elapsed * 0.47 + treePhases[i] * 5.113) * drift * 0.82;
        z += Math.sin(elapsed * 0.41 + treePhases[i] * 4.271) * drift;
        posArr[i3] = x;
        posArr[i3 + 1] = y;
        posArr[i3 + 2] = z;
        const twinkle = 0.72 + 0.36 * Math.sin(elapsed * 3.1 + treePhases[i]);
        colArr[i3] = Math.min(1, treeBaseColors[i3] * twinkle);
        colArr[i3 + 1] = Math.min(1, treeBaseColors[i3 + 1] * twinkle);
        colArr[i3 + 2] = Math.min(1, treeBaseColors[i3 + 2] * twinkle);
      }
      treeGeo.attributes.position.needsUpdate = true;
      treeGeo.attributes.color.needsUpdate = true;
    } else {
      treeUniforms.uMorph.value = ef;
      treeUniforms.uTime.value = elapsed;
      treeUniforms.uSwirlCos.value = Math.cos(swirlAngle);
      treeUniforms.uSwirlSin.value = Math.sin(swirlAngle);
    }

    // Spiral ribbon morph
    const ribArr = ribbonGeo.attributes.position.array;
    for (let i = 0; i < RIBBON_POINTS; i++) {
      const i3 = i * 3;
      ribArr[i3] = ribbonBasePos[i3] + (ribbonExplodePos[i3] - ribbonBasePos[i3]) * ef;
      ribArr[i3 + 1] = ribbonBasePos[i3 + 1] + (ribbonExplodePos[i3 + 1] - ribbonBasePos[i3 + 1]) * ef;
      ribArr[i3 + 2] = ribbonBasePos[i3 + 2] + (ribbonExplodePos[i3 + 2] - ribbonBasePos[i3 + 2]) * ef;
    }
    ribbonGeo.attributes.position.needsUpdate = true;
    ribbonTubeMat.opacity = Math.max(0, (1 - ef * 1.6) * 0.9);
    ribbonTubeMesh.visible = ef < 0.65;

    // Counter-spiraling chasing fairy lights
    const fPos = fairyGeo.attributes.position.array;
    const fCol = fairyGeo.attributes.color.array;
    for (let i = 0; i < FAIRY_COUNT; i++) {
      const i3 = i * 3;
      fPos[i3] = fairyBasePos[i3] + (fairyExplodePos[i3] - fairyBasePos[i3]) * ef;
      fPos[i3 + 1] = fairyBasePos[i3 + 1] + (fairyExplodePos[i3 + 1] - fairyBasePos[i3 + 1]) * ef;
      fPos[i3 + 2] = fairyBasePos[i3 + 2] + (fairyExplodePos[i3 + 2] - fairyBasePos[i3 + 2]) * ef;
      const chase = 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(i * 0.28 - elapsed * 5.2), 2);
      fCol[i3] = Math.min(1, fairyBaseCols[i3] * chase);
      fCol[i3 + 1] = Math.min(1, fairyBaseCols[i3 + 1] * chase);
      fCol[i3 + 2] = Math.min(1, fairyBaseCols[i3 + 2] * chase);
    }
    fairyGeo.attributes.position.needsUpdate = true;
    fairyGeo.attributes.color.needsUpdate = true;

    // Orbiting fireflies
    for (let i = 0; i < fireflies.length; i++) {
      const ff = fireflies[i];
      const fa = elapsed * ff.speed + ff.phase;
      const fr = ff.r + ef * 6.5;
      ff.sprite.position.set(Math.cos(fa) * fr, ff.yBase + Math.sin(elapsed * 1.3 + ff.phase) * 0.85, Math.sin(fa) * fr);
      ff.mat.opacity = 0.45 + 0.45 * Math.sin(elapsed * 3.5 + ff.phase);
    }

    // Ornaments
    for (let i = 0; i < ornaments.length; i++) {
      const item = ornaments[i];
      item.obj.position.lerpVectors(item.basePos, item.explodePos, ef);
      if (ef > 0.02) item.obj.position.y += Math.sin(elapsed * 1.4 + item.phase) * 0.25 * ef;
      if (item.selfSpin > 0) item.obj.rotation.y += dt * item.selfSpin;
      item.obj.scale.setScalar(item.baseScale * (1 + ef * 0.42));
    }

    // Topper
    if (currentTopper) {
      currentTopper.group.rotation.y = elapsed * 0.9;
      if (currentTopper.spinSub) currentTopper.spinSub.rotation.z = elapsed * 1.4;
      if (currentTopper.spinSub2) currentTopper.spinSub2.rotation.x = -elapsed * 1.7;
      const tScale = Math.max(0.01, (1 - ef * 0.85) * (1 + 0.07 * Math.sin(elapsed * 3.2)));
      currentTopper.group.scale.setScalar(tScale);
      currentTopper.group.position.y = TREE_HEIGHT * 0.5 + 0.72 + ef * 4.5;
    }

    // Snowflakes
    const sArr = snowGeo.attributes.position.array;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const i3 = i * 3;
      sArr[i3 + 1] -= snowSpeeds[i] * (1 + ef * 0.5);
      sArr[i3] += Math.sin(elapsed * 0.7 + i) * 0.006;
      if (sArr[i3 + 1] < -21) sArr[i3 + 1] = 21;
    }
    snowGeo.attributes.position.needsUpdate = true;

    // Bokeh orbs
    for (let i = 0; i < bokehOrbs.length; i++) {
      const b = bokehOrbs[i];
      b.sprite.position.y = b.baseY + Math.sin(elapsed * b.speed + b.phase) * 0.9;
    }

    // Fireworks physics：升空 → 炸裂 → 瀑布
    for (let f = activeFireworks.length - 1; f >= 0; f--) {
      const fw = activeFireworks[f];

      if (fw.phase === 'launch') {
        // 火箭升空并逐渐减速，到目标高度或失速时炸裂
        fw.rocketY += fw.rocketVel * dt;
        fw.rocketVel *= Math.pow(0.36, dt);
        fw.rocket.position.y = fw.rocketY;
        fw.rocket.material.opacity = 0.82 + 0.18 * Math.sin(elapsed * 28);
        fw.rocket.scale.setScalar(0.6 + 0.18 * Math.sin(elapsed * 22));
        if (!fw.isGold) {
          fw.rocket.material.color.setHSL((fw.hueBase + elapsed * fw.hueDrift) % 1, 0.9, 0.72);
        }

        // 拖尾写入环形缓冲，随后缓慢下垂淡出
        const h = fw.trailHead;
        fw.trailPos[h * 3] = fw.x;
        fw.trailPos[h * 3 + 1] = fw.rocketY;
        fw.trailPos[h * 3 + 2] = fw.z;
        fw.trailAge[h] = 0;
        fw.trailHead = (h + 1) % fw.trailAge.length;
        const tc = fw.trailGeo.attributes.color.array;
        for (let k = 0; k < fw.trailAge.length; k++) {
          fw.trailAge[k] += dt;
          if (fw.trailAge[k] < 0.62) {
            fw.trailPos[k * 3] += (Math.random() - 0.5) * 0.05;
            fw.trailPos[k * 3 + 1] -= 0.6 * dt;
            // 尾迹色相持续流动
            fwColor.setHSL(
              (fw.hueBase + (k / fw.trailAge.length) * fw.hueSpread * 0.5 + elapsed * fw.hueDrift) % 1,
              0.92,
              0.68
            );
            tc[k * 3] = fwColor.r;
            tc[k * 3 + 1] = fwColor.g;
            tc[k * 3 + 2] = fwColor.b;
          } else {
            fw.trailPos[k * 3 + 1] = -1000;
          }
        }
        fw.trailGeo.attributes.position.needsUpdate = true;
        fw.trailGeo.attributes.color.needsUpdate = true;
        if (fw.rocketY >= fw.y || fw.rocketVel < 2.2) burstFirework(fw);
        continue;
      }

      // 炸裂阶段：位置/颜色/闪烁全在顶点着色器解析计算，这里只推进 uniform。
      // 每发烟花每帧 5 次赋值，替代旧的逐粒子循环（数千次缓冲写入）。
      fw.age += dt;
      fw.flashAge += dt;
      if (fw.age >= fw.life) {
        disposeFirework(fw);
        activeFireworks.splice(f, 1);
        continue;
      }
      const u = fw.uniforms;
      u.uTime.value = fw.age;
      u.uFlash.value = Math.max(0, 1 - fw.flashAge / 0.22); // 炸裂瞬间白闪
      u.uFade.value = Math.max(0, 1 - Math.pow(fw.age / fw.life, 2.2)); // 末期柔和淡出
    }
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    // 点精灵的屏幕尺寸按画布高度缩放，resize 后必须同步 uniform
    const halfH = renderer.domElement.height * 0.5;
    treeUniforms.uScale.value = halfH;
    activeFireworks.forEach((fw) => {
      if (fw.uniforms) fw.uniforms.uScale.value = halfH;
    });
  }

  function render() {
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    renderer,
    qualityTier,
    photoGroup,
    applyThemeToScene,
    setSoundHooks,
    spawnFirework,
    updateScene,
    resize,
    render,
  };
}
