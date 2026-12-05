/**
 * WorkBuddy Cloud Service integration for the 3D Christmas tree.
 *
 * The values below are the app-facing publicConfig returned by the
 * workbuddy_cloud_service activation. publishableKey identifies the app and
 * carries no permissions by itself; the server enforces an exact Origin match.
 */

const PUBLIC_CONFIG = Object.freeze({
  endpoint: 'https://xmas-tree-3d-66866.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_MCSfm6FjgBrre0rvMRPIgo_DphdlrPF4QIAB5i991R8BGo39P6S5bPc',
});

const TABLE = 'xmas_gallery';

let client = null;
let pendingOtp = null;

/** Initialize the single shared cloud client (Auth / Database / Storage / LLM). */
export function getCloud() {
  if (client) return client;
  const SDK = window.WorkBuddyCloud;
  if (!SDK || typeof SDK.createWorkBuddyCloud !== 'function') {
    throw new Error('云服务组件未加载，请刷新页面重试');
  }
  client = SDK.createWorkBuddyCloud({
    endpoint: PUBLIC_CONFIG.endpoint,
    oauthRelayBaseUrl: PUBLIC_CONFIG.oauthRelayBaseUrl,
    publishableKey: PUBLIC_CONFIG.publishableKey,
  });
  return client;
}

export function isCloudReady() {
  return !!(window.WorkBuddyCloud && typeof window.WorkBuddyCloud.createWorkBuddyCloud === 'function');
}

/** Cloud auth/login only works from the app's registered HTTPS origin. */
export function isCloudOrigin() {
  return window.location.origin === PUBLIC_CONFIG.endpoint;
}

/** Current signed-in session, or null. Never fabricate a fallback identity. */
export async function getSession() {
  const { data, error } = await getCloud().auth.getSession();
  if (error) throw error;
  return data || null;
}

export function requireSession(session) {
  if (!session) throw new Error('请先登录后再同步相册');
  return session;
}

/** Phone (SMS) OTP — step 1: send a code. Mainland numbers only. */
export async function sendPhoneCode(phone) {
  if (!/^1\d{10}$/.test(phone)) throw new Error('请输入正确的 11 位手机号');
  const sent = await getCloud().auth.sendOtp({ phone });
  if (sent.error) throw sent.error;
  pendingOtp = { phone, ...sent.data };
  return pendingOtp;
}

/** Phone (SMS) OTP — step 2: verify the saved challenge. No new code is sent. */
export async function verifyPhoneCode(token) {
  if (!pendingOtp) throw new Error('请先获取验证码');
  const done = await getCloud().auth.verifyOtp({
    phone: pendingOtp.phone,
    verificationId: pendingOtp.verificationId,
    isExistingUser: pendingOtp.isExistingUser,
    token,
  });
  if (done.error) throw done.error;
  pendingOtp = null;
  return done.data;
}

export async function signOut() {
  const { error } = await getCloud().auth.signOut();
  pendingOtp = null;
  if (error) throw error;
}

/** Load this user's gallery rows. RLS guarantees per-user isolation. */
export async function loadCloudGallery() {
  const session = requireSession(await getSession());
  const { data, error } = await getCloud()
    .database.from(TABLE)
    .select('slot_index, caption, wish, photo_path')
    .order('slot_index', { ascending: true });
  if (error) throw error;
  return data || [];
}

/**
 * Upsert gallery rows. owner_id is deliberately omitted — the table's
 * DEFAULT auth.uid() and RLS WITH CHECK own it.
 */
export async function saveCloudGallery(slots) {
  requireSession(await getSession());
  const rows = slots.map((slot, i) => ({
    slot_index: i,
    caption: (slot.caption || '').slice(0, 24),
    wish: (slot.wish || '').slice(0, 44),
    photo_path: slot.cloudPath || null,
  }));
  const { data, error } = await getCloud()
    .database.from(TABLE)
    .upsert(rows, { onConflict: 'owner_id,slot_index' })
    .select('slot_index');
  if (error) throw error;
  if (!Array.isArray(data) || data.length !== rows.length) {
    throw new Error('云端未确认全部照片已保存，请重试');
  }
  return data.length;
}

/** Upload a compressed photo into the signed-in user's private storage path. */
export async function uploadGalleryPhoto(slotIndex, blob) {
  const session = requireSession(await getSession());
  const ext = blob.type === 'image/png' ? 'png' : 'jpg';
  const path = getCloud().storage.userPath(
    session.user.id,
    `polaroids/${Date.now()}-${slotIndex}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  );
  const result = await getCloud().storage.upload(path, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '3600',
    upsert: false,
  });
  if (result.error) throw result.error;
  return path;
}

/** Download a private photo back as a Blob (avoids expiring signed URLs). */
export async function downloadGalleryPhoto(path) {
  requireSession(await getSession());
  const result = await getCloud().storage.download(path);
  if (result.error) throw result.error;
  return result.data;
}

/** List available models, then generate a short Christmas wish via streaming. */
export async function generateWish(topic, signal) {
  const models = await getCloud().llm.models.list();
  if (!Array.isArray(models) || models.length === 0) {
    throw new Error('当前没有可用的 AI 模型');
  }
  const model = models.find((m) => m.disabled !== true);
  if (!model) throw new Error('当前没有可用的 AI 模型');

  let text = '';
  for await (const chunk of getCloud().llm.chat.completions.create({
    model: model.id,
    messages: [
      {
        role: 'system',
        content:
          '你是圣诞明信片寄语撰写助手。请写一条温暖、简短的中文节日祝福，不超过 30 个字。只输出祝福语本身，不要解释、不要引号、不要列表。',
      },
      { role: 'user', content: `照片主题：${String(topic || '冬日圣诞').slice(0, 40)}` },
    ],
    stream: true,
    signal,
  })) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) text += delta;
  }
  return text.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim().slice(0, 44);
}
