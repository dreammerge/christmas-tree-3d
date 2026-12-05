import { MEDIAPIPE_CDN_BASES } from './config.js';
import { state } from './state.js';

function loadScriptWithTimeout(url, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      s.remove();
      reject(new Error('Script load timeout: ' + url));
    }, timeoutMs);

    s.src = url;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    s.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      s.remove();
      reject(new Error('Script load failed: ' + url));
    };
    document.head.appendChild(s);
  });
}

async function ensureMediaPipeHands() {
  if (typeof window.Hands === 'function') {
    return MEDIAPIPE_CDN_BASES[0];
  }
  for (const base of MEDIAPIPE_CDN_BASES) {
    try {
      await loadScriptWithTimeout(base + 'hands.js', 9000);
      if (typeof window.Hands === 'function') {
        return base;
      }
    } catch {
      // Try next configured CDN mirror
    }
  }
  throw new Error('MEDIAPIPE_UNAVAILABLE');
}

function classifyGesture(lm, prevGesture) {
  const wrist = lm[0];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wasPeace = prevGesture === 'peace';
  const wasPoint = prevGesture === 'point';
  const wasPinch = prevGesture === 'pinch';

  // 手指伸直用「指尖到手腕 / PIP 到手腕」的比值，不受手掌远近影响。
  // 迟滞：维持当前手势时放宽阈值、进入新手势时收紧阈值，避免边界抖动来回跳。
  const straightRatio = (tip, pip) => dist(tip, wrist) / Math.max(0.001, dist(pip, wrist));
  const indexRatio = straightRatio(lm[8], lm[6]);
  const middleRatio = straightRatio(lm[12], lm[10]);
  const ringRatio = straightRatio(lm[16], lm[14]);
  const pinkyRatio = straightRatio(lm[20], lm[18]);

  const indexOpen = indexRatio > ((wasPeace || wasPoint) ? 1.08 : 1.16);
  const middleOpen = middleRatio > (wasPeace ? 1.07 : 1.2);
  const ringOpen = ringRatio > 1.16;
  const pinkyOpen = pinkyRatio > 1.16;
  const thumbOpen = dist(lm[4], lm[17]) > dist(lm[2], lm[17]) * 1.08;

  // ===== 🤏 捏合 vs ✊ 握拳：用「对指几何」本质区分 =====
  // 关键是拇指尖相对食指的位置，而不是其他手指是否伸直：
  // - 捏合（对指）：拇指尖贴食指尖，远离食指根部 → baseGap/tipGap 通常 > 1.6
  // - 握拳（横搭）：拇指尖搭在食指中节，离指尖和根部差不多 → baseGap/tipGap ≈ 0.8~1.0
  // 这个比值不受食指弯曲程度影响，能同时解决「抓取式捏合被误判成握拳」和
  // 「握拳时拇指贴食指被误判成捏合」两个方向的错误。
  const palmSize = Math.max(0.001, dist(wrist, lm[9]));
  const tipGap = dist(lm[4], lm[8]); // 拇指尖 ↔ 食指尖
  const baseGap = dist(lm[4], lm[5]); // 拇指尖 ↔ 食指根部(MCP)
  const tipToBase = baseGap / Math.max(0.001, tipGap);
  // 迟滞：进入捏合要求更严格(1.7)，维持时放宽(1.35)防抖松手
  const pinchRatio = wasPinch ? 1.35 : 1.7;
  if (tipGap < palmSize * (wasPinch ? 0.58 : 0.44) && tipToBase >= pinchRatio) {
    return 'pinch';
  }

  // ===== ✊ 握拳 =====
  // 四指蜷缩 + 拇指未张开（拇指贴着食指）。拇指横搭时 tipToBase 低，不会走到上面的 pinch。
  const allFourCurled = indexRatio < 1.08 && middleRatio < 1.08 && ringRatio < 1.08 && pinkyRatio < 1.08;
  if (allFourCurled && !thumbOpen) return 'fist';

  // 单指/剪刀优先于「五指张开」：比剪刀手时拇指常张开，若先判 open 容易误触发炸裂
  if (indexOpen && !middleOpen && !ringOpen && !pinkyOpen) return 'point';
  if (indexOpen && middleOpen && !ringOpen && !pinkyOpen) return 'peace';
  const openCount = [thumbOpen, indexOpen, middleOpen, ringOpen, pinkyOpen].filter(Boolean).length;
  if (openCount >= 4) return 'open';
  return 'other';
}

