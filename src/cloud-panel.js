/**
 * Cloud sync UI: phone sign-in, per-user gallery backup/restore, AI wishes.
 * All network work goes through src/cloud.js; this file only wires the DOM.
 */
import {
  downloadGalleryPhoto,
  generateWish,
  getSession,
  isCloudOrigin,
  isCloudReady,
  loadCloudGallery,
  saveCloudGallery,
  sendPhoneCode,
  signOut,
  uploadGalleryPhoto,
  verifyPhoneCode,
} from './cloud.js';
import { state } from './state.js';

const $ = (id) => document.getElementById(id);

function friendlyError(error) {
  if (!error) return '操作失败，请重试';
  const code = error.code || error.kind || '';
  if (code === 'quota_rate_limited' || error.retryAfterMs) return '请求太频繁，请稍后再试';
  if (String(code).startsWith('quota_')) return '云服务额度暂不可用，请稍后再试';
  if (String(code).startsWith('network') || error.name === 'TypeError') return '网络异常，请检查连接后重试';
  if (String(code).startsWith('auth_')) return '云服务暂时无法验证，请稍后再试';
  if (String(code).startsWith('gateway_') || String(code).startsWith('model_')) return 'AI 服务暂时不可用，请重试';
  return error.message || '操作失败，请重试';
}

