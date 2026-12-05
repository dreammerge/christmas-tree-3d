/**
 * 自动演示模式（?demo=1）：循环「聚成树 → 炸裂照片墙 → 放大特写」，
 * 并隐藏全部交互 UI，适合录屏、投屏、当氛围背景。
 *
 * 与 #4 的实现差异：这里复用项目自身的 setMode / zoomInCard，
 * 所以演示走的是与手动操作完全相同的弹簧动画与相册状态，不会出现两套逻辑不同步。
 */

const SEQUENCE = [
  { mode: 'tree', hold: 6.5 },
  { mode: 'exploded', hold: 5.5 },
  { mode: 'zoom', hold: 4.5 },
];

export function isDemoMode() {
  return new URLSearchParams(window.location.search).get('demo') === '1';
}

export function createDemoController({ setMode, zoomInCard, zoomOutCard, stepCarousel, getCenterIndex }) {
  let active = isDemoMode();
  let step = 0;
  let elapsed = 0;

  function enter(stepIndex) {
    const phase = SEQUENCE[stepIndex];
    if (phase.mode === 'zoom') {
      zoomOutCard(); // 先退出放大，确保从干净状态起手
      stepCarousel(1);
      const idx = getCenterIndex();
      if (idx >= 0) zoomInCard(idx);
    } else {
      zoomOutCard();
      setMode(phase.mode, '状态: 🎬 自动演示', '?demo=1 · 去掉参数即可正常交互');
    }
  }

  function init() {
    if (!active) return false;
    document.body.classList.add('demo-mode');
    const entry = document.getElementById('entry-screen');
    if (entry) entry.classList.add('hidden');
    step = 0;
    elapsed = 0;
    enter(0);
    return true;
  }

  function update(dt) {
    if (!active) return;
    elapsed += dt;
    if (elapsed < SEQUENCE[step].hold) return;
    elapsed = 0;
    step = (step + 1) % SEQUENCE.length;
    enter(step);
  }

  function stop() {
    if (!active) return;
    active = false;
    document.body.classList.remove('demo-mode');
    zoomOutCard();
  }

  return { init, update, stop, isActive: () => active };
}
