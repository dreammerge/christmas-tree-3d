/**
 * 把当前画面导出成一张可直接分享的高清 PNG。
 *
 * 关键点：
 * 1. WebGL 默认在合成后清空绘制缓冲，必须在同一个同步任务里先 render() 再 drawImage，
 *    否则拿到的是空白图。
 * 2. 渲染器开了 alpha:true，导出的画布背景是透明的，需要先铺一层与主题一致的深色渐变。
 * 3. 星尘是独立的 2D canvas，要叠加进导出图；DOM 标题与状态栏不适合截图，改用
 *    程序绘制的标题 + 水印，画面更干净。
 * 4. iOS Safari 会忽略 <a download>，改走新标签打开让用户长按保存。
 */
import { THEMES, HOLIDAY_YEAR, BRAND_CONFIG } from './config.js';

const WATERMARK = BRAND_CONFIG.name;

function hexToRgb(hex) {
  const h = typeof hex === 'number' ? hex.toString(16).padStart(6, '0') : String(hex).replace('#', '');
  const n = parseInt(h.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function drawBackdrop(ctx, w, h, themeKey) {
  const fog = hexToRgb(THEMES[themeKey]?.fog ?? 0x03080e);
  const top = `rgb(${Math.round(fog.r * 0.5)}, ${Math.round(fog.g * 0.5)}, ${Math.round(fog.b * 0.6)})`;
  const bottom = `rgb(${fog.r}, ${fog.g}, ${fog.b})`;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // 几团极淡的暖光，贴近页面本身的氛围
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.1, 0, w * 0.5, h * 0.1, h * 0.75);
  glow.addColorStop(0, 'rgba(255, 214, 150, 0.12)');
  glow.addColorStop(1, 'rgba(255, 214, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawCaption(ctx, w, h, themeKey) {
  const cfg = THEMES[themeKey] ?? THEMES.classic;
  const accent = hexToRgb(cfg.keyLight ?? 0xffd782);
  const mainSize = Math.max(24, Math.round(w * 0.048));
  const subSize = Math.max(11, Math.round(w * 0.015));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.shadowColor = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.6)`;
  ctx.shadowBlur = mainSize * 0.8;
  ctx.fillStyle = '#fff6da';
  ctx.font = `600 ${mainSize}px Georgia, "Times New Roman", serif`;
  ctx.fillText(cfg.title || 'Merry Christmas', w / 2, h - subSize * 3.6);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(255, 244, 214, 0.72)';
  ctx.font = `${subSize}px Georgia, serif`;
  ctx.fillText(`${HOLIDAY_YEAR} · A Little Christmas Magic`, w / 2, h - subSize * 1.9);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 244, 214, 0.4)';
  ctx.font = `${Math.max(9, subSize * 0.8)}px sans-serif`;
  ctx.fillText(WATERMARK, w - subSize * 1.2, h - subSize * 0.6);
}

function isIOS() {
  return /iP(hone|od|ad)/.test(navigator.platform) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * @returns {Promise<boolean>} 是否成功触发保存（iOS 弹窗被拦截时返回 false）
 */
export async function saveCurrentImage({ renderer, render, stardustCanvas, theme }) {
  const gl = renderer.domElement;

  // 必须在同一个同步任务里重绘再取像素，否则 WebGL 缓冲已被清空
  render();
  const out = document.createElement('canvas');
  out.width = gl.width;
  out.height = gl.height;
  const ctx = out.getContext('2d');
  drawBackdrop(ctx, out.width, out.height, theme);
  ctx.drawImage(gl, 0, 0, out.width, out.height);

  // 叠加星尘光尾（独立 2D 画布）
  if (stardustCanvas && stardustCanvas.width && stardustCanvas.height) {
    ctx.drawImage(stardustCanvas, 0, 0, out.width, out.height);
  }
  drawCaption(ctx, out.width, out.height, theme);

  const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const filename = `christmas-tree-${stamp}.png`;

  let opened;
  if (isIOS()) {
    // iOS Safari 忽略 download 属性，只能开新标签让用户长按保存
    opened = window.open(url, '_blank');
  } else {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    opened = link;
  }
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return Boolean(opened);
}