export function createGestureController({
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
  triggerFirework,
  grabMoveBy,
  grabRelease,
  updateGalleryCounter,
  updateStatus,
  showToast,
}) {
  let mediaStream = null;
  let handsInstance = null;
  let camLoopId = null;
  let isStarting = false;
  // 捏合丢失帧计数：连续多帧未识别到 pinch 才真正松手，避免抖动导致「抓了就掉」
  let pinchLostFrames = 0;
  const PINCH_RELEASE_FRAMES = 8;

  // 分级防抖（参考 #8）：不同动作需要连续保持的帧数不同。
  // 模式切换这类"重"动作要稳定确认，切照片/放烟花这类轻量动作走快通道。
  const HOLD_FRAMES = { open: 6, fist: 6, peace: 5, point: 4, pinch: 2 };

  // 手势推理连续失败计数：偶发单帧不打扰用户，连续失败才提示降级
  let consecutiveErrors = 0;
  const ERROR_LIMIT = 30;

  // 手势 → 气泡文案映射（3D 场景内的漂浮反馈）
  const GESTURE_BUBBLE = {
    open: { emoji: '✋', label: '五指张开 · 展开照片墙' },
    fist: { emoji: '✊', label: '握拳 · 还原圣诞树' },
    point: { emoji: '☝️', label: '单指 · 上下缩放照片' },
    peace: { emoji: '✌️', label: '剪刀手 · 放烟花' },
    pinch: { emoji: '🤏', label: '捏合中 · 抓住照片' },
    other: { emoji: '🖐', label: '调整手势中' },
  };

  function updateGestureBubble(gesture) {
    if (!gestureBubble) return;
    if (!gesture || gesture === 'none') {
      gestureBubble.classList.remove('visible', 'pinching');
      return;
    }
    const info = GESTURE_BUBBLE[gesture] || GESTURE_BUBBLE.other;
    if (gestureBubbleEmoji) gestureBubbleEmoji.textContent = info.emoji;
    if (gestureBubbleLabel) gestureBubbleLabel.textContent = info.label;
    gestureBubble.classList.add('visible');
    gestureBubble.classList.toggle('pinching', gesture === 'pinch');
  }

  function drawHandOverlay(landmarks, gesture) {
    const ctx = camOverlay.getContext('2d');
    camOverlay.width = camOverlay.clientWidth || 128;
    camOverlay.height = camOverlay.clientHeight || 96;
    const w = camOverlay.width;
    const h = camOverlay.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;

    // 拇指尖(4)与食指尖(8)连线：绿色=识别为捏合，黄色=尚未捏合
    const t = landmarks[4];
    const i = landmarks[8];
    ctx.strokeStyle = gesture === 'pinch' ? '#4ade80' : 'rgba(253,230,138,0.6)';
    ctx.lineWidth = gesture === 'pinch' ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo((1 - t.x) * w, t.y * h);
    ctx.lineTo((1 - i.x) * w, i.y * h);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    for (let k = 0; k < landmarks.length; k++) {
      ctx.beginPath();
      ctx.arc((1 - landmarks[k].x) * w, landmarks[k].y * h, k === 8 || k === 4 ? 3.5 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前识别到的手势，便于直观调试
    ctx.fillStyle = gesture === 'pinch' ? '#4ade80' : '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(gesture === 'pinch' ? 'PINCH ✓' : gesture || '', 4, 13);
  }

  function onHandResults(results) {
    const multi = results && results.multiHandLandmarks;
    if (!multi || !multi.length) {
      drawHandOverlay(null, null);
      updateGestureBubble(null);
      state.lastHandX = null;
      state.lastHandY = null;
      state.lastPinchX = null;
      state.lastPinchY = null;
      state.gestureHoldFrames = 0;
      state.lastDetectedGesture = 'none';
      // 手离开视野视为松手，同时允许剪刀手再次触发
      state.peaceFireworkFired = false;
      pinchLostFrames++;
      if (pinchLostFrames >= 3) grabRelease();
      return;
    }
    const lm = multi[0];
    const gesture = classifyGesture(lm, state.lastDetectedGesture);
    drawHandOverlay(lm, gesture);
    updateGestureBubble(gesture);
    const palmX = 1 - lm[9].x;

    // 捏合丢失帧管理：只要仍识别为 pinch 就清零，累计到阈值才松手
    if (gesture === 'pinch') pinchLostFrames = 0;
    else if (state.grabbedCardIndex >= 0) {
      pinchLostFrames++;
      if (pinchLostFrames >= PINCH_RELEASE_FRAMES) {
        grabRelease();
        pinchLostFrames = 0;
      }
    }

    if (gesture === state.lastDetectedGesture) state.gestureHoldFrames++;
    else {
      // 手势类型切换时清空追踪点，避免不同手势间的坐标跳变被误判为位移
      // 注意：不在切换瞬间释放捏合，交给上面的丢失帧计数延迟处理
      state.peaceFireworkFired = false;
      state.lastDetectedGesture = gesture;
      state.gestureHoldFrames = 1;
      state.lastHandX = null;
      state.lastHandY = null;
      state.lastPinchX = null;
      state.lastPinchY = null;
    }

    if (gesture === 'open') {
      if (state.gestureHoldFrames >= HOLD_FRAMES.open && state.mode !== 'exploded') {
        setMode('exploded', '状态: ✋ 五指张开', '魔法已开启 · 左右挥手翻页');
      }
      if (state.lastHandX !== null && state.mode === 'exploded') {
        const dx = palmX - state.lastHandX;
        if (Math.abs(dx) > 0.012) {
          if (state.zoomedCardIndex >= 0) zoomOutCard();
          state.carouselIndex -= dx * 6.5;
          state.flippedCardIndex = -1;
          updateGalleryCounter();
          updateStatus('状态: 👋 挥手翻页', '左右摆动切换拍立得照片', true);
        }
      }
      state.lastHandX = palmX;
    } else if (gesture === 'fist') {
      if (state.gestureHoldFrames >= HOLD_FRAMES.fist && state.mode !== 'tree') {
        setMode('tree', '状态: ✊ 握拳', '正在还原圣诞树...');
      }
      state.lastHandX = null;
    } else if (gesture === 'point') {
      // 单指（食指）独立动作：纵向移动缩放照片，横向移动仍可拨动旋转
      const tipX = 1 - lm[8].x;
      const tipY = lm[8].y; // MediaPipe 坐标 y 向下增大：向上移动 dy<0
      // 连续 4 帧稳定识别为单指后才执行动作，避免从剪刀手等抖动切换过来时误缩放
      if (state.gestureHoldFrames >= HOLD_FRAMES.point && state.lastHandX !== null && state.lastHandY !== null) {
        const dy = tipY - state.lastHandY;
        if (Math.abs(dy) > 0.006) {
          zoomByHand(dy); // 向上放大 / 向下缩小
        } else {
          const dx = tipX - state.lastHandX;
          if (Math.abs(dx) > 0.006) {
            state.pokeVelocity += dx * 0.42;
            if (state.zoomedCardIndex < 0) {
              updateStatus('状态: ☝️ 单指拨动', '拨动圣诞树加速旋转 · 上下移动缩放照片', true);
            }
          }
        }
      }
      state.lastHandX = tipX;
      state.lastHandY = tipY;
    } else if (gesture === 'peace') {
      // ✌️ 剪刀手：走快通道，保持 3 帧后放一轮烟花，松开再比可连放
      if (state.gestureHoldFrames >= HOLD_FRAMES.peace && !state.peaceFireworkFired) {
        state.peaceFireworkFired = true;
        triggerFirework();
        updateStatus('状态: ✌️ 胜利烟花', '剪刀手放烟花 · 松开再比可连放', true);
      }
      state.lastHandX = null;
      state.lastHandY = null;
    } else if (gesture === 'pinch') {
      // 🤏 捏合：走快通道（2 帧）起手锁定居中卡片，之后指尖位移逐帧驱动卡片跟随。
      // 起手确认只需 2 帧，避免用户捏一下要等半拍；但拖动一旦开始就实时响应。
      const pinchX = 1 - lm[8].x;
      const pinchY = lm[8].y;
      if (state.grabbedCardIndex < 0 && state.gestureHoldFrames >= HOLD_FRAMES.pinch) grabMoveBy(0, 0);
      if (state.lastPinchX !== null && state.lastPinchY !== null) {
        const dx = pinchX - state.lastPinchX;
        const dy = pinchY - state.lastPinchY;
        if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) {
          grabMoveBy(dx, dy);
        }
      }
      state.lastPinchX = pinchX;
      state.lastPinchY = pinchY;
      state.lastHandX = null;
      state.lastHandY = null;
    } else {
      state.lastHandX = null;
      state.lastHandY = null;
    }
  }

  function stopCamera() {
    state.cameraActive = false;
    isStarting = false;
    if (camLoopId) {
      cancelAnimationFrame(camLoopId);
      camLoopId = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    camVideo.srcObject = null;
    camVideo.style.display = 'none';
    camOverlay.style.display = 'none';
    snowflakeIcon.style.display = 'block';
    updateGestureBubble(null);
    camBox.classList.remove('active');
    camToggleBtn.textContent = 'OPEN';
  }

  function describeCameraError(err) {
    if (location.protocol === 'file:') {
      return '本地文件方式（file://）无法授权摄像头，请改用 https 网址打开后再点 OPEN';
    }
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
      return '摄像头权限被拒绝：请在地址栏的锁/摄像头图标里改为「允许」，然后刷新重试';
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
      return '没有找到可用的摄像头设备';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '摄像头被其他应用占用，请先关闭相机/视频通话类应用再试';
    }
    return '摄像头开启失败（' + ((err && (err.message || err.name)) || '未知错误') + '）';
  }

  async function startCamera() {
    if (isStarting) return;

    // file:// 与 http:// 下浏览器一律拒绝 getUserMedia，先给出明确原因
    if (location.protocol === 'file:') {
      showToast(describeCameraError({ name: 'NotAllowedError' }), 4600);
      return;
    }
    if (!window.isSecureContext) {
      showToast('当前是 http:// 地址，浏览器只允许在 HTTPS 下调用摄像头；请改用 https 网址', 4600);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('当前浏览器不支持摄像头调用，可用鼠标或底部按钮体验全部特效');
      return;
    }

    isStarting = true;
    camToggleBtn.textContent = 'LOADING...';

    // 先开预览：模型加载失败也保留画面，便于区分「权限问题」还是「网络问题」
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
    } catch (err) {
      isStarting = false;
      stopCamera();
      showToast(describeCameraError(err), 4600);
      return;
    }

    state.cameraActive = true;
    isStarting = false;
    camBox.classList.add('active');
    snowflakeIcon.style.display = 'none';
    camVideo.style.display = 'block';
    camOverlay.style.display = 'block';
    camToggleBtn.textContent = 'CLOSE';
    updateStatus('状态: 摄像头已开启', '正在加载手势识别模型…', false);

    // 再按需加载 MediaPipe（国内镜像优先）；失败只降级，不关摄像头
    let handsReady = false;
    try {
      const cdnBase = await ensureMediaPipeHands();
      if (!handsInstance && typeof window.Hands === 'function') {
        handsInstance = new window.Hands({ locateFile: (file) => cdnBase + file });
        // 捏合依赖两根指尖的精确距离，用 full 模型提升关键点精度（lite 模型在低分辨率下指尖抖动明显）
        handsInstance.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.65, minTrackingConfidence: 0.6 });
        handsInstance.onResults(onHandResults);
        if (typeof handsInstance.initialize === 'function') {
          await Promise.race([
            handsInstance.initialize(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('MODEL_TIMEOUT')), 20000)),
          ]);
        }
        handsReady = true;
      }
    } catch (err) {
      handsReady = false;
    }

    if (handsReady) {
      updateStatus('状态: 摄像头已开启', '拇指+食指捏合抓卡片 · 小窗绿线=已识别 ✨', false);
    } else {
      updateStatus('状态: 摄像头已开启', '画面正常，但手势模型没加载成功', false);
      showToast('摄像头已打开，手势模型加载失败（网络原因）：可继续用屏幕按钮操作', 4200);
    }

    let busy = false;
    const processFrame = async () => {
      // 先把下一帧排进队列：即使这一帧的推理抛错（视频未就绪、GPU 上下文丢失、
      // ROI 异常），循环也绝不中断。stopCamera() 会 cancelAnimationFrame 这个 id。
      if (!state.cameraActive) return;
      try {
        if (handsReady && handsInstance && !busy && camVideo.readyState >= 2) {
          busy = true;
          try {
            await handsInstance.send({ image: camVideo });
            consecutiveErrors = 0;
          } catch (err) {
            consecutiveErrors++;
            if (consecutiveErrors === ERROR_LIMIT) {
              updateStatus('状态: ⚠️ 手势推理异常', '鼠标与底部按钮仍可正常使用', true);
            }
          } finally {
            busy = false;
          }
        }
      } finally {
        camLoopId = requestAnimationFrame(processFrame);
      }
    };
    camLoopId = requestAnimationFrame(processFrame);
  }

  function toggleCamera() {
    if (state.cameraActive) stopCamera();
    else startCamera();
  }

  camBox.addEventListener('click', toggleCamera);
  camToggleBtn.addEventListener('click', toggleCamera);
  window.addEventListener('beforeunload', stopCamera);

  return { startCamera, stopCamera };
}