export function createCloudPanel({ galleryEditor, showToast }) {
  const modal = $('cloud-modal');
  const authView = $('cloud-auth-view');
  const signedView = $('cloud-signed-view');
  const msg = $('cloud-msg');
  const userLabel = $('cloud-user');
  const phoneInput = $('cloud-phone');
  const codeInput = $('cloud-code');
  const sendBtn = $('cloud-send-code');
  const loginBtn = $('cloud-login');
  const uploadBtn = $('cloud-upload');
  const downloadBtn = $('cloud-download');
  const logoutBtn = $('cloud-logout');
  const topicInput = $('cloud-wish-topic');
  const aiBtn = $('cloud-ai-wish');
  const aiResult = $('cloud-ai-result');
  const applyBtn = $('cloud-apply-wish');

  let currentSession = null;
  let generatedWish = '';
  let busy = false;

  function setMsg(text, isError = false) {
    if (!msg) return;
    msg.textContent = text;
    msg.style.color = isError ? '#fca5a5' : 'var(--accent-1)';
  }

  function setBusy(flag) {
    busy = flag;
    [sendBtn, loginBtn, uploadBtn, downloadBtn, logoutBtn, aiBtn, applyBtn].forEach((b) => {
      if (b) b.disabled = flag;
    });
  }

  async function refreshSession() {
    if (!isCloudReady()) {
      currentSession = null;
      authView.hidden = false;
      signedView.hidden = true;
      setMsg('云服务组件未加载，请检查网络后刷新页面', true);
      return;
    }
    if (!isCloudOrigin()) {
      currentSession = null;
      authView.hidden = false;
      signedView.hidden = true;
      setMsg('本地预览环境无法使用云服务登录，请通过 HTTPS 分享链接打开本页面。', true);
      return;
    }
    try {
      currentSession = await getSession();
    } catch (error) {
      currentSession = null;
      setMsg(friendlyError(error), true);
    }
    authView.hidden = !!currentSession;
    signedView.hidden = !currentSession;
    if (currentSession) {
      const name = currentSession.user?.name;
      const phone = currentSession.user?.phone;
      userLabel.textContent = `已登录：${name || phone || '圣诞好友'} · 相册仅你可见`;
      setMsg('可直接上传当前相册，或从云端恢复到这台设备。');
    } else {
      setMsg('未登录：相册仍可在本机正常使用。');
    }
  }

  function open() {
    modal?.classList.add('open');
    refreshSession();
  }

  function close() {
    modal?.classList.remove('open');
  }

  async function onSendCode() {
    if (busy) return;
    setBusy(true);
    setMsg('正在发送验证码...');
    try {
      await sendPhoneCode(phoneInput.value.trim());
      setMsg('验证码已发送，请在 60 秒内输入');
      codeInput.focus();
    } catch (error) {
      setMsg(friendlyError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function onLogin() {
    if (busy) return;
    setBusy(true);
    setMsg('正在登录...');
    try {
      await verifyPhoneCode(codeInput.value.trim());
      codeInput.value = '';
      showToast('登录成功，相册已可云同步');
      await refreshSession();
    } catch (error) {
      setMsg(friendlyError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function onUpload() {
    if (busy || !currentSession) return;
    setBusy(true);
    const slots = galleryEditor.getSlots();
    try {
      let uploaded = 0;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        // Already uploaded photos keep their path; re-upload when the blob changed.
        if (slot.isCustomPhoto && slot.customBlob instanceof Blob && !slot.cloudUploadedBlob) {
          slot.cloudPath = await uploadGalleryPhoto(i, slot.customBlob);
          slot.cloudUploadedBlob = slot.customBlob;
          uploaded++;
        }
      }
      const saved = await saveCloudGallery(slots);
      showToast(`已同步 ${saved} 张相册条目到云端（新上传 ${uploaded} 张照片）`);
      setMsg(`云端已保存 ${saved} 张拍立得，可在本账号的其他设备恢复。`);
    } catch (error) {
      showToast('云同步失败：' + friendlyError(error), 3600);
      setMsg(friendlyError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function onDownload() {
    if (busy || !currentSession) return;
    setBusy(true);
    setMsg('正在从云端读取相册...');
    try {
      const rows = await loadCloudGallery();
      if (!rows.length) {
        setMsg('云端还没有相册，请先上传。');
        return;
      }
      const baseSlots = galleryEditor.getSlots();
      const remote = rows.map((row) => {
        const idx = Math.max(0, Math.min(baseSlots.length - 1, (row.slot_index || 1) - 1));
        const local = baseSlots[idx] || {};
        return {
          defaultIndex: typeof local.defaultIndex === 'number' ? local.defaultIndex : idx,
          caption: row.caption || local.caption || '',
          wish: row.wish || local.wish || '',
          cloudPath: row.photo_path || null,
          blob: null,
        };
      });
      const photoRows = rows.filter((r) => r.photo_path);
      for (let i = 0; i < photoRows.length; i++) {
        try {
          const blob = await downloadGalleryPhoto(photoRows[i].photo_path);
          const idx = Math.max(0, Math.min(remote.length - 1, (photoRows[i].slot_index || 1) - 1));
          remote[idx].blob = blob;
          remote[idx].cloudPath = photoRows[i].photo_path;
        } catch {
          // Keep the caption/wish even if one photo cannot be fetched.
        }
      }
      const count = galleryEditor.applyRemoteSlots(remote);
      showToast(`已从云端恢复 ${count} 张拍立得`);
      setMsg(`云端相册已恢复（${count} 张）。`);
    } catch (error) {
      showToast('恢复失败：' + friendlyError(error), 3600);
      setMsg(friendlyError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
      showToast('已退出登录');
      await refreshSession();
    } catch (error) {
      setMsg(friendlyError(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function onGenerateWish() {
    if (busy) return;
    setBusy(true);
    aiResult.textContent = 'AI 正在构思寄语...';
    generatedWish = '';
    applyBtn.hidden = true;
    try {
      generatedWish = await generateWish(topicInput.value.trim());
      aiResult.textContent = generatedWish ? `「${generatedWish}」` : '没有生成内容，请换一个主题重试';
      applyBtn.hidden = !generatedWish;
    } catch (error) {
      aiResult.textContent = friendlyError(error);
    } finally {
      setBusy(false);
    }
  }

  function onApplyWish() {
    if (!generatedWish) return;
    const slots = galleryEditor.getSlots();
    const n = slots.length;
    const idx = n ? ((Math.round(state.carouselIndex) % n) + n) % n : 0;
    if (galleryEditor.setWishForSlot(idx, generatedWish)) {
      showToast(`寄语已写入第 ${idx + 1} 张明信片背面`);
      aiResult.textContent = `已应用到第 ${idx + 1} 张；可继续生成下一条。`;
      applyBtn.hidden = true;
    }
  }

  sendBtn?.addEventListener('click', onSendCode);
  loginBtn?.addEventListener('click', onLogin);
  uploadBtn?.addEventListener('click', onUpload);
  downloadBtn?.addEventListener('click', onDownload);
  logoutBtn?.addEventListener('click', onLogout);
  aiBtn?.addEventListener('click', onGenerateWish);
  applyBtn?.addEventListener('click', onApplyWish);
  $('cloud-close')?.addEventListener('click', close);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  return { open, close, refreshSession };
}
