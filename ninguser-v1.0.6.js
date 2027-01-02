// ==UserScript==
// @name         宁宁自设管家 (ninguser)
// @version      1.0.6
// @description  纯手机端轻量 SillyTavern 自设管理插件：不切人设编辑、批量绑角色、绑世界书、AI定制魔改与Diff对比、0-Key安全导出
// @author       ningning
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.0.6';
  const PLUGIN_ID = 'nnus';
  const STORE_KEY = 'nnus_manager_store_v1';
  const SHARED_API_KEY = 'ning_shared_apis_v1';
  const SHARED_SNIPPETS_KEY = 'ning_shared_snippets_v1';
  const SHARED_FAB_SLOTS_KEY = 'ning_shared_fab_slots_v1';
  const SHARED_FONTS_DB = 'ning_shared_fonts_db';

  const CHANGELOG = [
    {
      version: '1.0.6',
      date: '2027-01-02',
      items: [
        '修复自绘下拉选择器挂载层级：将 openCustomSelectSheet() 末尾的 (DOC.body || DOC.documentElement).appendChild(backdrop) 改为 getMountRoot().appendChild(backdrop)，与主面板/子弹窗同层挂载在最顶层，杜绝被遮挡'
      ]
    },
    {
      version: '1.0.5',
      date: '2027-01-02',
      items: [
        '重写 getCurrentPersonaKey()：彻底抛弃过期的 WIN.user_avatar / pu.persona_selected，改为以酒馆原生 DOM 选中态（#user_avatar_block .avatar-container.selected）为第一真理，精准识别同名多自设',
        '重写 switchCurrentPersona()：通过精确匹配头像文件 ID 点击酒馆原生头像项真实触发切换（辅以原生 API 与唯一名 /persona 斜杠兜底），严禁伪造假状态',
        '监听酒馆 CHAT_CHANGED 与 SETTINGS_UPDATED 事件（重载自动解绑），切聊天或原生切人设时主面板实时同步刷新'
      ]
    },
    {
      version: '1.0.4',
      date: '2027-01-02',
      items: [
        '全插件通用原生 <select> 自动接管：彻底消灭剩余 4 个原生下拉框（编辑页世界书/注入位置/消息角色 + 魔改基底），统一替换为顶层毛玻璃自绘选择器（z-index: 2147483600），多选项自动带中文 IME 保护搜索框，手机端丝滑点选'
      ]
    },
    {
      version: '1.0.3',
      date: '2027-01-02',
      items: [
        '新增全局入口 WIN.__NNUS_OPEN__（供新版外星飞船 6 格快开或外部一键唤起），卸载清理时自动 delete，继续保持完全独立不读写 ning_shared_ufo_v1',
        '优化「🧬 克隆变体」：自动抓取并复制原自设头像图片，抓取失败时平滑回退到默认字母渐变图，建同名变体无需重复上传头像'
      ]
    },
    {
      version: '1.0.2',
      date: '2027-01-01',
      items: [
        '👻 幽灵自设升级：放宽幽灵判定，主界面筛选栏新增「👻 幽灵 (N)」视图、单卡直出删除键与「🧹 一键清理全部幽灵」（自动保护当前/本聊锁定/默认自设）',
        '🔌 修复副 API 选不了/卡首项：全面兼容共享 API 字段并优先跟随 activeCustomApiId；设置页与 AI 魔改弹窗改用一键点选卡片/胶囊，同时加固全局下拉框暗亮主题配色',
        '🔤 修复共享字体点不动与生效范围：对齐 ning_shared_fonts_db (fonts)，改用点选胶囊列表 + 本地字体导入 + 正文字号缩放(12~18px)，通过 ObjectURL 与专属 @font-face 同步作用于主面板/弹窗/全屏层',
        '🫧 毛玻璃通透度升级：不透明度滑块放宽至 0.15~0.92，默认调轻为夜间 0.48 / 日间 0.56，移除遮罩多余模糊与二级弹窗变黑增量，补全 saturate(160%) 与清透高光边框'
      ]
    },
    {
      version: '1.0.1',
      date: '2027-01-01',
      items: [
        '修复「⛶ 全屏精修」主题变量缺失导致的背景透明与配色异常，补全字体与文字色，并在脚本重载时自动清理全屏层',
        '修复编辑已有自设「🖼️ 换头像」时未传 overwrite_name 及浏览器缓存问题，换完头像立即刷新显示新图'
      ]
    },
    {
      version: '1.0.0',
      date: '2027-01-01',
      items: [
        '首发上线：独立悬浮球「🪪」与扩展菜单入口，完全不干扰外星飞船与其他插件',
        '核心铁律落地：点编辑、绑世界书、批量绑角色、AI 魔改全程 100% 不切换当前自设',
        '极简双毛玻璃主题：夜间毛玻璃 / 日间毛玻璃一键切换，支持自定义不透明度与模糊度',
        '独立自设编辑器：支持换头像、字数/Token 估算、全屏精修、共享常用语($|光标)、<> 快捷符、修改前快照撤回',
        '批量绑定角色：多选一键绑定到自设 connections，保留群聊连接，冲突温和提示',
        'AI 定制魔改：复用共享副 API 池，自动参考当前 {{char}}，流式生成、红绿 Diff 对比、追改、覆盖或存为新变体',
        '本地回收站（最多 15 条，不存图片）与 0-Key 安全配置导入导出'
      ]
    }
  ];

  // =========================================================================
  // 1. 底层环境穿透与重入清理
  // =========================================================================
  const SELF_WIN = window;
  const WIN = (() => {
    try {
      return SELF_WIN.parent && SELF_WIN.parent.document ? SELF_WIN.parent : SELF_WIN;
    } catch {
      return SELF_WIN;
    }
  })();
  const DOC = WIN.document;
  const HOST_FETCH = (WIN.fetch || SELF_WIN.fetch).bind(WIN);
  const HOST_BLOB = WIN.Blob || SELF_WIN.Blob;
  const HOST_URL = WIN.URL || SELF_WIN.URL;

  if (typeof WIN.__NNUS_CLEANUP__ === 'function') {
    try { WIN.__NNUS_CLEANUP__(); } catch (e) { console.warn('[nnus] cleanup prev error:', e); }
  }

  const cleanupCallbacks = [];
  function onCleanup(fn) {
    cleanupCallbacks.push(fn);
  }
  function addSafeListener(target, type, handler, options) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, handler, options);
    onCleanup(() => {
      try { target.removeEventListener(type, handler, options); } catch {}
    });
  }

  // =========================================================================
  // 2. 基础工具函数（安全转义、Token 估算、防抖、Toast）
  // =========================================================================
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function estimateTokens(text) {
    const s = String(text || '');
    if (!s.trim()) return 0;
    const cjk = (s.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
    const other = s.length - cjk;
    return Math.ceil(cjk * 1.15 + other * 0.35);
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function getMountRoot() {
    return DOC.documentElement || DOC.body;
  }

  let toastTimer = null;
  function showToast(msg, type = 'info', duration = 2600) {
    const root = getMountRoot();
    let el = DOC.getElementById('nnus-toast');
    if (!el) {
      el = DOC.createElement('div');
      el.id = 'nnus-toast';
      root.appendChild(el);
    }
    el.className = `nnus-toast nnus-toast-${type} nnus-show`;
    el.textContent = String(msg || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (el) el.classList.remove('nnus-show');
    }, duration);
  }

  // =========================================================================
  // 3. 本地存储与共享协议（nnus_manager_store_v1 / 共享 API / 常用语 / 槽位 / 字体）
  // =========================================================================
  const DEFAULT_TAGS = ['现代', '古风', '西幻', '日常', '专属定制'];

  function getDefaultStore() {
    return {
      theme: 'glass-dark',
      glassOpacityDark: 0.48,
      glassOpacityLight: 0.56,
      glassBlur: 18,
      fontSize: 14,
      hideFab: false,
      showGhost: false,
      fabPos: null, // { side: 'right', topRatio: 0.56 }
      tags: [...DEFAULT_TAGS],
      personaTags: {}, // { [key]: ['现代', ...] }
      pinned: [], // [key, ...]
      snapshots: {}, // { [key]: { description, title, name, savedAt } }
      trash: [], // max 15 items, NO base64 images
      selectedApiId: '',
      fontName: ''
    };
  }

  function getActiveGlassOpacity() {
    const isLight = store.theme === 'glass-light';
    const raw = isLight ? store.glassOpacityLight : store.glassOpacityDark;
    const defVal = isLight ? 0.56 : 0.48;
    const num = Number(raw);
    return Number.isFinite(num) ? Math.max(0.15, Math.min(0.92, num)) : defVal;
  }

  function setActiveGlassOpacity(val) {
    const clamped = Math.max(0.15, Math.min(0.92, Number(val) || 0.48));
    if (store.theme === 'glass-light') store.glassOpacityLight = clamped;
    else store.glassOpacityDark = clamped;
  }

  function loadStore() {
    try {
      const raw = WIN.localStorage.getItem(STORE_KEY);
      if (!raw) return getDefaultStore();
      const parsed = JSON.parse(raw);
      const def = getDefaultStore();
      // 平滑兼容旧版本单一 glassOpacity 字段（旧默认 0.78 自动升级为更清透的 0.48/0.56）
      const legacyOp = typeof parsed.glassOpacity === 'number' && Math.abs(parsed.glassOpacity - 0.78) > 0.001
        ? Math.max(0.15, Math.min(0.92, parsed.glassOpacity))
        : null;
      return {
        ...def,
        ...parsed,
        glassOpacityDark: typeof parsed.glassOpacityDark === 'number' ? parsed.glassOpacityDark : (legacyOp ?? def.glassOpacityDark),
        glassOpacityLight: typeof parsed.glassOpacityLight === 'number' ? parsed.glassOpacityLight : (legacyOp ?? def.glassOpacityLight),
        fontSize: typeof parsed.fontSize === 'number' ? Math.max(12, Math.min(18, parsed.fontSize)) : def.fontSize,
        tags: Array.isArray(parsed.tags) && parsed.tags.length ? parsed.tags : def.tags,
        personaTags: parsed.personaTags && typeof parsed.personaTags === 'object' ? parsed.personaTags : {},
        pinned: Array.isArray(parsed.pinned) ? parsed.pinned : [],
        snapshots: parsed.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : {},
        trash: Array.isArray(parsed.trash) ? parsed.trash.slice(0, 15) : []
      };
    } catch {
      return getDefaultStore();
    }
  }

  let store = loadStore();

  function saveStore() {
    try {
      // 防膨胀：回收站最多 15 条，快照最多保留 30 条
      if (store.trash.length > 15) store.trash = store.trash.slice(0, 15);
      const snapKeys = Object.keys(store.snapshots || {});
      if (snapKeys.length > 30) {
        snapKeys
          .sort((a, b) => (store.snapshots[b]?.savedAt || 0) - (store.snapshots[a]?.savedAt || 0))
          .slice(30)
          .forEach(k => delete store.snapshots[k]);
      }
      WIN.localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {
      console.warn('[nnus] saveStore failed:', e);
    }
  }

  // 深度剥离敏感 Key（用于 0-Key 安全导出）
  function stripSensitiveKeys(obj) {
    if (Array.isArray(obj)) return obj.map(stripSensitiveKeys);
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        if (/api[_-]?key|token|secret|password|auth/i.test(k)) continue;
        out[k] = stripSensitiveKeys(v);
      }
      return out;
    }
    return obj;
  }

  // 读取共享副 API 池（只读复用，绝不写入自有 store）
  function getSharedApiBundle() {
    try {
      const raw = WIN.localStorage.getItem(SHARED_API_KEY);
      if (!raw) return { apis: [], activeCustomApiId: '' };
      const data = JSON.parse(raw);
      const activeCustomApiId = data && typeof data === 'object'
        ? String(data.activeCustomApiId || data.activeApiId || data.activeId || '')
        : '';
      let list = [];
      if (Array.isArray(data)) list = data;
      else if (Array.isArray(data.customApis)) list = data.customApis;
      else if (Array.isArray(data.apis)) list = data.apis;
      else if (Array.isArray(data.channels)) list = data.channels;
      else if (Array.isArray(data.list)) list = data.list;
      else if (data && typeof data === 'object') {
        list = Object.values(data).filter(x => x && typeof x === 'object' && (x.url || x.baseUrl || x.apiUrl || x.endpoint));
      }
      const usedIds = new Set();
      const apis = list.map((item, idx) => {
        const url = String(item.url || item.baseUrl || item.apiUrl || item.endpoint || '').trim();
        const model = String(item.model || item.modelName || '').trim();
        const name = String(item.name || item.label || model || `通道 ${idx + 1}`).trim();
        let id = String(item.id || item.name || item.label || model || `api_${idx}`).trim();
        if (usedIds.has(id)) id = `${id}_${idx}`;
        usedIds.add(id);
        return {
          id,
          name,
          url,
          apiKey: String(item.apiKey || item.key || item.token || '').trim(),
          model,
          temperature: typeof item.temperature === 'number' ? item.temperature : 0.75
        };
      }).filter(a => a.url);
      return { apis, activeCustomApiId };
    } catch {
      return { apis: [], activeCustomApiId: '' };
    }
  }

  function getSharedApis() {
    return getSharedApiBundle().apis;
  }

  function getEffectiveApi() {
    const { apis, activeCustomApiId } = getSharedApiBundle();
    if (!apis.length) return null;
    if (store.selectedApiId) {
      const hit = apis.find(a => a.id === store.selectedApiId);
      if (hit) return hit;
    }
    if (activeCustomApiId) {
      const hitShared = apis.find(a => a.id === activeCustomApiId);
      if (hitShared) return hitShared;
    }
    return apis[0];
  }

  // 读取共享常用语
  function getSharedSnippets() {
    try {
      const raw = WIN.localStorage.getItem(SHARED_SNIPPETS_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      const arr = Array.isArray(data) ? data : (Array.isArray(data.snippets) ? data.snippets : (Array.isArray(data.list) ? data.list : []));
      return arr.map((item, i) => {
        if (typeof item === 'string') return { name: `常用语 ${i + 1}`, content: item };
        return {
          name: String(item.name || item.title || item.label || `常用语 ${i + 1}`),
          content: String(item.content || item.text || item.value || '')
        };
      }).filter(s => s.content);
    } catch {
      return [];
    }
  }

  // 共享悬浮球防重叠槽位协议（与其他宁宁插件自动错开 ≥56px）
  function claimFabSlot(preferredTopRatio) {
    const vh = Math.max(WIN.innerHeight || 667, 400);
    const minGap = 60;
    let slots = {};
    try {
      slots = JSON.parse(WIN.localStorage.getItem(SHARED_FAB_SLOTS_KEY) || '{}') || {};
    } catch { slots = {}; }

    const now = Date.now();
    // 清理超 24 小时僵尸槽位
    for (const k of Object.keys(slots)) {
      if (k !== PLUGIN_ID && slots[k] && slots[k].ts && now - slots[k].ts > 86400000) {
        delete slots[k];
      }
    }

    let y = Math.round(vh * (typeof preferredTopRatio === 'number' ? preferredTopRatio : 0.56));
    y = Math.max(72, Math.min(vh - 90, y));

    const others = Object.entries(slots)
      .filter(([k, v]) => k !== PLUGIN_ID && v && typeof v.y === 'number')
      .map(([, v]) => v.y);

    let guard = 0;
    while (others.some(oy => Math.abs(oy - y) < minGap) && guard < 12) {
      y += minGap;
      if (y > vh - 90) y = 76 + (guard * 14);
      guard++;
    }

    slots[PLUGIN_ID] = { y, ts: now };
    try { WIN.localStorage.setItem(SHARED_FAB_SLOTS_KEY, JSON.stringify(slots)); } catch {}
    return y;
  }

  function releaseFabSlot() {
    try {
      const slots = JSON.parse(WIN.localStorage.getItem(SHARED_FAB_SLOTS_KEY) || '{}') || {};
      if (slots[PLUGIN_ID]) {
        delete slots[PLUGIN_ID];
        WIN.localStorage.setItem(SHARED_FAB_SLOTS_KEY, JSON.stringify(slots));
      }
    } catch {}
  }
  onCleanup(releaseFabSlot);

  // 共享字体库对齐（ning_shared_fonts_db -> objectStore 'fonts'，字段 id/name/displayName/buffer/mime）
  let activeFontObjectUrl = '';
  let activeFontFamilyCss = '';

  function cleanupFontResources() {
    if (activeFontObjectUrl) {
      try { HOST_URL.revokeObjectURL(activeFontObjectUrl); } catch {}
      activeFontObjectUrl = '';
    }
    try { DOC.getElementById('nnus-font-style')?.remove(); } catch {}
  }
  onCleanup(cleanupFontResources);

  function openFontsDB(allowCreate = false) {
    return new Promise((resolve) => {
      try {
        const idb = WIN.indexedDB || SELF_WIN.indexedDB;
        if (!idb) return resolve(null);
        const req = idb.open(SHARED_FONTS_DB);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('fonts')) {
            db.createObjectStore('fonts', { keyPath: 'id' });
          }
        };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('fonts') && allowCreate) {
            const nextVer = (db.version || 1) + 1;
            db.close();
            const upReq = idb.open(SHARED_FONTS_DB, nextVer);
            upReq.onupgradeneeded = () => {
              const udb = upReq.result;
              if (!udb.objectStoreNames.contains('fonts')) {
                udb.createObjectStore('fonts', { keyPath: 'id' });
              }
            };
            upReq.onerror = () => resolve(null);
            upReq.onsuccess = () => resolve(upReq.result);
            return;
          }
          resolve(db);
        };
      } catch {
        resolve(null);
      }
    });
  }

  function getFontsStoreName(db) {
    const names = Array.from(db.objectStoreNames || []);
    if (!names.length) return '';
    return names.includes('fonts') ? 'fonts' : names[0];
  }

  // 严格使用 openCursor() 列出共享字体元信息（不把大 buffer 全量留在列表里）
  async function listSharedFonts() {
    const db = await openFontsDB(false);
    if (!db) return [];
    const storeName = getFontsStoreName(db);
    if (!storeName) { db.close(); return []; }
    return new Promise((resolve) => {
      const fonts = [];
      try {
        const tx = db.transaction(storeName, 'readonly');
        const os = tx.objectStore(storeName);
        const cReq = os.openCursor();
        cReq.onerror = () => { db.close(); resolve(fonts); };
        cReq.onsuccess = (ev) => {
          const cursor = ev.target.result;
          if (cursor) {
            const val = cursor.value || {};
            const id = String(val.id || cursor.key || val.name || '');
            const name = String(val.name || val.fontName || id);
            const displayName = String(val.displayName || val.name || val.fontName || id);
            if (id) fonts.push({ id, name, displayName });
            cursor.continue();
          } else {
            db.close();
            resolve(fonts);
          }
        };
      } catch {
        db.close();
        resolve(fonts);
      }
    });
  }

  // 导入本地字体写入 ning_shared_fonts_db（fonts store）
  async function importLocalFontFile(file) {
    const buffer = await file.arrayBuffer();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mimeMap = {
      ttf: 'font/ttf',
      otf: 'font/otf',
      woff2: 'font/woff2',
      woff: 'font/woff',
      ttc: 'font/collection'
    };
    const baseName = file.name.replace(/\.[^.]+$/, '').trim() || `自定义字体_${Date.now()}`;
    const record = {
      id: `nnus_font_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: baseName,
      displayName: baseName,
      buffer,
      mime: file.type || mimeMap[ext] || 'font/ttf'
    };
    const db = await openFontsDB(true);
    if (!db) throw new Error('无法打开共享字体数据库');
    const storeName = getFontsStoreName(db);
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const os = tx.objectStore(storeName);
      const putReq = os.put(record);
      putReq.onerror = () => reject(putReq.error || new Error('写入字体失败'));
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('写入字体事务失败')); };
    });
    return record;
  }

  // 通过 ObjectURL + 专属 <style id="nnus-font-style"> 注入 @font-face，同步作用于主面板/弹窗/全屏层
  async function applySharedFont(fontKey) {
    cleanupFontResources();
    if (!fontKey) {
      activeFontFamilyCss = '';
      applyThemeVars();
      return;
    }
    try {
      const db = await openFontsDB(false);
      if (!db) return;
      const storeName = getFontsStoreName(db);
      if (!storeName) { db.close(); return; }
      const matched = await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readonly');
        const os = tx.objectStore(storeName);
        const cReq = os.openCursor();
        cReq.onerror = () => { db.close(); resolve(null); };
        cReq.onsuccess = (ev) => {
          const cursor = ev.target.result;
          if (!cursor) { db.close(); return resolve(null); }
          const val = cursor.value || {};
          const candidates = [val.id, val.name, val.displayName, val.fontName, cursor.key].map(x => String(x || ''));
          if (candidates.includes(String(fontKey))) {
            db.close();
            return resolve(val);
          }
          cursor.continue();
        };
      });
      if (!matched || !matched.buffer) return;
      const blob = new HOST_BLOB([matched.buffer], { type: matched.mime || 'font/ttf' });
      activeFontObjectUrl = HOST_URL.createObjectURL(blob);
      const familyName = `nnus_custom_font_${Date.now()}`;
      const fontStyle = DOC.createElement('style');
      fontStyle.id = 'nnus-font-style';
      fontStyle.textContent = `@font-face { font-family: "${familyName}"; src: url("${activeFontObjectUrl}"); font-display: swap; }`;
      (DOC.head || getMountRoot()).appendChild(fontStyle);
      activeFontFamilyCss = `"${familyName}", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif`;
      applyThemeVars();
    } catch (e) {
      console.warn('[nnus] load shared font error:', e);
    }
  }

  // =========================================================================
  // 4. SillyTavern 上下文与自设兼容层（核心铁律：编辑绝不切换当前自设！）
  // =========================================================================
  function getSTContext() {
    try {
      if (WIN.SillyTavern && typeof WIN.SillyTavern.getContext === 'function') {
        return WIN.SillyTavern.getContext();
      }
    } catch {}
    return {};
  }

  function getPowerUser() {
    const ctx = getSTContext();
    return ctx.powerUserSettings || WIN.power_user || null;
  }

  function getRequestHeaders(isFormData = false) {
    const ctx = getSTContext();
    let headers = {};
    try {
      if (typeof ctx.getRequestHeaders === 'function') {
        headers = { ...ctx.getRequestHeaders() };
      } else if (typeof WIN.getRequestHeaders === 'function') {
        headers = { ...WIN.getRequestHeaders() };
      }
    } catch {}
    if (isFormData) {
      // 上传 FormData 时必须移除 Content-Type，让浏览器自动带 boundary
      for (const k of Object.keys(headers)) {
        if (k.toLowerCase() === 'content-type') delete headers[k];
      }
    }
    return headers;
  }

  function sleepMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function extractAvatarIdFromEl(el) {
    if (!el) return '';
    const attrId = (el.getAttribute('data-avatar-id') || (el.dataset && el.dataset.avatarId) || '').trim();
    if (attrId) return attrId;
    try {
      const imgSrc = el.querySelector('img')?.getAttribute('src') || '';
      if (!imgSrc) return '';
      const cleanPath = imgSrc.split('?')[0].split('#')[0];
      const seg = cleanPath.split('/').pop() || '';
      return seg ? decodeURIComponent(seg) : '';
    } catch {
      return '';
    }
  }

  function findNativeAvatarEl(key) {
    if (!key) return null;
    try {
      const list = DOC.querySelectorAll('#user_avatar_block .avatar-container');
      for (const el of list) {
        if (extractAvatarIdFromEl(el) === key) return el;
      }
    } catch {}
    return null;
  }

  function getCurrentPersonaKey() {
    const ctx = getSTContext();
    const pu = getPowerUser();
    const personasMap = (pu && pu.personas) || {};
    const descMap = (pu && pu.persona_descriptions) || {};
    const hasKey = (k) => Boolean(k && (Object.prototype.hasOwnProperty.call(personasMap, k) || Object.prototype.hasOwnProperty.call(descMap, k)));

    // 优先级 1：酒馆原生实时 DOM 选中态（唯一真理）
    try {
      const selEl = DOC.querySelector('#user_avatar_block .avatar-container.selected');
      const domKey = extractAvatarIdFromEl(selEl);
      if (domKey) return domKey;
    } catch {}

    // 优先级 2：SillyTavern.getContext().userAvatar（仅当存在有效自设记录时）
    if (typeof ctx.userAvatar === 'string' && hasKey(ctx.userAvatar)) {
      return ctx.userAvatar;
    }

    // 优先级 3：本聊锁定自设
    const lockedKey = (ctx.chatMetadata && typeof ctx.chatMetadata.persona === 'string') ? ctx.chatMetadata.persona : '';
    if (lockedKey) return lockedKey;

    // 优先级 4：ctx.name1 在 pu.personas 中反查（多同名按 锁定 -> 默认 -> 有世界书 -> 首个）
    const curName = typeof ctx.name1 === 'string' ? ctx.name1.trim() : '';
    if (curName) {
      const matches = Object.keys(personasMap).filter(k => String(personasMap[k] || '').trim() === curName);
      if (matches.length === 1) return matches[0];
      if (matches.length > 1) {
        if (lockedKey && matches.includes(lockedKey)) return lockedKey;
        const defKey = (pu && typeof pu.default_persona === 'string') ? pu.default_persona : '';
        if (defKey && matches.includes(defKey)) return defKey;
        const withLb = matches.find(k => descMap[k] && String(descMap[k].lorebook || '').trim());
        if (withLb) return withLb;
        return matches[0];
      }
    }

    // 优先级 5：默认自设
    if (pu && typeof pu.default_persona === 'string' && pu.default_persona) {
      return pu.default_persona;
    }

    return '';
  }

  function getChatLockedPersonaKey() {
    const ctx = getSTContext();
    return (ctx.chatMetadata && typeof ctx.chatMetadata.persona === 'string') ? ctx.chatMetadata.persona : '';
  }

  function getDefaultPersonaKey() {
    const pu = getPowerUser();
    return (pu && typeof pu.default_persona === 'string') ? pu.default_persona : '';
  }

  function getAllCharacters() {
    const ctx = getSTContext();
    const arr = Array.isArray(ctx.characters) ? ctx.characters : (Array.isArray(WIN.characters) ? WIN.characters : []);
    return arr.filter(c => c && c.avatar);
  }

  function getCurrentCharacter() {
    const ctx = getSTContext();
    const chars = getAllCharacters();
    const idx = ctx.characterId !== undefined ? ctx.characterId : WIN.this_chid;
    if (idx !== undefined && idx !== null && chars[idx]) return chars[idx];
    return null;
  }

  function getAllLorebooks() {
    const ctx = getSTContext();
    const set = new Set();
    const addArr = (arr) => {
      if (Array.isArray(arr)) arr.forEach(n => { if (n && typeof n === 'string') set.add(n); });
    };
    addArr(WIN.world_names);
    addArr(ctx.world_names);
    try {
      const sel = DOC.querySelector('#world_editor_select');
      if (sel) {
        Array.from(sel.options).forEach(opt => {
          const txt = (opt.textContent || '').trim();
          if (txt && opt.value !== '' && !/^—|^--|^none$|^无$/i.test(txt)) set.add(txt);
        });
      }
    } catch {}
    // 也把已有自设绑定过的世界书纳入，避免列表漏掉
    const pu = getPowerUser();
    if (pu && pu.persona_descriptions) {
      Object.values(pu.persona_descriptions).forEach(d => {
        if (d && d.lorebook) set.add(String(d.lorebook));
      });
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }

  function getPersonasList() {
    const pu = getPowerUser();
    if (!pu) return [];
    const personasMap = pu.personas || {};
    const descMap = pu.persona_descriptions || {};
    const keys = new Set([...Object.keys(personasMap), ...Object.keys(descMap)]);
    const currentKey = getCurrentPersonaKey();
    const lockedKey = getChatLockedPersonaKey();
    const defaultKey = getDefaultPersonaKey();

    const list = [];
    for (const key of keys) {
      if (!key) continue;
      const name = String(personasMap[key] || '').trim();
      const descObj = descMap[key] || {};
      const description = String(descObj.description || '');
      const title = String(descObj.title || '');
      const lorebook = String(descObj.lorebook || '');
      const connections = Array.isArray(descObj.connections) ? descObj.connections : [];
      const charConnections = connections.filter(c => c && c.type === 'character' && c.id);
      const tokens = estimateTokens(description);
      const isCurrent = key === currentKey;
      const isLocked = key === lockedKey;
      const isDefault = key === defaultKey;
      // 放宽幽灵判定：正文、备注、世界书、角色绑定全为空即为幽灵残影
      const isGhost = !description.trim() && !title.trim() && !lorebook && charConnections.length === 0;
      const isProtected = isCurrent || isLocked || isDefault;

      list.push({
        key,
        name: name || key.replace(/\.[^.]+$/, ''),
        rawName: name,
        title,
        description,
        lorebook,
        connections,
        charConnections,
        position: typeof descObj.position === 'number' ? descObj.position : 0,
        depth: typeof descObj.depth === 'number' ? descObj.depth : 2,
        role: typeof descObj.role === 'number' ? descObj.role : 0,
        tokens,
        isGhost,
        isProtected,
        isCurrent,
        isLocked,
        isDefault,
        isPinned: store.pinned.includes(key),
        tags: Array.isArray(store.personaTags[key]) ? store.personaTags[key] : []
      });
    }

    // 排序：当前/置顶优先，其次按名称
    list.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    return list;
  }

  function triggerSTSaveAndRefresh(refreshAvatars = false) {
    const ctx = getSTContext();
    try {
      if (typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
      else if (typeof WIN.saveSettingsDebounced === 'function') WIN.saveSettingsDebounced();
    } catch (e) { console.warn('[nnus] saveSettingsDebounced err:', e); }

    if (refreshAvatars) {
      try {
        if (typeof ctx.getUserAvatars === 'function') ctx.getUserAvatars(true);
        else if (typeof WIN.getUserAvatars === 'function') WIN.getUserAvatars(true);
      } catch (e) { console.warn('[nnus] getUserAvatars err:', e); }
    }

    try {
      const es = ctx.eventSource || WIN.eventSource;
      const et = ctx.eventTypes || WIN.event_types || {};
      if (es && typeof es.emit === 'function') {
        es.emit(et.SETTINGS_UPDATED || 'settings_updated');
      }
    } catch {}
  }

  // 安全更新自设字段（绝不切换当前自设！）
  function updatePersonaSilently(key, patch, saveSnapshot = true) {
    const pu = getPowerUser();
    if (!pu) throw new Error('未检测到 SillyTavern power_user 环境');
    if (!pu.personas) pu.personas = {};
    if (!pu.persona_descriptions) pu.persona_descriptions = {};

    const prevDesc = pu.persona_descriptions[key] || {};
    const prevName = pu.personas[key] || '';

    if (saveSnapshot && (patch.description !== undefined || patch.title !== undefined || patch.name !== undefined)) {
      store.snapshots[key] = {
        name: prevName,
        title: String(prevDesc.title || ''),
        description: String(prevDesc.description || ''),
        savedAt: Date.now()
      };
      saveStore();
    }

    if (patch.name !== undefined) {
      pu.personas[key] = String(patch.name).trim() || prevName || '未命名自设';
    }
    const nextDesc = {
      description: prevDesc.description || '',
      position: typeof prevDesc.position === 'number' ? prevDesc.position : 0,
      depth: typeof prevDesc.depth === 'number' ? prevDesc.depth : 2,
      role: typeof prevDesc.role === 'number' ? prevDesc.role : 0,
      title: prevDesc.title || '',
      lorebook: prevDesc.lorebook || '',
      connections: Array.isArray(prevDesc.connections) ? prevDesc.connections : []
    };

    if (patch.description !== undefined) nextDesc.description = String(patch.description);
    if (patch.title !== undefined) nextDesc.title = String(patch.title);
    if (patch.lorebook !== undefined) nextDesc.lorebook = String(patch.lorebook);
    if (patch.position !== undefined) nextDesc.position = Number(patch.position);
    if (patch.depth !== undefined) nextDesc.depth = Number(patch.depth);
    if (patch.role !== undefined) nextDesc.role = Number(patch.role);
    if (patch.connections !== undefined) nextDesc.connections = patch.connections;

    pu.persona_descriptions[key] = nextDesc;
    triggerSTSaveAndRefresh(false);
  }

  // 生成极简占位 PNG 头像 Blob（用于无自定义头像的新建兜底）
  function generateDefaultAvatarBlob(name) {
    return new Promise((resolve) => {
      try {
        const canvas = DOC.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const c = canvas.getContext('2d');
        const grad = c.createLinearGradient(0, 0, 256, 256);
        grad.addColorStop(0, '#9db4e8');
        grad.addColorStop(1, '#c5a3e0');
        c.fillStyle = grad;
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = 'rgba(255,255,255,0.92)';
        c.font = 'bold 104px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const ch = (String(name || '宁').trim()[0] || '宁').toUpperCase();
        c.fillText(ch, 128, 134);
        canvas.toBlob((blob) => {
          resolve(blob || new HOST_BLOB([], { type: 'image/png' }));
        }, 'image/png');
      } catch {
        resolve(new HOST_BLOB([], { type: 'image/png' }));
      }
    });
  }

  // 内存级头像缓存破坏时间戳映射（换头像后立刻刷新显示）
  const avatarCacheBust = Object.create(null);

  function getAvatarUrl(key) {
    const base = `/User Avatars/${encodeURIComponent(key)}`;
    const ts = avatarCacheBust[key];
    return ts ? `${base}?v=${ts}` : base;
  }

  // 上传头像到酒馆 /api/avatars/upload
  async function uploadAvatarFile(fileOrBlob, filename = '', overwriteName = '') {
    const fd = new (WIN.FormData || SELF_WIN.FormData)();
    const fname = filename || (fileOrBlob && fileOrBlob.name) || `nnus_${Date.now()}.png`;
    fd.append('avatar', fileOrBlob, fname);
    if (overwriteName) {
      fd.append('overwrite_name', overwriteName);
    }
    const resp = await HOST_FETCH('/api/avatars/upload', {
      method: 'POST',
      headers: getRequestHeaders(true),
      body: fd
    });
    if (!resp.ok) {
      throw new Error(`上传头像失败 (HTTP ${resp.status})`);
    }
    const data = await resp.json().catch(() => ({}));
    return data.path || data.file_name || data.filename || fname;
  }

  // 新建自设（兼容 TavernHelper 与 /api/avatars/upload，且默认绝不切当前自设）
  async function createPersonaRecord({ name, title = '', description = '', lorebook = '', position = 0, depth = 2, role = 0, avatarFile = null, switchAfter = false }) {
    const pu = getPowerUser();
    if (!pu) throw new Error('未检测到 SillyTavern 环境');
    const cleanName = String(name || '').trim() || '新自设';
    const prevCurrent = getCurrentPersonaKey();

    let newKey = '';
    const existingNames = Object.values(pu.personas || {});
    const isDuplicateName = existingNames.includes(cleanName);

    // 优先使用 TavernHelper.createPersona（仅当无自定义头像且不重名时）
    const th = WIN.TavernHelper || SELF_WIN.TavernHelper;
    if (!avatarFile && !isDuplicateName && th && typeof th.createPersona === 'function') {
      try {
        const res = await th.createPersona(cleanName, { description, title }, { render: 'immediate' });
        if (typeof res === 'string' && res) newKey = res;
        else if (res && (res.avatar || res.id || res.key)) newKey = res.avatar || res.id || res.key;
        else {
          // 反查新生成的 key
          const found = Object.entries(pu.personas || {}).find(([, v]) => v === cleanName);
          if (found) newKey = found[0];
        }
      } catch (e) {
        console.warn('[nnus] TavernHelper.createPersona fallback:', e);
      }
    }

    // 兜底：上传头像文件并写入 power_user
    if (!newKey) {
      const blob = avatarFile || await generateDefaultAvatarBlob(cleanName);
      const safeFile = `nnus_${Date.now()}.png`;
      newKey = await uploadAvatarFile(blob, (avatarFile && avatarFile.name) || safeFile);
      if (!pu.personas) pu.personas = {};
      if (!pu.persona_descriptions) pu.persona_descriptions = {};
      pu.personas[newKey] = cleanName;
    }

    // 补充写入完整字段
    updatePersonaSilently(newKey, {
      name: cleanName,
      title,
      description,
      lorebook,
      position,
      depth,
      role
    }, false);

    triggerSTSaveAndRefresh(true);

    // 如果 TavernHelper 意外切走了当前人设而用户未要求切换，切回去守护铁律
    if (!switchAfter && prevCurrent && getCurrentPersonaKey() !== prevCurrent) {
      await switchCurrentPersona(prevCurrent, true);
    } else if (switchAfter) {
      await switchCurrentPersona(newKey, false);
    }

    return newKey;
  }

  // 显式切换当前自设（仅用户点「⚡ 切换」或明确勾选时调用；严禁伪造假状态）
  async function switchCurrentPersona(key, silent = false) {
    const pu = getPowerUser();
    const ctx = getSTContext();
    const th = WIN.TavernHelper || SELF_WIN.TavernHelper;
    let switched = false;

    // 方式 A：精确匹配酒馆原生头像 DOM 并真实 click()（完美支持多个同名自设）
    try {
      let avatarEl = findNativeAvatarEl(key);
      if (!avatarEl) {
        const refreshFn = (typeof ctx.getUserAvatars === 'function' && ctx.getUserAvatars)
          || (typeof WIN.getUserAvatars === 'function' && WIN.getUserAvatars);
        if (refreshFn) {
          try { await refreshFn(true); } catch {}
          await sleepMs(120);
          avatarEl = findNativeAvatarEl(key);
        }
      }
      if (avatarEl && typeof avatarEl.click === 'function') {
        avatarEl.click();
        await sleepMs(80);
        if (getCurrentPersonaKey() === key) {
          switched = true;
        }
      }
    } catch (e) {
      console.warn('[nnus] DOM click switch error:', e);
    }

    // 方式 B：调用原生/助手 JS 接口
    if (!switched) {
      try {
        if (th && typeof th.setPersona === 'function') {
          await th.setPersona(key);
          await sleepMs(80);
          if (getCurrentPersonaKey() === key) switched = true;
        }
        if (!switched && typeof ctx.setUserAvatar === 'function') {
          await ctx.setUserAvatar(key);
          await sleepMs(80);
          if (getCurrentPersonaKey() === key) switched = true;
        }
        if (!switched && typeof WIN.setUserAvatar === 'function') {
          await WIN.setUserAvatar(key);
          await sleepMs(80);
          if (getCurrentPersonaKey() === key) switched = true;
        }
      } catch (e) {
        console.warn('[nnus] native setPersona fallback error:', e);
      }
    }

    // 方式 C（兜底）：目标名称在 pu.personas 中唯一时尝试 /persona 斜杠命令
    if (!switched && pu && pu.personas) {
      const targetName = String(pu.personas[key] || '').trim();
      if (targetName) {
        const sameNameKeys = Object.keys(pu.personas).filter(k => String(pu.personas[k] || '').trim() === targetName);
        if (sameNameKeys.length === 1) {
          try {
            if (typeof ctx.executeSlashCommandsWithOptions === 'function') {
              await ctx.executeSlashCommandsWithOptions(`/persona ${targetName}`);
              await sleepMs(80);
              if (getCurrentPersonaKey() === key) switched = true;
            } else if (th && typeof th.triggerSlash === 'function') {
              await th.triggerSlash(`/persona ${targetName}`);
              await sleepMs(80);
              if (getCurrentPersonaKey() === key) switched = true;
            }
          } catch (e) {
            console.warn('[nnus] slash /persona fallback error:', e);
          }
        }
      }
    }

    if (!switched) {
      if (!silent) {
        showToast('未能调用酒馆切换接口，请先点开一次酒馆左侧『人物设定』栏后再试', 'error', 3800);
      }
      return false;
    }

    if (!silent) {
      const name = (pu && pu.personas && pu.personas[key]) || key;
      showToast(`已切换当前自设为「${name}」`, 'success');
    }

    await sleepMs(80);
    if (rootEl && !rootEl.classList.contains('nnus-hidden')) {
      renderMainPanel();
    }
    return true;
  }

  // 锁定/解锁到当前聊天
  function toggleChatLockPersona(key) {
    const ctx = getSTContext();
    if (!ctx.chatMetadata) {
      showToast('当前没有打开的聊天，无法锁定本聊', 'warn');
      return;
    }
    if (ctx.chatMetadata.persona === key) {
      delete ctx.chatMetadata.persona;
      showToast('已解除本聊自设锁定', 'info');
    } else {
      ctx.chatMetadata.persona = key;
      const pu = getPowerUser();
      const name = (pu && pu.personas && pu.personas[key]) || key;
      showToast(`已将「${name}」锁定到当前聊天`, 'success');
    }
    try {
      if (typeof ctx.saveMetadata === 'function') ctx.saveMetadata();
      else if (typeof WIN.saveMetadata === 'function') WIN.saveMetadata();
    } catch {}
  }

  // 设为/取消默认自设
  function toggleDefaultPersona(key) {
    const pu = getPowerUser();
    if (!pu) return;
    if (pu.default_persona === key) {
      pu.default_persona = '';
      showToast('已取消默认自设', 'info');
    } else {
      pu.default_persona = key;
      const name = (pu.personas && pu.personas[key]) || key;
      showToast(`已将「${name}」设为默认自设`, 'success');
    }
    triggerSTSaveAndRefresh(false);
  }

  // 删除自设（先入本地回收站，最多 15 条，绝不存图片 Base64）
  async function deletePersonaWithTrash(item) {
    const pu = getPowerUser();
    if (!pu) return;
    const trashEntry = {
      name: item.name,
      title: item.title || '',
      description: item.description || '',
      lorebook: item.lorebook || '',
      connections: Array.isArray(item.connections) ? item.connections : [],
      position: item.position || 0,
      depth: item.depth ?? 2,
      role: item.role || 0,
      deletedAt: Date.now()
    };
    store.trash.unshift(trashEntry);
    if (store.trash.length > 15) store.trash = store.trash.slice(0, 15);
    store.pinned = store.pinned.filter(k => k !== item.key);
    delete store.personaTags[item.key];
    saveStore();

    if (pu.personas) delete pu.personas[item.key];
    if (pu.persona_descriptions) delete pu.persona_descriptions[item.key];
    if (pu.default_persona === item.key) pu.default_persona = '';
    if (pu.persona_selected === item.key) pu.persona_selected = '';
    if (WIN.user_avatar === item.key) WIN.user_avatar = '';

    triggerSTSaveAndRefresh(true);

    // 容错尝试删除头像文件
    try {
      await HOST_FETCH('/api/avatars/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getRequestHeaders(false) },
        body: JSON.stringify({ avatar: item.key })
      });
    } catch {}

    showToast(`已删除「${item.name}」，正文已备份至设置页回收站`, 'info');
  }

  // 批量清理全部未受保护的幽灵自设（自动跳过当前正在使用 / 本聊锁定 / 默认自设）
  async function batchCleanGhosts() {
    const pu = getPowerUser();
    if (!pu) return { removed: 0, skipped: 0 };
    const ghosts = getPersonasList().filter(p => p.isGhost);
    const removable = ghosts.filter(p => !p.isProtected);
    const skipped = ghosts.length - removable.length;
    if (!removable.length) {
      showToast(skipped ? `全部 ${skipped} 个幽灵均为当前/锁定/默认状态，已跳过保护` : '没有可清理的幽灵自设', 'info');
      return { removed: 0, skipped };
    }

    for (const item of removable) {
      if (pu.personas) delete pu.personas[item.key];
      if (pu.persona_descriptions) delete pu.persona_descriptions[item.key];
      store.pinned = store.pinned.filter(k => k !== item.key);
      delete store.personaTags[item.key];
      delete store.snapshots[item.key];
      try {
        await HOST_FETCH('/api/avatars/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getRequestHeaders(false) },
          body: JSON.stringify({ avatar: item.key })
        });
      } catch {}
    }

    saveStore();
    triggerSTSaveAndRefresh(true);
    const skipTip = skipped ? `，已自动保护跳过 ${skipped} 个` : '';
    showToast(`已清理 ${removable.length} 个幽灵自设${skipTip}`, 'success', 3200);
    return { removed: removable.length, skipped };
  }

  // =========================================================================
  // 5. 红绿 Diff 算法（按行/句清晰对比）
  // =========================================================================
  function computeLineDiff(oldText, newText) {
    const splitUnits = (t) => String(t || '').replace(/\r\n/g, '\n').split('\n');
    const a = splitUnits(oldText);
    const b = splitUnits(newText);
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const result = [];
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        result.push({ type: 'same', text: a[i] });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.push({ type: 'del', text: a[i] });
        i++;
      } else {
        result.push({ type: 'add', text: b[j] });
        j++;
      }
    }
    while (i < m) result.push({ type: 'del', text: a[i++] });
    while (j < n) result.push({ type: 'add', text: b[j++] });
    return result;
  }

  // =========================================================================
  // 6. AI 定制魔改请求引擎（复用 ning_shared_apis_v1，流式输出）
  // =========================================================================
  function buildChatCompletionUrl(rawUrl) {
    let u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v1$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function buildMagicSystemPrompt() {
    return [
      '你是专门协助用户定制 SillyTavern「{{user}} 个人自设」的资深编辑。',
      '【必须严格遵守的硬性守则】',
      '1. {{user}} 是用户本人的纯代入女性自设，必须始终保持女性身份，严禁擅自更改性别。',
      '2. 保持用户原本的核心性格、习惯与底色，只在用户指定的世界观/身份/关系或文风方向上做贴合改编。',
      '3. 严禁写成第三方旁观者或独立 NPC 角色卡视角，保持简洁自然的自设档案风格。',
      '4. 严禁擅自堆砌 AI 八股套话（如“眼中闪过一丝”“嘴角勾起一抹”“命运的齿轮”等）或乱加用户未要求的狗血私设、悲惨身世、多余人际关系。',
      '5. 直接输出可直接填入自设框的正文内容，不要输出开场白、解释说明或多余的 Markdown 代码块包裹。'
    ].join('\n');
  }

  async function streamMagicGenerate({ api, messages, signal, onChunk }) {
    const endpoint = buildChatCompletionUrl(api.url);
    if (!endpoint) throw new Error('API 地址为空，请先在共享 API 池中配置通道');

    const headers = { 'Content-Type': 'application/json' };
    if (api.apiKey) headers['Authorization'] = `Bearer ${api.apiKey}`;

    const body = {
      model: api.model || 'gpt-4o-mini',
      messages,
      temperature: typeof api.temperature === 'number' ? api.temperature : 0.75,
      stream: true
    };

    const resp = await HOST_FETCH(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal
    });

    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`API 请求失败 (${resp.status}): ${errTxt.slice(0, 140)}`);
    }

    const contentType = resp.headers.get('content-type') || '';
    if (!resp.body || !contentType.includes('text/event-stream')) {
      // 兼容非流式返回
      const json = await resp.json().catch(() => null);
      const txt = json?.choices?.[0]?.message?.content || json?.choices?.[0]?.text || '';
      if (txt) onChunk(txt, txt);
      return txt;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const obj = JSON.parse(payload);
          const delta = obj?.choices?.[0]?.delta?.content ?? obj?.choices?.[0]?.message?.content ?? '';
          if (delta) {
            fullText += delta;
            onChunk(delta, fullText);
          }
        } catch {}
      }
    }
    return fullText;
  }

  // =========================================================================
  // 7. 样式注入（双毛玻璃主题 + 严格防切顶 + 卡片 flex-shrink: 0）
  // =========================================================================
  function injectStyles() {
    const old = DOC.getElementById('nnus-style');
    if (old) old.remove();

    const style = DOC.createElement('style');
    style.id = 'nnus-style';
    style.textContent = `
      /* 主题变量：仅保留 glass-dark 与 glass-light（通透升级版） */
      #nnus-root[data-theme="glass-dark"],
      .nnus-modal-backdrop[data-theme="glass-dark"],
      .nnus-fullscreen-editor[data-theme="glass-dark"],
      .nnus-select-sheet-backdrop[data-theme="glass-dark"] {
        color-scheme: dark;
        --nnus-bg-rgb: 18, 22, 34;
        --nnus-backdrop-bg: rgba(8, 10, 18, 0.22);
        --nnus-panel-border: rgba(255, 255, 255, 0.22);
        --nnus-panel-inset: inset 0 1px 0 rgba(255, 255, 255, 0.18);
        --nnus-card-bg: rgba(255, 255, 255, 0.08);
        --nnus-card-border: rgba(255, 255, 255, 0.16);
        --nnus-input-bg: rgba(12, 15, 26, 0.42);
        --nnus-select-opt-bg: #1c2030;
        --nnus-select-opt-color: #f1f3f9;
        --nnus-text: #f4f6fc;
        --nnus-text-sub: rgba(230, 236, 250, 0.74);
        --nnus-accent: #a6b9ff;
        --nnus-accent-bg: rgba(166, 185, 255, 0.2);
        --nnus-accent-border: rgba(166, 185, 255, 0.48);
        --nnus-success: #7ee2b8;
        --nnus-warn: #ffd180;
        --nnus-danger: #ff8a9b;
        --nnus-divider: rgba(255, 255, 255, 0.12);
        --nnus-shadow: 0 18px 46px rgba(0, 0, 0, 0.36);
        --nnus-diff-add-bg: rgba(102, 224, 160, 0.18);
        --nnus-diff-del-bg: rgba(255, 118, 138, 0.18);
      }

      #nnus-root[data-theme="glass-light"],
      .nnus-modal-backdrop[data-theme="glass-light"],
      .nnus-fullscreen-editor[data-theme="glass-light"],
      .nnus-select-sheet-backdrop[data-theme="glass-light"] {
        color-scheme: light;
        --nnus-bg-rgb: 248, 250, 255;
        --nnus-backdrop-bg: rgba(210, 220, 240, 0.18);
        --nnus-panel-border: rgba(255, 255, 255, 0.68);
        --nnus-panel-inset: inset 0 1px 0 rgba(255, 255, 255, 0.85);
        --nnus-card-bg: rgba(255, 255, 255, 0.56);
        --nnus-card-border: rgba(30, 42, 70, 0.13);
        --nnus-input-bg: rgba(255, 255, 255, 0.72);
        --nnus-select-opt-bg: #ffffff;
        --nnus-select-opt-color: #1f2536;
        --nnus-text: #1c2233;
        --nnus-text-sub: rgba(28, 34, 51, 0.68);
        --nnus-accent: #4c6ef5;
        --nnus-accent-bg: rgba(76, 110, 245, 0.14);
        --nnus-accent-border: rgba(76, 110, 245, 0.4);
        --nnus-success: #168a5c;
        --nnus-warn: #b86e00;
        --nnus-danger: #d63954;
        --nnus-divider: rgba(30, 42, 70, 0.11);
        --nnus-shadow: 0 18px 46px rgba(20, 30, 60, 0.14);
        --nnus-diff-add-bg: rgba(22, 163, 106, 0.16);
        --nnus-diff-del-bg: rgba(220, 53, 82, 0.16);
      }

      /* 悬浮球 */
      #nnus-fab {
        position: fixed !important;
        z-index: 2147483000 !important;
        width: 46px;
        height: 46px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 21px;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        background: rgba(28, 32, 46, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.24);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        transition: opacity 0.28s ease, transform 0.28s ease, left 0.22s ease;
      }
      #nnus-fab.nnus-fab-light {
        background: rgba(250, 251, 255, 0.85);
        border-color: rgba(30, 42, 70, 0.16);
        box-shadow: 0 6px 18px rgba(20, 30, 60, 0.18);
      }
      #nnus-fab.nnus-fab-idle {
        opacity: 0.48;
      }
      #nnus-fab.nnus-fab-idle.nnus-side-right {
        transform: translateX(14px);
      }
      #nnus-fab.nnus-fab-idle.nnus-side-left {
        transform: translateX(-14px);
      }
      #nnus-fab.nnus-hidden {
        display: none !important;
      }

      /* 遮罩层：严格防切顶，严禁 align-items: center；去掉多余 blur 避免双重发灰 */
      #nnus-root,
      .nnus-modal-backdrop {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: var(--tt-base-viewport-height, 100dvh) !important;
        max-height: 100vh !important;
        display: flex !important;
        align-items: flex-start !important;
        justify-content: center !important;
        overflow-y: auto !important;
        z-index: 2147483100 !important;
        background: var(--nnus-backdrop-bg, rgba(8, 10, 18, 0.22));
        box-sizing: border-box;
        font-family: var(--nnus-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", sans-serif);
        font-size: var(--nnus-font-size, 14px);
        color: var(--nnus-text);
      }
      .nnus-modal-backdrop {
        z-index: 2147483200 !important;
        padding: 16px 12px 24px;
      }
      #nnus-root.nnus-hidden {
        display: none !important;
      }
      #nnus-root *, .nnus-modal-backdrop * {
        box-sizing: border-box;
      }

      /* 主面板与二级弹窗容器（同档通透度 + saturate(160%) + 清透高光细边框） */
      .nnus-panel {
        width: min(680px, 96vw);
        height: min(88vh, 840px);
        max-height: 92vh;
        margin: 24px 0;
        border-radius: 18px;
        background: rgba(var(--nnus-bg-rgb), var(--nnus-glass-opacity, 0.48));
        backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        -webkit-backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        border: 1px solid var(--nnus-panel-border);
        box-shadow: var(--nnus-shadow), var(--nnus-panel-inset);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        flex-shrink: 0;
      }
      .nnus-submodal {
        width: min(640px, 96vw);
        max-height: calc(var(--tt-base-viewport-height, 100dvh) - 32px);
        margin: 12px 0;
        border-radius: 16px;
        background: rgba(var(--nnus-bg-rgb), min(0.94, calc(var(--nnus-glass-opacity, 0.48) + 0.04)));
        backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        -webkit-backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        border: 1px solid var(--nnus-panel-border);
        box-shadow: var(--nnus-shadow), var(--nnus-panel-inset);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        flex-shrink: 0;
      }

      /* 顶栏 */
      .nnus-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 12px 14px;
        border-bottom: 1px solid var(--nnus-divider);
        flex-shrink: 0;
      }
      .nnus-header-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .nnus-title {
        font-size: 16px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .nnus-ver-btn {
        font-size: 11px;
        padding: 2px 7px;
        border-radius: 999px;
        border: 1px solid var(--nnus-accent-border);
        background: var(--nnus-accent-bg);
        color: var(--nnus-accent);
        cursor: pointer;
        flex-shrink: 0;
      }
      .nnus-header-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      /* 通用按钮 */
      .nnus-icon-btn {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-card-bg);
        color: var(--nnus-text);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 15px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .nnus-btn {
        padding: 6px 11px;
        border-radius: 10px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-card-bg);
        color: var(--nnus-text);
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nnus-btn-primary {
        background: var(--nnus-accent-bg);
        border-color: var(--nnus-accent-border);
        color: var(--nnus-accent);
      }
      .nnus-btn-danger {
        color: var(--nnus-danger);
        border-color: rgba(255, 118, 138, 0.35);
      }
      .nnus-btn:disabled {
        opacity: 0.48;
        cursor: not-allowed;
      }

      /* 状态条 & 搜索筛选区 */
      .nnus-status-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 14px;
        background: var(--nnus-card-bg);
        border-bottom: 1px solid var(--nnus-divider);
        font-size: 12.5px;
        flex-shrink: 0;
      }
      .nnus-status-info {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .nnus-toolbar {
        padding: 10px 14px 8px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        border-bottom: 1px solid var(--nnus-divider);
        flex-shrink: 0;
      }
      .nnus-input, .nnus-textarea, .nnus-select {
        width: 100%;
        padding: 8px 11px;
        border-radius: 10px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-input-bg);
        color: var(--nnus-text);
        font-size: var(--nnus-font-size, 14px);
        outline: none;
        font-family: inherit;
      }
      .nnus-select option {
        background-color: var(--nnus-select-opt-bg);
        color: var(--nnus-select-opt-color);
      }
      .nnus-native-select-hidden {
        display: none !important;
      }
      .nnus-select-proxy {
        display: inline-flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        text-align: left;
        min-height: 36px;
        width: 100%;
        cursor: pointer;
      }
      .nnus-select-proxy:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .nnus-select-proxy-label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .nnus-select-proxy-arrow {
        flex-shrink: 0;
        opacity: 0.72;
        font-size: 12px;
      }

      /* 顶层毛玻璃自绘选择器（z-index: 2147483600，压在全屏编辑器与 Toast 之上） */
      .nnus-select-sheet-backdrop {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: var(--tt-base-viewport-height, 100dvh) !important;
        max-height: 100vh !important;
        z-index: 2147483600 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 12px !important;
        background: var(--nnus-backdrop-bg, rgba(8, 10, 18, 0.28));
        box-sizing: border-box;
        font-family: var(--nnus-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif);
        font-size: var(--nnus-font-size, 14px);
        color: var(--nnus-text);
      }
      .nnus-select-sheet-backdrop * {
        box-sizing: border-box;
      }
      .nnus-select-sheet {
        max-width: 440px;
        width: calc(100vw - 24px);
        max-height: 78dvh;
        display: flex;
        flex-direction: column;
        border-radius: 16px;
        background: rgba(var(--nnus-bg-rgb), min(0.94, calc(var(--nnus-glass-opacity, 0.48) + 0.08)));
        backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        -webkit-backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        border: 1px solid var(--nnus-panel-border);
        box-shadow: var(--nnus-shadow), var(--nnus-panel-inset);
        overflow: hidden;
        flex-shrink: 0;
      }
      .nnus-select-sheet-search-wrap {
        padding: 10px 12px 6px;
        flex-shrink: 0;
      }
      .nnus-select-sheet-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 8px 12px 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .nnus-select-sheet-opt {
        flex-shrink: 0;
        min-height: 42px;
        width: 100%;
        padding: 9px 12px;
        border-radius: 11px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-card-bg);
        color: var(--nnus-text);
        font-family: inherit;
        font-size: var(--nnus-font-size, 14px);
        white-space: normal;
        word-break: break-word;
        text-align: left;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        cursor: pointer;
      }
      .nnus-select-sheet-opt.active {
        background: var(--nnus-accent-bg);
        border-color: var(--nnus-accent-border);
        color: var(--nnus-accent);
        font-weight: 600;
      }
      .nnus-select-sheet-opt:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .nnus-input:focus, .nnus-textarea:focus, .nnus-select:focus {
        border-color: var(--nnus-accent-border);
      }
      .nnus-textarea {
        resize: vertical;
        line-height: 1.55;
      }

      /* 手机友好一键点选卡片/胶囊（副 API / 共享字体） */
      .nnus-pick-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        flex-shrink: 0;
      }
      .nnus-pick-card {
        flex: 1 1 calc(50% - 7px);
        min-width: 132px;
        text-align: left;
        padding: 8px 10px;
        border-radius: 11px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-card-bg);
        color: var(--nnus-text);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-family: inherit;
      }
      .nnus-pick-card.active {
        background: var(--nnus-accent-bg);
        border-color: var(--nnus-accent-border);
        color: var(--nnus-accent);
      }
      .nnus-pick-title {
        font-size: 13px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        word-break: break-word;
      }
      .nnus-pick-sub {
        font-size: 11.5px;
        color: var(--nnus-text-sub);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .nnus-ghost-banner {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 12px;
        background: rgba(255, 138, 155, 0.14);
        border: 1px solid rgba(255, 138, 155, 0.35);
        font-size: 12.5px;
        flex-wrap: wrap;
      }

      /* 标签胶囊横条 */
      .nnus-chips-row {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 2px;
        scrollbar-width: none;
        flex-shrink: 0;
      }
      .nnus-chips-row::-webkit-scrollbar { display: none; }
      .nnus-chip {
        padding: 4px 10px;
        border-radius: 999px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-card-bg);
        color: var(--nnus-text-sub);
        font-size: 12px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nnus-chip.active {
        background: var(--nnus-accent-bg);
        border-color: var(--nnus-accent-border);
        color: var(--nnus-accent);
        font-weight: 600;
      }

      /* 主列表区 */
      .nnus-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 14px 22px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      /* 自设卡片（铁律：flex-shrink: 0 防压扁） */
      .nnus-card {
        flex-shrink: 0;
        background: var(--nnus-card-bg);
        border: 1px solid var(--nnus-card-border);
        border-radius: 14px;
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .nnus-card.is-current {
        border-color: var(--nnus-accent-border);
      }
      .nnus-card-top {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        flex-shrink: 0;
      }
      .nnus-avatar {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        object-fit: cover;
        background: rgba(128, 128, 150, 0.2);
        border: 1px solid var(--nnus-card-border);
        flex-shrink: 0;
      }
      .nnus-card-meta {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .nnus-card-name-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        cursor: pointer;
      }
      .nnus-card-name {
        font-size: 15px;
        font-weight: 700;
        word-break: break-word;
      }
      .nnus-card-note {
        font-size: 12px;
        color: var(--nnus-text-sub);
      }
      .nnus-badges {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        align-items: center;
      }
      .nnus-badge {
        font-size: 11px;
        padding: 1.5px 6px;
        border-radius: 6px;
        background: rgba(128, 138, 168, 0.16);
        color: var(--nnus-text-sub);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .nnus-badge-current {
        background: rgba(126, 226, 184, 0.18);
        color: var(--nnus-success);
      }
      .nnus-badge-accent {
        background: var(--nnus-accent-bg);
        color: var(--nnus-accent);
      }
      .nnus-badge-warn {
        background: rgba(255, 209, 128, 0.18);
        color: var(--nnus-warn);
      }
      .nnus-preview {
        font-size: max(11.5px, calc(var(--nnus-font-size, 14px) - 1px));
        line-height: 1.5;
        color: var(--nnus-text-sub);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
        flex-shrink: 0;
      }
      .nnus-card-actions {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
        flex-shrink: 0;
      }
      .nnus-card-actions .nnus-btn {
        padding: 6px 4px;
        font-size: 12.5px;
      }
      .nnus-more-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        padding-top: 8px;
        border-top: 1px dashed var(--nnus-divider);
        flex-shrink: 0;
      }
      .nnus-more-bar .nnus-btn {
        font-size: 12px;
        padding: 5px 8px;
      }

      /* 表单与区块 */
      .nnus-form-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex-shrink: 0;
      }
      .nnus-label {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--nnus-text-sub);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .nnus-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .nnus-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 10px 14px;
        border-top: 1px solid var(--nnus-divider);
        flex-shrink: 0;
        flex-wrap: wrap;
      }

      /* 角色批量绑定列表项 */
      .nnus-char-item {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 12px;
        background: var(--nnus-card-bg);
        border: 1px solid var(--nnus-card-border);
        cursor: pointer;
      }
      .nnus-char-item.checked {
        border-color: var(--nnus-accent-border);
        background: var(--nnus-accent-bg);
      }
      .nnus-char-avatar {
        width: 38px;
        height: 38px;
        border-radius: 9px;
        object-fit: cover;
        background: rgba(128, 128, 150, 0.2);
        flex-shrink: 0;
      }

      /* Diff 对比区 */
      .nnus-diff-box {
        border-radius: 10px;
        border: 1px solid var(--nnus-card-border);
        background: var(--nnus-input-bg);
        padding: 8px;
        font-size: 12.5px;
        line-height: 1.55;
        max-height: 260px;
        overflow-y: auto;
        white-space: pre-wrap;
        word-break: break-word;
        flex-shrink: 0;
      }
      .nnus-diff-line {
        padding: 2px 6px;
        border-radius: 4px;
        margin-bottom: 2px;
      }
      .nnus-diff-add { background: var(--nnus-diff-add-bg); color: var(--nnus-success); }
      .nnus-diff-del { background: var(--nnus-diff-del-bg); color: var(--nnus-danger); text-decoration: line-through; }

      /* 全屏精修 */
      .nnus-fullscreen-editor {
        position: fixed !important;
        inset: 0 !important;
        z-index: 2147483300 !important;
        background: rgba(var(--nnus-bg-rgb), min(0.92, calc(var(--nnus-glass-opacity, 0.48) + 0.25)));
        backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        -webkit-backdrop-filter: blur(var(--nnus-glass-blur, 18px)) saturate(160%);
        color: var(--nnus-text);
        font-family: var(--nnus-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif);
        font-size: var(--nnus-font-size, 14px);
        display: flex;
        flex-direction: column;
        padding: max(12px, var(--tt-inset-top, env(safe-area-inset-top, 0px))) 12px 14px;
        gap: 8px;
        box-sizing: border-box;
      }
      .nnus-fullscreen-editor * {
        box-sizing: border-box;
      }
      .nnus-fullscreen-editor textarea {
        flex: 1;
        min-height: 0;
        resize: none;
      }

      /* 折叠详情 */
      details.nnus-details {
        border: 1px solid var(--nnus-card-border);
        border-radius: 12px;
        padding: 8px 10px;
        background: var(--nnus-card-bg);
        flex-shrink: 0;
      }
      details.nnus-details summary {
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
        color: var(--nnus-text-sub);
        user-select: none;
      }

      /* Toast */
      #nnus-toast {
        position: fixed !important;
        top: max(18px, var(--tt-inset-top, env(safe-area-inset-top, 0px))) !important;
        left: 50% !important;
        transform: translateX(-50%) translateY(-16px);
        z-index: 2147483500 !important;
        padding: 9px 16px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 500;
        color: #fff;
        background: rgba(24, 28, 42, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.2);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.22s ease, transform 0.22s ease;
        max-width: 88vw;
        text-align: center;
      }
      #nnus-toast.nnus-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      #nnus-toast.nnus-toast-success { border-color: rgba(126, 226, 184, 0.5); }
      #nnus-toast.nnus-toast-warn { border-color: rgba(255, 209, 128, 0.5); }
      #nnus-toast.nnus-toast-error { border-color: rgba(255, 138, 155, 0.55); }

      .nnus-empty {
        text-align: center;
        padding: 36px 16px;
        color: var(--nnus-text-sub);
        font-size: 13.5px;
        flex-shrink: 0;
      }

      /* 手机端铁律：满屏贴顶不裁切 */
      @media (max-width: 767px) {
        .nnus-panel {
          width: 100vw !important;
          height: 100% !important;
          max-height: 100% !important;
          margin: 0 !important;
          border-radius: 0 !important;
          border: none !important;
        }
        .nnus-panel > .nnus-header {
          padding-top: max(10px, var(--tt-inset-top, env(safe-area-inset-top, 0px))) !important;
        }
        .nnus-modal-backdrop {
          padding: 0 !important;
        }
        .nnus-submodal {
          width: 100vw !important;
          height: 100% !important;
          max-height: 100% !important;
          margin: 0 !important;
          border-radius: 0 !important;
          border: none !important;
        }
        .nnus-submodal > .nnus-header {
          padding-top: max(10px, var(--tt-inset-top, env(safe-area-inset-top, 0px))) !important;
        }
      }
    `;
    (DOC.head || getMountRoot()).appendChild(style);
    onCleanup(() => {
      try { style.remove(); } catch {}
    });
  }

  // =========================================================================
  // 8. 主题应用与二级弹窗管理
  // =========================================================================
  let rootEl = null;
  let fabEl = null;
  const openSubModals = new Set();

  function applyThemeVars() {
    const theme = store.theme === 'glass-light' ? 'glass-light' : 'glass-dark';
    const opacity = getActiveGlassOpacity();
    const blur = Math.max(4, Math.min(32, Number(store.glassBlur) || 18));
    const fontSize = Math.max(12, Math.min(18, Number(store.fontSize) || 14));

    const applyTo = (el) => {
      if (!el) return;
      el.setAttribute('data-theme', theme);
      el.style.setProperty('--nnus-glass-opacity', String(opacity));
      el.style.setProperty('--nnus-glass-blur', `${blur}px`);
      el.style.setProperty('--nnus-font-size', `${fontSize}px`);
      if (activeFontFamilyCss) el.style.setProperty('--nnus-font-family', activeFontFamilyCss);
      else el.style.removeProperty('--nnus-font-family');
    };
    applyTo(rootEl);
    openSubModals.forEach(applyTo);
    try { DOC.querySelectorAll('.nnus-fullscreen-editor, .nnus-select-sheet-backdrop').forEach(applyTo); } catch {}

    if (fabEl) {
      fabEl.classList.toggle('nnus-fab-light', theme === 'glass-light');
      fabEl.classList.toggle('nnus-hidden', Boolean(store.hideFab));
    }

    const themeBtn = rootEl && rootEl.querySelector('#nnus-theme-toggle');
    if (themeBtn) themeBtn.textContent = theme === 'glass-dark' ? '🌙' : '☀️';
  }

  function createSubModal({ title, bodyHtml, footerHtml = '', onClose = null }) {
    const backdrop = DOC.createElement('div');
    backdrop.className = 'nnus-modal-backdrop';
    backdrop.innerHTML = `
      <div class="nnus-submodal">
        <div class="nnus-header">
          <div class="nnus-header-left">
            <span class="nnus-title">${escHtml(title)}</span>
          </div>
          <div class="nnus-header-actions">
            <button type="button" class="nnus-icon-btn nnus-sub-close" aria-label="关闭">✕</button>
          </div>
        </div>
        <div class="nnus-body nnus-sub-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="nnus-footer nnus-sub-footer">${footerHtml}</div>` : ''}
      </div>
    `;

    const close = () => {
      openSubModals.delete(backdrop);
      try { backdrop.remove(); } catch {}
      if (typeof onClose === 'function') onClose();
    };

    backdrop.querySelector('.nnus-sub-close').addEventListener('click', close);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });

    openSubModals.add(backdrop);
    getMountRoot().appendChild(backdrop);
    applyThemeVars();

    const bodyEl = backdrop.querySelector('.nnus-sub-body');
    upgradeAllSelects(bodyEl);

    return { backdrop, body: bodyEl, footer: backdrop.querySelector('.nnus-sub-footer'), close };
  }

  // =========================================================================
  // 8.5 通用原生 <select> 自动接管器（顶层毛玻璃自绘选择器，零原生下拉框）
  // =========================================================================
  function syncSelectProxy(selectEl) {
    if (!selectEl) return;
    const proxy = selectEl._nnusProxyBtn;
    if (!proxy) return;
    const labelEl = proxy.querySelector('.nnus-select-proxy-label');
    const selectedOpt = selectEl.options && selectEl.selectedIndex >= 0
      ? selectEl.options[selectEl.selectedIndex]
      : null;
    const text = selectedOpt ? (selectedOpt.textContent || selectedOpt.label || selectedOpt.value || '') : '';
    if (labelEl) labelEl.textContent = text || '请选择…';
    proxy.disabled = Boolean(selectEl.disabled);
  }

  function openCustomSelectSheet(selectEl) {
    if (!selectEl || selectEl.disabled) return;
    const opts = Array.from(selectEl.options || []).map((o) => ({
      value: o.value,
      label: (o.textContent || o.label || o.value || '').trim(),
      disabled: Boolean(o.disabled)
    }));

    const showSearch = opts.length >= 8;
    const backdrop = DOC.createElement('div');
    backdrop.className = 'nnus-select-sheet-backdrop';
    backdrop.innerHTML = `
      <div class="nnus-select-sheet">
        <div class="nnus-header">
          <div class="nnus-header-left">
            <span class="nnus-title">请选择</span>
          </div>
          <div class="nnus-header-actions">
            <button type="button" class="nnus-icon-btn nnus-ss-close" aria-label="关闭">✕</button>
          </div>
        </div>
        ${showSearch ? `
          <div class="nnus-select-sheet-search-wrap">
            <input type="text" class="nnus-input nnus-ss-search" placeholder="🔍 搜索选项…">
          </div>
        ` : ''}
        <div class="nnus-select-sheet-list"></div>
        <div class="nnus-footer">
          <button type="button" class="nnus-btn nnus-ss-cancel">取消</button>
        </div>
      </div>
    `;

    const closeSheet = () => {
      try { backdrop.remove(); } catch {}
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSheet();
    });
    backdrop.querySelector('.nnus-ss-close').addEventListener('click', closeSheet);
    backdrop.querySelector('.nnus-ss-cancel').addEventListener('click', closeSheet);

    const listEl = backdrop.querySelector('.nnus-select-sheet-list');
    const currentVal = selectEl.value;

    const renderOpts = (query = '') => {
      const q = query.trim().toLowerCase();
      const filtered = q ? opts.filter(o => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)) : opts;
      if (!filtered.length) {
        listEl.innerHTML = `<div class="nnus-empty" style="padding:20px 10px;">没有匹配的选项</div>`;
        return;
      }
      listEl.innerHTML = filtered.map((o, idx) => {
        const isAct = o.value === currentVal;
        return `
          <button type="button" class="nnus-select-sheet-opt ${isAct ? 'active' : ''}" data-opt-val="${escHtml(o.value)}" ${o.disabled ? 'disabled' : ''}>
            <span style="flex:1;min-width:0;">${escHtml(o.label)}</span>
            ${isAct ? '<span style="flex-shrink:0;">✓</span>' : ''}
          </button>
        `;
      }).join('');
    };

    renderOpts('');

    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.nnus-select-sheet-opt');
      if (!btn || btn.disabled) return;
      const val = btn.dataset.optVal;
      selectEl.value = val;
      syncSelectProxy(selectEl);
      closeSheet();
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    });

    if (showSearch) {
      const searchInput = backdrop.querySelector('.nnus-ss-search');
      let isComposing = false;
      searchInput.addEventListener('compositionstart', () => { isComposing = true; });
      searchInput.addEventListener('compositionend', () => {
        isComposing = false;
        renderOpts(searchInput.value);
      });
      searchInput.addEventListener('input', () => {
        if (isComposing) return;
        renderOpts(searchInput.value);
      });
    }

    getMountRoot().appendChild(backdrop);
    applyThemeVars();

    // 当前选中项自动滚入视野
    try {
      const activeBtn = listEl.querySelector('.nnus-select-sheet-opt.active');
      if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
        activeBtn.scrollIntoView({ block: 'center' });
      }
    } catch {}
  }

  function upgradeAllSelects(container) {
    if (!container || !container.querySelectorAll) return;
    const selects = container.querySelectorAll('select');
    selects.forEach((el) => {
      if (el.dataset.nnSelectUpgraded === '1') {
        syncSelectProxy(el);
        return;
      }
      el.dataset.nnSelectUpgraded = '1';
      el.classList.add('nnus-native-select-hidden');

      const proxy = DOC.createElement('button');
      proxy.type = 'button';
      proxy.className = 'nnus-select nnus-select-proxy';
      if (el.style.cssText) proxy.style.cssText = el.style.cssText;
      proxy.innerHTML = `<span class="nnus-select-proxy-label"></span><span class="nnus-select-proxy-arrow">▾</span>`;

      el._nnusProxyBtn = proxy;
      el.insertAdjacentElement('afterend', proxy);

      proxy.addEventListener('click', () => openCustomSelectSheet(el));
      el.addEventListener('change', () => syncSelectProxy(el));

      // 自动监听动态填充 <option> 与 disabled 属性变化
      if (typeof WIN.MutationObserver === 'function') {
        const obs = new WIN.MutationObserver(() => syncSelectProxy(el));
        obs.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
        onCleanup(() => { try { obs.disconnect(); } catch {} });
      }

      syncSelectProxy(el);
    });
  }

  onCleanup(() => {
    openSubModals.forEach(el => { try { el.remove(); } catch {} });
    openSubModals.clear();
  });

  // =========================================================================
  // 9. 主界面状态与渲染（自设列表主页）
  // =========================================================================
  const uiState = {
    search: '',
    filter: 'all', // all | pinned | lorebook | char | tag:<name>
    expandedMoreKey: ''
  };

  function getFilteredPersonas() {
    const all = getPersonasList();
    const q = uiState.search.trim().toLowerCase();
    return all.filter(item => {
      if (uiState.filter === 'ghost') {
        if (!item.isGhost) return false;
      } else {
        if (!store.showGhost && item.isGhost) return false;
        if (uiState.filter === 'pinned' && !item.isPinned) return false;
        if (uiState.filter === 'lorebook' && !item.lorebook) return false;
        if (uiState.filter === 'char' && item.charConnections.length === 0) return false;
        if (uiState.filter.startsWith('tag:')) {
          const tag = uiState.filter.slice(4);
          if (!item.tags.includes(tag)) return false;
        }
      }
      if (q) {
        const hay = `${item.name} ${item.title} ${item.description} ${item.lorebook} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMainPanel() {
    if (!rootEl) return;
    const all = getPersonasList();
    const currentItem = all.find(p => p.isCurrent);
    const lockedKey = getChatLockedPersonaKey();

    // 更新状态条
    const statusEl = rootEl.querySelector('#nnus-status-info');
    if (statusEl) {
      const curName = currentItem ? currentItem.name : '未选择';
      const lockBadge = lockedKey
        ? `<span class="nnus-badge nnus-badge-warn">💬 本聊已锁</span>`
        : '';
      statusEl.innerHTML = `<span>当前：<b>${escHtml(curName)}</b></span>${lockBadge}`;
    }

    const ghostList = all.filter(p => p.isGhost);
    const removableGhostCount = ghostList.filter(p => !p.isProtected).length;

    // 渲染标签胶囊
    const chipsEl = rootEl.querySelector('#nnus-chips-row');
    if (chipsEl) {
      const builtIn = [
        { id: 'all', label: `全部 (${all.filter(p => store.showGhost || !p.isGhost).length})` },
        { id: 'pinned', label: '📌 已置顶' },
        { id: 'lorebook', label: '📖 已绑世界书' },
        { id: 'char', label: '🎭 已绑角色' },
        { id: 'ghost', label: `👻 幽灵 (${ghostList.length})` }
      ];
      const custom = store.tags.map(t => ({ id: `tag:${t}`, label: `#${t}` }));
      chipsEl.innerHTML = [...builtIn, ...custom]
        .map(c => `<button type="button" class="nnus-chip ${uiState.filter === c.id ? 'active' : ''}" data-filter="${escHtml(c.id)}">${escHtml(c.label)}</button>`)
        .join('') + `<button type="button" class="nnus-chip" id="nnus-manage-tags-btn">⚙️ 标签</button>`;
    }

    // 渲染自设卡片列表
    const listEl = rootEl.querySelector('#nnus-list');
    if (!listEl) return;
    const filtered = getFilteredPersonas();
    const isGhostView = uiState.filter === 'ghost';

    const ghostBannerHtml = isGhostView && ghostList.length ? `
      <div class="nnus-ghost-banner">
        <div>
          <b>👻 共 ${ghostList.length} 个幽灵自设</b>
          <span style="color:var(--nnus-text-sub);">（可清理 ${removableGhostCount} 个，当前/锁定/默认自动保护）</span>
        </div>
        <button type="button" class="nnus-btn nnus-btn-danger" id="nnus-clean-ghosts-btn" ${removableGhostCount ? '' : 'disabled'}>🧹 一键清理全部幽灵</button>
      </div>
    ` : '';

    if (!filtered.length) {
      listEl.innerHTML = ghostBannerHtml + `<div class="nnus-empty">${isGhostView ? '太干净啦，当前没有任何幽灵自设 ✨' : '没有找到匹配的自设，点上方「➕ 新建自设」创建一个吧'}</div>`;
      return;
    }

    listEl.innerHTML = ghostBannerHtml + filtered.map(item => {
      const avatarUrl = getAvatarUrl(item.key);
      const isMoreOpen = uiState.expandedMoreKey === item.key;
      const preview = item.description.trim() || '（暂无自设描述，点「✏️ 编辑」填写）';
      const badges = [
        item.isGhost ? `<span class="nnus-badge nnus-badge-warn">👻 幽灵</span>` : '',
        item.isCurrent ? `<span class="nnus-badge nnus-badge-current">● 当前</span>` : '',
        item.isDefault ? `<span class="nnus-badge nnus-badge-warn">⭐ 默认</span>` : '',
        item.isLocked ? `<span class="nnus-badge nnus-badge-warn">💬 本聊锁定</span>` : '',
        item.isPinned ? `<span class="nnus-badge nnus-badge-accent">📌 置顶</span>` : '',
        item.lorebook ? `<span class="nnus-badge nnus-badge-accent">📖 ${escHtml(item.lorebook)}</span>` : '',
        item.charConnections.length ? `<span class="nnus-badge">🎭 绑 ${item.charConnections.length} 角色</span>` : '',
        `<span class="nnus-badge">~${item.tokens} tok</span>`,
        ...item.tags.map(t => `<span class="nnus-badge">#${escHtml(t)}</span>`)
      ].filter(Boolean).join('');

      const thirdBtn = (isGhostView || item.isGhost)
        ? `<button type="button" class="nnus-btn nnus-btn-danger" data-act="delete">🗑️ 删除</button>`
        : `<button type="button" class="nnus-btn" data-act="magic">🪄 魔改</button>`;

      return `
        <div class="nnus-card ${item.isCurrent ? 'is-current' : ''}" data-key="${escHtml(item.key)}">
          <div class="nnus-card-top">
            <img class="nnus-avatar" src="${escHtml(avatarUrl)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
            <div class="nnus-card-meta">
              <div class="nnus-card-name-row" data-act="edit" title="点击编辑（不切换当前自设）">
                <span class="nnus-card-name">${escHtml(item.name)}</span>
                ${item.title ? `<span class="nnus-card-note">· ${escHtml(item.title)}</span>` : ''}
              </div>
              <div class="nnus-badges">${badges}</div>
            </div>
          </div>
          <div class="nnus-preview">${escHtml(preview)}</div>
          <div class="nnus-card-actions">
            <button type="button" class="nnus-btn nnus-btn-primary" data-act="edit">✏️ 编辑</button>
            <button type="button" class="nnus-btn" data-act="switch" ${item.isCurrent ? 'disabled' : ''}>${item.isCurrent ? '✓ 当前' : '⚡ 切换'}</button>
            ${thirdBtn}
            <button type="button" class="nnus-btn" data-act="more">${isMoreOpen ? '▴ 收起' : '⋯ 更多'}</button>
          </div>
          ${isMoreOpen ? `
            <div class="nnus-more-bar">
              <button type="button" class="nnus-btn" data-act="lock">${item.isLocked ? '🔓 解锁本聊' : '💬 锁本聊'}</button>
              <button type="button" class="nnus-btn" data-act="default">${item.isDefault ? '☆ 取消默认' : '⭐ 设默认'}</button>
              <button type="button" class="nnus-btn" data-act="bindchars">🎭 批量绑角色</button>
              <button type="button" class="nnus-btn" data-act="clone">🧬 克隆变体</button>
              <button type="button" class="nnus-btn" data-act="pin">${item.isPinned ? '📍 取消置顶' : '📌 置顶'}</button>
              <button type="button" class="nnus-btn" data-act="tags">🏷️ 标签</button>
              <button type="button" class="nnus-btn nnus-btn-danger" data-act="delete">🗑️ 删除</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  // =========================================================================
  // 10. 独立自设编辑器（不切人设、全屏精修、常用语、<>符、绑书、撤回快照）
  // =========================================================================
  function insertAtCursor(textarea, text, cursorToken = '$|') {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const idx = text.indexOf(cursorToken);
    let insertStr = text;
    let offset = text.length;
    if (idx !== -1) {
      insertStr = text.slice(0, idx) + text.slice(idx + cursorToken.length);
      offset = idx;
    }
    const before = textarea.value.slice(0, start);
    const after = textarea.value.slice(end);
    textarea.value = before + insertStr + after;
    const pos = start + offset;
    textarea.focus();
    try { textarea.setSelectionRange(pos, pos); } catch {}
    textarea.dispatchEvent(new Event('input'));
  }

  function openPersonaEditor(item = null) {
    const isCreate = !item;
    const allLorebooks = getAllLorebooks();
    const allChars = getAllCharacters();
    const charNameMap = new Map(allChars.map(c => [c.avatar, c.name || c.avatar]));
    const boundCharNames = !isCreate
      ? item.charConnections.map(c => charNameMap.get(c.id) || c.id)
      : [];
    const snap = !isCreate ? store.snapshots[item.key] : null;
    const snippets = getSharedSnippets();

    let pendingAvatarFile = null;
    let selectedLorebook = isCreate ? '' : (item.lorebook || '');

    const bodyHtml = `
      <div class="nnus-row" style="align-items:center;">
        <img id="nnus-ed-avatar" class="nnus-avatar" style="width:58px;height:58px;"
          src="${isCreate ? '' : escHtml(getAvatarUrl(item.key))}"
          onerror="this.style.visibility='hidden'">
        <div style="flex:1;min-width:160px;display:flex;flex-direction:column;gap:6px;">
          <input id="nnus-ed-name" class="nnus-input" placeholder="自设名称（必填）" value="${escHtml(isCreate ? '' : item.name)}">
          <input id="nnus-ed-title" class="nnus-input" placeholder="ST 备注（如：古风版 / 校园版，选填）" value="${escHtml(isCreate ? '' : item.title)}">
        </div>
        <label class="nnus-btn" style="cursor:pointer;">
          🖼️ 换头像
          <input id="nnus-ed-file" type="file" accept="image/*" style="display:none;">
        </label>
      </div>

      <div class="nnus-form-group">
        <div class="nnus-label">
          <span>自设描述正文</span>
          <span id="nnus-ed-count">0 字 · ~0 tok</span>
        </div>
        <div class="nnus-row">
          <button type="button" class="nnus-btn" id="nnus-ed-tag1">&lt;&gt;</button>
          <button type="button" class="nnus-btn" id="nnus-ed-tag2">&lt;/&gt;</button>
          <button type="button" class="nnus-btn" id="nnus-ed-snippet">📋 常用语 (${snippets.length})</button>
          <button type="button" class="nnus-btn" id="nnus-ed-full">⛶ 全屏精修</button>
          ${snap ? `<button type="button" class="nnus-btn" id="nnus-ed-undo">↩️ 撤销上次</button>` : ''}
        </div>
        <textarea id="nnus-ed-desc" class="nnus-textarea" rows="8" placeholder="在这里写下你的自设档案…">${escHtml(isCreate ? '' : item.description)}</textarea>
      </div>

      <div class="nnus-form-group">
        <div class="nnus-label">
          <span>📚 绑定世界书</span>
          <button type="button" class="nnus-btn" id="nnus-ed-clear-lb" style="padding:2px 8px;font-size:11.5px;">✕ 解除绑定</button>
        </div>
        <input id="nnus-ed-lb-search" class="nnus-input" placeholder="筛选世界书名称…">
        <select id="nnus-ed-lb" class="nnus-select"></select>
      </div>

      ${!isCreate ? `
        <div class="nnus-form-group">
          <div class="nnus-label">
            <span>🎭 关联角色（已绑 ${boundCharNames.length} 个）</span>
            <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-ed-bindchars" style="padding:3px 9px;font-size:12px;">🎭 批量绑定角色</button>
          </div>
          <div class="nnus-badges" id="nnus-ed-char-pills">
            ${boundCharNames.length
              ? boundCharNames.slice(0, 12).map(n => `<span class="nnus-badge">${escHtml(n)}</span>`).join('') + (boundCharNames.length > 12 ? `<span class="nnus-badge">+${boundCharNames.length - 12}</span>` : '')
              : `<span class="nnus-badge">暂未绑定角色</span>`
            }
          </div>
        </div>
      ` : ''}

      <details class="nnus-details">
        <summary>⚙️ 高级注入设置（位置 / 深度 / 角色）</summary>
        <div class="nnus-row" style="margin-top:10px;">
          <div style="flex:1;min-width:140px;">
            <div class="nnus-label" style="margin-bottom:4px;">注入位置</div>
            <select id="nnus-ed-pos" class="nnus-select">
              <option value="0" ${(isCreate ? 0 : item.position) === 0 ? 'selected' : ''}>角色卡描述后 (默认)</option>
              <option value="2" ${(isCreate ? 0 : item.position) === 2 ? 'selected' : ''}>系统提示词顶部</option>
              <option value="3" ${(isCreate ? 0 : item.position) === 3 ? 'selected' : ''}>系统提示词底部</option>
              <option value="4" ${(isCreate ? 0 : item.position) === 4 ? 'selected' : ''}>聊天指定深度 (@D)</option>
              <option value="9" ${(isCreate ? 0 : item.position) === 9 ? 'selected' : ''}>不注入</option>
            </select>
          </div>
          <div style="width:92px;">
            <div class="nnus-label" style="margin-bottom:4px;">深度</div>
            <input id="nnus-ed-depth" type="number" min="0" max="999" class="nnus-input" value="${escHtml(isCreate ? 2 : item.depth)}">
          </div>
          <div style="width:110px;">
            <div class="nnus-label" style="margin-bottom:4px;">角色</div>
            <select id="nnus-ed-role" class="nnus-select">
              <option value="0" ${(isCreate ? 0 : item.role) === 0 ? 'selected' : ''}>System</option>
              <option value="1" ${(isCreate ? 0 : item.role) === 1 ? 'selected' : ''}>User</option>
              <option value="2" ${(isCreate ? 0 : item.role) === 2 ? 'selected' : ''}>Assistant</option>
            </select>
          </div>
        </div>
      </details>

      ${isCreate ? `
        <label class="nnus-row" style="font-size:13px;cursor:pointer;">
          <input id="nnus-ed-switch-after" type="checkbox">
          <span>保存后立即切换为当前自设（默认不切换）</span>
        </label>
      ` : ''}
    `;

    const footerHtml = `
      <button type="button" class="nnus-btn" id="nnus-ed-cancel">取消</button>
      <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-ed-save">💾 ${isCreate ? '创建自设' : '保存修改（不切人设）'}</button>
    `;

    const modal = createSubModal({
      title: isCreate ? '➕ 新建自设' : `✏️ 编辑自设：${item.name}`,
      bodyHtml,
      footerHtml
    });

    const descEl = modal.body.querySelector('#nnus-ed-desc');
    const countEl = modal.body.querySelector('#nnus-ed-count');
    const lbSearchEl = modal.body.querySelector('#nnus-ed-lb-search');
    const lbSelectEl = modal.body.querySelector('#nnus-ed-lb');
    const fileInput = modal.body.querySelector('#nnus-ed-file');
    const avatarImg = modal.body.querySelector('#nnus-ed-avatar');

    const updateCount = () => {
      const txt = descEl.value || '';
      countEl.textContent = `${txt.length} 字 · ~${estimateTokens(txt)} tok`;
    };
    descEl.addEventListener('input', updateCount);
    updateCount();

    const renderLbOptions = (filterText = '') => {
      const q = filterText.trim().toLowerCase();
      const filtered = allLorebooks.filter(n => !q || n.toLowerCase().includes(q));
      const opts = [`<option value="">（不绑定世界书）</option>`];
      if (selectedLorebook && !filtered.includes(selectedLorebook)) {
        opts.push(`<option value="${escHtml(selectedLorebook)}" selected>${escHtml(selectedLorebook)}</option>`);
      }
      filtered.forEach(n => {
        opts.push(`<option value="${escHtml(n)}" ${n === selectedLorebook ? 'selected' : ''}>${escHtml(n)}</option>`);
      });
      lbSelectEl.innerHTML = opts.join('');
      syncSelectProxy(lbSelectEl);
    };
    renderLbOptions();
    lbSearchEl.addEventListener('input', () => renderLbOptions(lbSearchEl.value));
    lbSelectEl.addEventListener('change', () => { selectedLorebook = lbSelectEl.value; });
    modal.body.querySelector('#nnus-ed-clear-lb').addEventListener('click', () => {
      selectedLorebook = '';
      lbSelectEl.value = '';
      syncSelectProxy(lbSelectEl);
      showToast('已清除世界书选择，点保存生效', 'info');
    });

    // 换头像预览
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      pendingAvatarFile = f;
      try {
        avatarImg.src = HOST_URL.createObjectURL(f);
        avatarImg.style.visibility = 'visible';
      } catch {}
    });

    // 快捷符 <> 和 </>
    modal.body.querySelector('#nnus-ed-tag1').addEventListener('click', () => insertAtCursor(descEl, '<$|>', '$|'));
    modal.body.querySelector('#nnus-ed-tag2').addEventListener('click', () => insertAtCursor(descEl, '</$|>', '$|'));

    // 共享常用语弹窗
    modal.body.querySelector('#nnus-ed-snippet').addEventListener('click', () => {
      const list = getSharedSnippets();
      if (!list.length) {
        showToast('共享常用语池为空（ning_shared_snippets_v1）', 'warn');
        return;
      }
      const sm = createSubModal({
        title: '📋 插入共享常用语',
        bodyHtml: list.map((s, idx) => `
          <div class="nnus-card" data-sidx="${idx}" style="cursor:pointer;">
            <div style="font-weight:600;font-size:13.5px;">${escHtml(s.name)}</div>
            <div class="nnus-preview">${escHtml(s.content)}</div>
          </div>
        `).join('')
      });
      sm.body.addEventListener('click', (e) => {
        const card = e.target.closest('[data-sidx]');
        if (!card) return;
        const picked = list[Number(card.dataset.sidx)];
        if (picked) {
          insertAtCursor(descEl, picked.content, '$|');
          sm.close();
        }
      });
    });

    // 全屏精修
    modal.body.querySelector('#nnus-ed-full').addEventListener('click', () => {
      const fs = DOC.createElement('div');
      fs.className = 'nnus-fullscreen-editor';
      onCleanup(() => { try { fs.remove(); } catch {} });
      fs.innerHTML = `
        <div class="nnus-row" style="justify-content:space-between;">
          <span class="nnus-title">⛶ 全屏精修</span>
          <div class="nnus-row">
            <button type="button" class="nnus-btn" id="nnus-fs-t1">&lt;&gt;</button>
            <button type="button" class="nnus-btn" id="nnus-fs-t2">&lt;/&gt;</button>
            <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-fs-done">✓ 完成</button>
          </div>
        </div>
        <textarea class="nnus-textarea" id="nnus-fs-ta"></textarea>
      `;
      getMountRoot().appendChild(fs);
      applyThemeVars();
      const ta = fs.querySelector('#nnus-fs-ta');
      ta.value = descEl.value;
      ta.focus();
      fs.querySelector('#nnus-fs-t1').addEventListener('click', () => insertAtCursor(ta, '<$|>', '$|'));
      fs.querySelector('#nnus-fs-t2').addEventListener('click', () => insertAtCursor(ta, '</$|>', '$|'));
      fs.querySelector('#nnus-fs-done').addEventListener('click', () => {
        descEl.value = ta.value;
        updateCount();
        fs.remove();
      });
    });

    // 撤销上次修改
    const undoBtn = modal.body.querySelector('#nnus-ed-undo');
    if (undoBtn && snap) {
      undoBtn.addEventListener('click', () => {
        descEl.value = snap.description || '';
        modal.body.querySelector('#nnus-ed-title').value = snap.title || '';
        updateCount();
        showToast(`已恢复到 ${formatTime(snap.savedAt)} 的修改前快照`, 'info');
      });
    }

    // 批量绑定角色入口
    const bindBtn = modal.body.querySelector('#nnus-ed-bindchars');
    if (bindBtn && !isCreate) {
      bindBtn.addEventListener('click', () => {
        openBatchBindCharsModal(item.key, () => {
          const updated = getPersonasList().find(p => p.key === item.key);
          const pills = modal.body.querySelector('#nnus-ed-char-pills');
          if (updated && pills) {
            const names = updated.charConnections.map(c => charNameMap.get(c.id) || c.id);
            pills.innerHTML = names.length
              ? names.slice(0, 12).map(n => `<span class="nnus-badge">${escHtml(n)}</span>`).join('')
              : `<span class="nnus-badge">暂未绑定角色</span>`;
          }
          renderMainPanel();
        });
      });
    }

    modal.footer.querySelector('#nnus-ed-cancel').addEventListener('click', modal.close);
    modal.footer.querySelector('#nnus-ed-save').addEventListener('click', async () => {
      const nameVal = modal.body.querySelector('#nnus-ed-name').value.trim();
      if (!nameVal) {
        showToast('请填写自设名称', 'warn');
        return;
      }
      const titleVal = modal.body.querySelector('#nnus-ed-title').value.trim();
      const descVal = descEl.value;
      const posVal = Number(modal.body.querySelector('#nnus-ed-pos').value) || 0;
      const depthVal = Number(modal.body.querySelector('#nnus-ed-depth').value);
      const roleVal = Number(modal.body.querySelector('#nnus-ed-role').value) || 0;

      const saveBtn = modal.footer.querySelector('#nnus-ed-save');
      saveBtn.disabled = true;
      try {
        if (isCreate) {
          const switchAfter = Boolean(modal.body.querySelector('#nnus-ed-switch-after')?.checked);
          await createPersonaRecord({
            name: nameVal,
            title: titleVal,
            description: descVal,
            lorebook: selectedLorebook,
            position: posVal,
            depth: Number.isNaN(depthVal) ? 2 : depthVal,
            role: roleVal,
            avatarFile: pendingAvatarFile,
            switchAfter
          });
          showToast(`已创建自设「${nameVal}」`, 'success');
        } else {
          // 如果换了新头像，传 overwrite_name 覆盖原头像并刷新缓存时间戳
          if (pendingAvatarFile) {
            await uploadAvatarFile(pendingAvatarFile, item.key, item.key);
            avatarCacheBust[item.key] = Date.now();
            triggerSTSaveAndRefresh(true);
          }
          updatePersonaSilently(item.key, {
            name: nameVal,
            title: titleVal,
            description: descVal,
            lorebook: selectedLorebook,
            position: posVal,
            depth: Number.isNaN(depthVal) ? 2 : depthVal,
            role: roleVal
          }, true);
          showToast(`已保存「${nameVal}」（当前自设未切换）`, 'success');
        }
        renderMainPanel();
        modal.close();
      } catch (e) {
        showToast(`保存失败：${e.message || e}`, 'error', 3600);
      } finally {
        saveBtn.disabled = false;
      }
    });
  }

  // =========================================================================
  // 11. 批量绑定角色弹窗（零切换、多选一键绑、保留群聊连接）
  // =========================================================================
  function openBatchBindCharsModal(personaKey, onSaved = null) {
    const allPersonas = getPersonasList();
    const target = allPersonas.find(p => p.key === personaKey);
    if (!target) return;

    const chars = getAllCharacters();
    if (!chars.length) {
      showToast('未读取到角色卡列表', 'warn');
      return;
    }

    // 建立 charAvatar -> 已绑定的其他自设名称映射
    const otherBindings = new Map();
    for (const p of allPersonas) {
      if (p.key === personaKey) continue;
      for (const c of p.charConnections) {
        if (!otherBindings.has(c.id)) otherBindings.set(c.id, []);
        otherBindings.get(c.id).push({ key: p.key, name: p.name });
      }
    }

    const selectedSet = new Set(target.charConnections.map(c => c.id));
    let searchQ = '';
    let onlyBound = false;

    const modal = createSubModal({
      title: `🎭 批量绑定角色：${target.name}`,
      bodyHtml: `
        <div class="nnus-row">
          <input id="nnus-bc-search" class="nnus-input" style="flex:1;" placeholder="搜索角色名…">
          <label class="nnus-btn" style="cursor:pointer;">
            <input id="nnus-bc-only" type="checkbox" style="margin:0;"> 只看已绑
          </label>
        </div>
        <div class="nnus-row">
          <button type="button" class="nnus-btn" id="nnus-bc-all">✓ 全选当前筛选</button>
          <button type="button" class="nnus-btn" id="nnus-bc-none">✕ 清空全部</button>
        </div>
        <div id="nnus-bc-list" style="display:flex;flex-direction:column;gap:8px;flex-shrink:0;"></div>
      `,
      footerHtml: `
        <button type="button" class="nnus-btn" id="nnus-bc-cancel">取消</button>
        <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-bc-save">💾 保存角色绑定（已选 ${selectedSet.size} 个）</button>
      `
    });

    const listEl = modal.body.querySelector('#nnus-bc-list');
    const saveBtn = modal.footer.querySelector('#nnus-bc-save');

    const getVisibleChars = () => {
      const q = searchQ.trim().toLowerCase();
      return chars.filter(c => {
        if (onlyBound && !selectedSet.has(c.avatar)) return false;
        if (q && !String(c.name || '').toLowerCase().includes(q)) return false;
        return true;
      });
    };

    const renderChars = () => {
      saveBtn.textContent = `💾 保存角色绑定（已选 ${selectedSet.size} 个）`;
      const visible = getVisibleChars();
      if (!visible.length) {
        listEl.innerHTML = `<div class="nnus-empty">没有匹配的角色卡</div>`;
        return;
      }
      listEl.innerHTML = visible.map(c => {
        const checked = selectedSet.has(c.avatar);
        const others = otherBindings.get(c.avatar) || [];
        const otherHint = others.length
          ? `<div style="font-size:11.5px;color:var(--nnus-text-sub);">当前绑：${escHtml(others.map(o => o.name).join('、'))}</div>`
          : '';
        return `
          <label class="nnus-char-item ${checked ? 'checked' : ''}" data-avatar="${escHtml(c.avatar)}">
            <input type="checkbox" ${checked ? 'checked' : ''} style="flex-shrink:0;">
            <img class="nnus-char-avatar" src="/characters/${encodeURIComponent(c.avatar)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
            <div style="flex:1;min-width:0;">
              <div style="font-size:13.5px;font-weight:600;word-break:break-word;">${escHtml(c.name || c.avatar)}</div>
              ${otherHint}
            </div>
          </label>
        `;
      }).join('');
    };

    renderChars();

    modal.body.querySelector('#nnus-bc-search').addEventListener('input', (e) => {
      searchQ = e.target.value;
      renderChars();
    });
    modal.body.querySelector('#nnus-bc-only').addEventListener('change', (e) => {
      onlyBound = e.target.checked;
      renderChars();
    });
    modal.body.querySelector('#nnus-bc-all').addEventListener('click', () => {
      getVisibleChars().forEach(c => selectedSet.add(c.avatar));
      renderChars();
    });
    modal.body.querySelector('#nnus-bc-none').addEventListener('click', () => {
      selectedSet.clear();
      renderChars();
    });

    listEl.addEventListener('change', (e) => {
      const item = e.target.closest('.nnus-char-item');
      if (!item) return;
      const av = item.dataset.avatar;
      if (e.target.checked) selectedSet.add(av);
      else selectedSet.delete(av);
      item.classList.toggle('checked', e.target.checked);
      saveBtn.textContent = `💾 保存角色绑定（已选 ${selectedSet.size} 个）`;
    });

    modal.footer.querySelector('#nnus-bc-cancel').addEventListener('click', modal.close);
    saveBtn.addEventListener('click', () => {
      const pu = getPowerUser();
      if (!pu) return;
      const allowMulti = Boolean(pu.persona_allow_multiuser_connections);
      const conflicts = Array.from(selectedSet).filter(av => (otherBindings.get(av) || []).length > 0);

      const commitSave = (removeFromOthers) => {
        if (removeFromOthers && conflicts.length) {
          for (const av of conflicts) {
            const list = otherBindings.get(av) || [];
            for (const other of list) {
              const od = pu.persona_descriptions && pu.persona_descriptions[other.key];
              if (od && Array.isArray(od.connections)) {
                od.connections = od.connections.filter(c => !(c && c.type === 'character' && c.id === av));
              }
            }
          }
        }
        // 保留原有非 character 连接（如 group）
        const nonCharConns = (target.connections || []).filter(c => c && c.type !== 'character');
        const nextCharConns = Array.from(selectedSet).map(id => ({ type: 'character', id }));
        updatePersonaSilently(personaKey, { connections: [...nonCharConns, ...nextCharConns] }, false);
        showToast(`已保存 ${selectedSet.size} 个角色绑定（未切换当前自设）`, 'success');
        if (typeof onSaved === 'function') onSaved();
        renderMainPanel();
        modal.close();
      };

      if (!allowMulti && conflicts.length) {
        const cm = createSubModal({
          title: '⚠️ 发现已绑定其他自设的角色',
          bodyHtml: `<div style="font-size:13.5px;line-height:1.6;">有 <b>${conflicts.length}</b> 个角色已绑定了其他自设，且酒馆未开启「单角色多绑」。你想如何处理？</div>`,
          footerHtml: `
            <button type="button" class="nnus-btn" id="nnus-cf-keep">保留两边绑定</button>
            <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-cf-move">改绑到当前自设（推荐）</button>
          `
        });
        cm.footer.querySelector('#nnus-cf-keep').addEventListener('click', () => { cm.close(); commitSave(false); });
        cm.footer.querySelector('#nnus-cf-move').addEventListener('click', () => { cm.close(); commitSave(true); });
      } else {
        commitSave(false);
      }
    });
  }

  // =========================================================================
  // 12. AI 定制魔改弹窗（流式输出 + 红绿 Diff + 追改 + 覆盖或存为新变体）
  // =========================================================================
  function openMagicModal(baseItem = null) {
    const allPersonas = getPersonasList();
    const apis = getSharedApis();
    const curChar = getCurrentCharacter();
    const effApi = getEffectiveApi();
    let selectedApiId = effApi ? effApi.id : '';

    let abortCtrl = null;
    let currentOutput = '';
    let prevOutput = '';
    let showDiff = false;

    const presets = [
      { label: '🎓 改校园身份', prompt: '保留我的核心性格，将身份和背景改编为现代校园学生设定。' },
      { label: '🏮 改古风身份', prompt: '保留我的核心性格，将身份和日常背景改编为古风世界观。' },
      { label: '⚔️ 改西幻身份', prompt: '保留我的核心性格，将身份与背景改编为西方奇幻世界观。' },
      { label: '💞 贴合当前Char关系', prompt: '结合当前角色的背景与设定，为我设计自然贴合的初始身份与相识契机。' },
      { label: '✂️ 精简省Token', prompt: '保留所有核心设定点，压缩冗余修饰词，精简篇幅以节省 Token。' },
      { label: '🌿 换大白话去八股', prompt: '去掉文绉绉的套话和书面腔，改写成自然、接地气的大白话自设描述。' }
    ];

    const bodyHtml = `
      <div class="nnus-form-group">
        <div class="nnus-label"><span>1. 底板自设</span></div>
        <select id="nnus-mg-base" class="nnus-select">
          <option value="">（空白新建底板）</option>
          ${allPersonas.map(p => `<option value="${escHtml(p.key)}" ${baseItem && p.key === baseItem.key ? 'selected' : ''}>${escHtml(p.name)}${p.title ? ` · ${escHtml(p.title)}` : ''}</option>`).join('')}
        </select>
      </div>

      <div class="nnus-form-group">
        <div class="nnus-label">
          <span>🔌 副 API 通道（点选切换）</span>
          <span style="font-weight:400;">${apis.length ? `共 ${apis.length} 个` : '未配置（请先在共享 API 池添加）'}</span>
        </div>
        ${apis.length ? `
          <div class="nnus-pick-grid" id="nnus-mg-api-grid">
            ${apis.map(a => `
              <button type="button" class="nnus-pick-card ${a.id === selectedApiId ? 'active' : ''}" data-api-id="${escHtml(a.id)}">
                <div class="nnus-pick-title"><span>${escHtml(a.name)}</span><span>${a.id === selectedApiId ? '✓' : ''}</span></div>
                <div class="nnus-pick-sub">${escHtml(a.model || '默认模型')}</div>
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <label class="nnus-row" style="font-size:13px;cursor:pointer;">
        <input id="nnus-mg-refchar" type="checkbox" ${curChar ? 'checked' : 'disabled'}>
        <span>2. ${curChar ? `参考当前角色「${escHtml(curChar.name)}」设定` : '当前未打开角色卡（不参考角色设定）'}</span>
      </label>

      <div class="nnus-form-group">
        <div class="nnus-label"><span>3. 定制 / 魔改需求</span></div>
        <div class="nnus-chips-row" id="nnus-mg-presets">
          ${presets.map((pr, idx) => `<button type="button" class="nnus-chip" data-pidx="${idx}">${escHtml(pr.label)}</button>`).join('')}
        </div>
        <textarea id="nnus-mg-req" class="nnus-textarea" rows="3" placeholder="例如：保留我原本性格，改成他的同门师妹，刚下山历练…"></textarea>
        <div class="nnus-row">
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-mg-run">🪄 开始生成</button>
          <button type="button" class="nnus-btn nnus-btn-danger" id="nnus-mg-stop" style="display:none;">⏹ 停止</button>
          <button type="button" class="nnus-btn" id="nnus-mg-diff" style="display:none;">🔍 红绿 Diff</button>
          <button type="button" class="nnus-btn" id="nnus-mg-undo" style="display:none;">↩️ 撤回上一版</button>
        </div>
      </div>

      <div class="nnus-form-group" id="nnus-mg-result-wrap" style="display:none;">
        <div class="nnus-label">
          <span>生成结果（可直接手动微调）</span>
          <span id="nnus-mg-out-count">0 字</span>
        </div>
        <textarea id="nnus-mg-out" class="nnus-textarea" rows="7"></textarea>
        <div id="nnus-mg-diff-box" class="nnus-diff-box" style="display:none;"></div>
        <div class="nnus-row">
          <input id="nnus-mg-follow" class="nnus-input" style="flex:1;" placeholder="不满意？输入追改要求，如：再简短一点…">
          <button type="button" class="nnus-btn" id="nnus-mg-follow-btn">🪄 追改</button>
        </div>
      </div>
    `;

    const footerHtml = `
      <button type="button" class="nnus-btn" id="nnus-mg-close">关闭</button>
      <button type="button" class="nnus-btn" id="nnus-mg-overwrite" disabled>💾 覆盖原自设</button>
      <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-mg-save-new" disabled>➕ 存为新变体</button>
    `;

    const modal = createSubModal({
      title: '🪄 AI 定制魔改（不切换当前自设）',
      bodyHtml,
      footerHtml,
      onClose: () => { if (abortCtrl) abortCtrl.abort(); }
    });

    const baseSel = modal.body.querySelector('#nnus-mg-base');
    const apiGrid = modal.body.querySelector('#nnus-mg-api-grid');
    const refCharCb = modal.body.querySelector('#nnus-mg-refchar');
    const reqEl = modal.body.querySelector('#nnus-mg-req');
    const runBtn = modal.body.querySelector('#nnus-mg-run');
    const stopBtn = modal.body.querySelector('#nnus-mg-stop');
    const diffBtn = modal.body.querySelector('#nnus-mg-diff');
    const undoBtn = modal.body.querySelector('#nnus-mg-undo');
    const resWrap = modal.body.querySelector('#nnus-mg-result-wrap');
    const outEl = modal.body.querySelector('#nnus-mg-out');
    const outCount = modal.body.querySelector('#nnus-mg-out-count');
    const diffBox = modal.body.querySelector('#nnus-mg-diff-box');
    const followEl = modal.body.querySelector('#nnus-mg-follow');
    const followBtn = modal.body.querySelector('#nnus-mg-follow-btn');
    const overwriteBtn = modal.footer.querySelector('#nnus-mg-overwrite');
    const saveNewBtn = modal.footer.querySelector('#nnus-mg-save-new');

    const getBaseObj = () => allPersonas.find(p => p.key === baseSel.value) || null;

    const refreshOutState = () => {
      currentOutput = outEl.value;
      outCount.textContent = `${currentOutput.length} 字 · ~${estimateTokens(currentOutput)} tok`;
      const hasOut = Boolean(currentOutput.trim());
      overwriteBtn.disabled = !hasOut || !baseSel.value;
      saveNewBtn.disabled = !hasOut;
      if (showDiff) renderDiff();
    };

    const renderDiff = () => {
      const baseText = getBaseObj()?.description || '';
      const diffs = computeLineDiff(baseText, outEl.value || '');
      diffBox.innerHTML = diffs.map(d => {
        if (d.type === 'add') return `<div class="nnus-diff-line nnus-diff-add">+ ${escHtml(d.text)}</div>`;
        if (d.type === 'del') return `<div class="nnus-diff-line nnus-diff-del">- ${escHtml(d.text)}</div>`;
        return `<div class="nnus-diff-line">  ${escHtml(d.text)}</div>`;
      }).join('');
    };

    outEl.addEventListener('input', refreshOutState);
    baseSel.addEventListener('change', refreshOutState);
    if (apiGrid) {
      apiGrid.addEventListener('click', (e) => {
        const card = e.target.closest('[data-api-id]');
        if (!card) return;
        selectedApiId = card.dataset.apiId;
        store.selectedApiId = selectedApiId;
        saveStore();
        apiGrid.querySelectorAll('[data-api-id]').forEach(el => {
          const isAct = el.dataset.apiId === selectedApiId;
          el.classList.toggle('active', isAct);
          const tick = el.querySelector('.nnus-pick-title span:last-child');
          if (tick) tick.textContent = isAct ? '✓' : '';
        });
      });
    }

    modal.body.querySelector('#nnus-mg-presets').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-pidx]');
      if (!chip) return;
      const pr = presets[Number(chip.dataset.pidx)];
      if (!pr) return;
      reqEl.value = reqEl.value.trim() ? `${reqEl.value.trim()}\n${pr.prompt}` : pr.prompt;
      reqEl.focus();
    });

    async function runGenerate(isFollowUp = false) {
      const activeApis = getSharedApis();
      const api = activeApis.find(a => a.id === selectedApiId) || getEffectiveApi();
      if (!api) {
        showToast('未检测到共享副 API，请先配置 ning_shared_apis_v1', 'warn', 3200);
        return;
      }
      const userReq = isFollowUp ? followEl.value.trim() : reqEl.value.trim();
      if (!userReq) {
        showToast(isFollowUp ? '请输入追改要求' : '请先输入或点选魔改需求', 'warn');
        return;
      }

      const baseObj = getBaseObj();
      const parts = [];
      if (isFollowUp && outEl.value.trim()) {
        parts.push(`【当前待修改版本】\n${outEl.value.trim()}`);
      } else if (baseObj && baseObj.description.trim()) {
        parts.push(`【原底板自设（${baseObj.name}）】\n${baseObj.description.trim()}`);
      } else {
        parts.push('【原底板自设】无（请从零为女性用户定制）');
      }

      if (refCharCb.checked && curChar) {
        const charBrief = [
          `角色名：${curChar.name || ''}`,
          curChar.description ? `角色描述：${String(curChar.description).slice(0, 1400)}` : '',
          curChar.personality ? `性格：${String(curChar.personality).slice(0, 500)}` : '',
          curChar.scenario ? `场景：${String(curChar.scenario).slice(0, 500)}` : ''
        ].filter(Boolean).join('\n');
        parts.push(`【参考当前 {{char}} 设定】\n${charBrief}`);
      }

      parts.push(`【本次${isFollowUp ? '追改' : '定制'}需求】\n${userReq}`);

      prevOutput = outEl.value;
      if (prevOutput) undoBtn.style.display = 'inline-flex';
      resWrap.style.display = 'flex';
      outEl.value = '';
      refreshOutState();

      abortCtrl = new AbortController();
      runBtn.disabled = true;
      followBtn.disabled = true;
      stopBtn.style.display = 'inline-flex';

      try {
        await streamMagicGenerate({
          api,
          messages: [
            { role: 'system', content: buildMagicSystemPrompt() },
            { role: 'user', content: parts.join('\n\n') }
          ],
          signal: abortCtrl.signal,
          onChunk: (_delta, full) => {
            outEl.value = full;
            refreshOutState();
          }
        });
        diffBtn.style.display = 'inline-flex';
        if (isFollowUp) followEl.value = '';
        showToast('生成完成', 'success');
      } catch (e) {
        if (e.name === 'AbortError') showToast('已停止生成', 'info');
        else showToast(`生成失败：${e.message || e}`, 'error', 3600);
      } finally {
        abortCtrl = null;
        runBtn.disabled = false;
        followBtn.disabled = false;
        stopBtn.style.display = 'none';
      }
    }

    runBtn.addEventListener('click', () => runGenerate(false));
    followBtn.addEventListener('click', () => runGenerate(true));
    stopBtn.addEventListener('click', () => { if (abortCtrl) abortCtrl.abort(); });

    diffBtn.addEventListener('click', () => {
      showDiff = !showDiff;
      diffBox.style.display = showDiff ? 'block' : 'none';
      diffBtn.classList.toggle('nnus-btn-primary', showDiff);
      if (showDiff) renderDiff();
    });

    undoBtn.addEventListener('click', () => {
      if (!prevOutput) return;
      const tmp = outEl.value;
      outEl.value = prevOutput;
      prevOutput = tmp;
      refreshOutState();
      showToast('已撤回到上一版', 'info');
    });

    // 覆盖原自设（写回前自动备份快照，绝不切换当前自设）
    overwriteBtn.addEventListener('click', () => {
      const baseObj = getBaseObj();
      if (!baseObj || !outEl.value.trim()) return;
      updatePersonaSilently(baseObj.key, { description: outEl.value }, true);
      showToast(`已覆盖「${baseObj.name}」（原版已自动快照备份，未切换当前自设）`, 'success');
      renderMainPanel();
      modal.close();
    });

    // 存为新变体
    saveNewBtn.addEventListener('click', () => {
      const baseObj = getBaseObj();
      const sm = createSubModal({
        title: '➕ 存为新变体自设',
        bodyHtml: `
          <div class="nnus-form-group">
            <div class="nnus-label">新自设名称</div>
            <input id="nnus-nv-name" class="nnus-input" value="${escHtml(baseObj ? baseObj.name : '新自设')}">
          </div>
          <div class="nnus-form-group">
            <div class="nnus-label">ST 备注（推荐填写以区分变体）</div>
            <input id="nnus-nv-title" class="nnus-input" placeholder="例如：[古风版] / [校园版]">
          </div>
          <label class="nnus-row" style="font-size:13px;cursor:pointer;">
            <input id="nnus-nv-switch" type="checkbox">
            <span>保存后立即切换为当前自设（默认不勾选）</span>
          </label>
        `,
        footerHtml: `
          <button type="button" class="nnus-btn" id="nnus-nv-cancel">取消</button>
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-nv-ok">💾 确认创建</button>
        `
      });
      sm.footer.querySelector('#nnus-nv-cancel').addEventListener('click', sm.close);
      sm.footer.querySelector('#nnus-nv-ok').addEventListener('click', async () => {
        const nName = sm.body.querySelector('#nnus-nv-name').value.trim();
        if (!nName) return showToast('请填写名称', 'warn');
        const nTitle = sm.body.querySelector('#nnus-nv-title').value.trim();
        const sw = sm.body.querySelector('#nnus-nv-switch').checked;
        try {
          await createPersonaRecord({
            name: nName,
            title: nTitle,
            description: outEl.value,
            lorebook: baseObj ? baseObj.lorebook : '',
            switchAfter: sw
          });
          showToast(`已存为新变体「${nName}」`, 'success');
          renderMainPanel();
          sm.close();
          modal.close();
        } catch (e) {
          showToast(`创建失败：${e.message || e}`, 'error');
        }
      });
    });

    modal.footer.querySelector('#nnus-mg-close').addEventListener('click', modal.close);
  }

  // =========================================================================
  // 13. 标签管理、单卡打标签、更新日志、设置页（0-Key 导出 + 回收站 + 共享字体 + API测试）
  // =========================================================================
  function openTagAssignModal(item) {
    const selected = new Set(item.tags || []);
    const modal = createSubModal({
      title: `🏷️ 为「${item.name}」打标签`,
      bodyHtml: `
        <div class="nnus-badges" id="nnus-ta-list">
          ${store.tags.map(t => `<button type="button" class="nnus-chip ${selected.has(t) ? 'active' : ''}" data-tag="${escHtml(t)}">#${escHtml(t)}</button>`).join('')}
        </div>
        <div class="nnus-row" style="margin-top:8px;">
          <input id="nnus-ta-new" class="nnus-input" style="flex:1;" placeholder="新增自定义标签…">
          <button type="button" class="nnus-btn" id="nnus-ta-add">➕ 添加</button>
        </div>
      `,
      footerHtml: `
        <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-ta-save">✓ 完成</button>
      `
    });
    const listEl = modal.body.querySelector('#nnus-ta-list');
    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tag]');
      if (!btn) return;
      const t = btn.dataset.tag;
      if (selected.has(t)) selected.delete(t);
      else selected.add(t);
      btn.classList.toggle('active', selected.has(t));
    });
    modal.body.querySelector('#nnus-ta-add').addEventListener('click', () => {
      const val = modal.body.querySelector('#nnus-ta-new').value.trim();
      if (!val) return;
      if (!store.tags.includes(val)) store.tags.push(val);
      selected.add(val);
      saveStore();
      const b = DOC.createElement('button');
      b.type = 'button';
      b.className = 'nnus-chip active';
      b.dataset.tag = val;
      b.textContent = `#${val}`;
      listEl.appendChild(b);
      modal.body.querySelector('#nnus-ta-new').value = '';
    });
    modal.footer.querySelector('#nnus-ta-save').addEventListener('click', () => {
      store.personaTags[item.key] = Array.from(selected);
      saveStore();
      renderMainPanel();
      modal.close();
    });
  }

  function openManageTagsModal() {
    const modal = createSubModal({
      title: '🏷️ 管理自定义标签',
      bodyHtml: `
        <div class="nnus-row">
          <input id="nnus-mt-new" class="nnus-input" style="flex:1;" placeholder="输入新标签名…">
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-mt-add">➕ 新增</button>
        </div>
        <div id="nnus-mt-list" style="display:flex;flex-direction:column;gap:6px;"></div>
      `
    });
    const listEl = modal.body.querySelector('#nnus-mt-list');
    const render = () => {
      listEl.innerHTML = store.tags.map(t => `
        <div class="nnus-card" style="flex-direction:row;align-items:center;justify-content:space-between;padding:8px 10px;">
          <span>#${escHtml(t)}</span>
          <button type="button" class="nnus-btn nnus-btn-danger" data-deltag="${escHtml(t)}" style="padding:3px 8px;font-size:12px;">删除</button>
        </div>
      `).join('');
    };
    render();
    modal.body.querySelector('#nnus-mt-add').addEventListener('click', () => {
      const val = modal.body.querySelector('#nnus-mt-new').value.trim();
      if (!val || store.tags.includes(val)) return;
      store.tags.push(val);
      saveStore();
      modal.body.querySelector('#nnus-mt-new').value = '';
      render();
      renderMainPanel();
    });
    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-deltag]');
      if (!btn) return;
      const t = btn.dataset.deltag;
      store.tags = store.tags.filter(x => x !== t);
      for (const k of Object.keys(store.personaTags)) {
        store.personaTags[k] = (store.personaTags[k] || []).filter(x => x !== t);
      }
      if (uiState.filter === `tag:${t}`) uiState.filter = 'all';
      saveStore();
      render();
      renderMainPanel();
    });
  }

  function openChangelogModal() {
    createSubModal({
      title: `🪪 宁宁自设管家 更新日志 (v${VERSION})`,
      bodyHtml: CHANGELOG.map(c => `
        <div class="nnus-card">
          <div style="font-weight:700;font-size:14px;">v${escHtml(c.version)} <span style="font-weight:400;font-size:12px;color:var(--nnus-text-sub);">${escHtml(c.date)}</span></div>
          <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.65;color:var(--nnus-text-sub);">
            ${c.items.map(i => `<li>${escHtml(i)}</li>`).join('')}
          </ul>
        </div>
      `).join('')
    });
  }

  async function openSettingsModal() {
    const apis = getSharedApis();
    let fonts = await listSharedFonts();
    const effApi = getEffectiveApi();
    let currentApiId = effApi ? effApi.id : '';
    const activeOp = getActiveGlassOpacity();
    const themeLabel = store.theme === 'glass-light' ? '日间' : '夜间';

    const renderFontChipsHtml = (list) => {
      const items = [
        { key: '', label: '系统默认' },
        ...list.map(f => ({ key: f.id, name: f.name, label: f.displayName || f.name }))
      ];
      return items.map(it => {
        const isAct = (!store.fontName && !it.key) || (store.fontName && (store.fontName === it.key || (it.name && store.fontName === it.name)));
        return `<button type="button" class="nnus-chip ${isAct ? 'active' : ''}" data-font-key="${escHtml(it.key)}">${isAct ? '✓ ' : ''}${escHtml(it.label)}</button>`;
      }).join('');
    };

    const bodyHtml = `
      <div class="nnus-card">
        <div style="font-weight:700;font-size:14px;">🫧 视觉与毛玻璃（当前：${themeLabel}模式）</div>
        <div class="nnus-form-group">
          <div class="nnus-label"><span>${themeLabel}毛玻璃不透明度</span><span id="nnus-set-op-val">${Math.round(activeOp * 100)}%</span></div>
          <input id="nnus-set-op" type="range" min="0.15" max="0.92" step="0.01" value="${activeOp}">
        </div>
        <div class="nnus-form-group">
          <div class="nnus-label"><span>毛玻璃模糊度</span><span id="nnus-set-bl-val">${store.glassBlur}px</span></div>
          <input id="nnus-set-bl" type="range" min="4" max="32" step="1" value="${store.glassBlur}">
        </div>
        <div class="nnus-form-group">
          <div class="nnus-label"><span>🔠 正文字号缩放</span><span id="nnus-set-fs-val">${store.fontSize}px</span></div>
          <input id="nnus-set-fs" type="range" min="12" max="18" step="1" value="${store.fontSize}">
        </div>
        <div class="nnus-form-group">
          <div class="nnus-label">
            <span>🔤 本插件独立字体（共享库）</span>
            <label class="nnus-btn" style="padding:3px 9px;font-size:12px;cursor:pointer;">
              📥 导入本地字体
              <input id="nnus-set-font-import" type="file" accept=".ttf,.otf,.woff2,.woff,.ttc" style="display:none;">
            </label>
          </div>
          <div class="nnus-badges" id="nnus-set-font-list">${renderFontChipsHtml(fonts)}</div>
        </div>
        <label class="nnus-row" style="font-size:13px;cursor:pointer;">
          <input id="nnus-set-hidefab" type="checkbox" ${store.hideFab ? 'checked' : ''}>
          <span>隐藏独立悬浮球（仅保留扩展菜单入口）</span>
        </label>
        <label class="nnus-row" style="font-size:13px;cursor:pointer;">
          <input id="nnus-set-ghost" type="checkbox" ${store.showGhost ? 'checked' : ''}>
          <span>在「全部」列表中也显示幽灵自设</span>
        </label>
      </div>

      <div class="nnus-card">
        <div class="nnus-row" style="justify-content:space-between;">
          <div style="font-weight:700;font-size:14px;">🔌 共享副 API 池（一键点选）</div>
          ${apis.length ? `<button type="button" class="nnus-btn nnus-btn-primary" id="nnus-set-testapi" style="padding:4px 10px;font-size:12px;">测试当前通道</button>` : ''}
        </div>
        <div style="font-size:12px;color:var(--nnus-text-sub);">自动读取 <code>ning_shared_apis_v1</code>，点一下立即切换，无需重填 Key。</div>
        ${apis.length ? `
          <div class="nnus-pick-grid" id="nnus-set-api-grid">
            ${apis.map(a => `
              <button type="button" class="nnus-pick-card ${a.id === currentApiId ? 'active' : ''}" data-api-id="${escHtml(a.id)}">
                <div class="nnus-pick-title"><span>${escHtml(a.name)}</span><span>${a.id === currentApiId ? '✓' : ''}</span></div>
                <div class="nnus-pick-sub">${escHtml(a.model || '默认模型')}</div>
              </button>
            `).join('')}
          </div>
        ` : `<div style="font-size:12.5px;color:var(--nnus-warn);">当前未检测到共享副 API 通道</div>`}
      </div>

      <div class="nnus-card">
        <div style="font-weight:700;font-size:14px;">🛡️ 隐私备份与本地回收站</div>
        <div class="nnus-row">
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-set-export">📤 导出配置 (0-Key)</button>
          <label class="nnus-btn" style="cursor:pointer;">
            📥 导入配置
            <input id="nnus-set-import" type="file" accept="application/json,.json" style="display:none;">
          </label>
          <button type="button" class="nnus-btn" id="nnus-set-trash">🗑️ 回收站 (${store.trash.length}/15)</button>
        </div>
      </div>
    `;

    const modal = createSubModal({ title: '⚙️ 宁宁自设管家设置', bodyHtml });

    const opEl = modal.body.querySelector('#nnus-set-op');
    const blEl = modal.body.querySelector('#nnus-set-bl');
    const fsEl = modal.body.querySelector('#nnus-set-fs');
    opEl.addEventListener('input', () => {
      setActiveGlassOpacity(opEl.value);
      modal.body.querySelector('#nnus-set-op-val').textContent = `${Math.round(getActiveGlassOpacity() * 100)}%`;
      applyThemeVars();
      saveStore();
    });
    blEl.addEventListener('input', () => {
      store.glassBlur = Number(blEl.value);
      modal.body.querySelector('#nnus-set-bl-val').textContent = `${store.glassBlur}px`;
      applyThemeVars();
      saveStore();
    });
    fsEl.addEventListener('input', () => {
      store.fontSize = Math.max(12, Math.min(18, Number(fsEl.value) || 14));
      modal.body.querySelector('#nnus-set-fs-val').textContent = `${store.fontSize}px`;
      applyThemeVars();
      saveStore();
    });

    // 字体点选切换
    const fontListEl = modal.body.querySelector('#nnus-set-font-list');
    fontListEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-font-key]');
      if (!btn) return;
      store.fontName = btn.dataset.fontKey || '';
      saveStore();
      await applySharedFont(store.fontName);
      fontListEl.innerHTML = renderFontChipsHtml(fonts);
      showToast(store.fontName ? '已切换本插件字体' : '已恢复系统默认字体', 'success');
    });

    // 导入本地字体写入共享库并立即应用
    modal.body.querySelector('#nnus-set-font-import').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        showToast('正在导入字体…', 'info');
        const rec = await importLocalFontFile(file);
        fonts = await listSharedFonts();
        store.fontName = rec.id;
        saveStore();
        await applySharedFont(rec.id);
        fontListEl.innerHTML = renderFontChipsHtml(fonts);
        showToast(`已导入并应用字体「${rec.displayName}」`, 'success');
      } catch (err) {
        showToast(`导入字体失败：${err.message || err}`, 'error', 3600);
      } finally {
        e.target.value = '';
      }
    });

    modal.body.querySelector('#nnus-set-hidefab').addEventListener('change', (e) => {
      store.hideFab = e.target.checked;
      saveStore();
      applyThemeVars();
    });

    modal.body.querySelector('#nnus-set-ghost').addEventListener('change', (e) => {
      store.showGhost = e.target.checked;
      saveStore();
      renderMainPanel();
    });

    // 副 API 点选卡片切换
    const apiGrid = modal.body.querySelector('#nnus-set-api-grid');
    const testBtn = modal.body.querySelector('#nnus-set-testapi');
    if (apiGrid) {
      apiGrid.addEventListener('click', (e) => {
        const card = e.target.closest('[data-api-id]');
        if (!card) return;
        currentApiId = card.dataset.apiId;
        store.selectedApiId = currentApiId;
        saveStore();
        apiGrid.querySelectorAll('[data-api-id]').forEach(el => {
          const isAct = el.dataset.apiId === currentApiId;
          el.classList.toggle('active', isAct);
          const tick = el.querySelector('.nnus-pick-title span:last-child');
          if (tick) tick.textContent = isAct ? '✓' : '';
        });
        const picked = apis.find(a => a.id === currentApiId);
        if (picked) showToast(`已切换副 API：${picked.name}`, 'success');
      });
    }
    if (testBtn) {
      testBtn.addEventListener('click', async () => {
        const api = apis.find(a => a.id === currentApiId) || getEffectiveApi();
        if (!api) return;
        testBtn.disabled = true;
        testBtn.textContent = '测试中…';
        try {
          let reply = '';
          await streamMagicGenerate({
            api,
            messages: [{ role: 'user', content: '回复 OK 两字即可' }],
            onChunk: (_d, f) => { reply = f; }
          });
          showToast(`通道「${api.name}」连通成功：${reply.slice(0, 20) || 'OK'}`, 'success');
        } catch (e) {
          showToast(`测试失败：${e.message || e}`, 'error', 3600);
        } finally {
          testBtn.disabled = false;
          testBtn.textContent = '测试当前通道';
        }
      });
    }

    // 0-Key 安全导出（导出前隐私弹窗提醒）
    modal.body.querySelector('#nnus-set-export').addEventListener('click', () => {
      const warnModal = createSubModal({
        title: '🔒 0-Key 安全导出提醒',
        bodyHtml: `
          <div style="font-size:13.5px;line-height:1.65;">
            导出文件已强制剥离所有 API Key 与 Token（<b>100% 0-Key</b>），仅包含你的标签、置顶、界面设置与回收站文本。<br><br>
            ⚠️ 回收站与标签中可能含个人偏好信息，请妥善保管导出的 JSON 文件，不要随意转发给他人。
          </div>
        `,
        footerHtml: `
          <button type="button" class="nnus-btn" id="nnus-ex-cancel">取消</button>
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-ex-ok">确认下载</button>
        `
      });
      warnModal.footer.querySelector('#nnus-ex-cancel').addEventListener('click', warnModal.close);
      warnModal.footer.querySelector('#nnus-ex-ok').addEventListener('click', () => {
        const payload = stripSensitiveKeys({
          _plugin: 'ninguser',
          _version: VERSION,
          _exportedAt: new Date().toISOString(),
          store: { ...store, snapshots: {} }
        });
        const blob = new HOST_BLOB([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = HOST_URL.createObjectURL(blob);
        const a = DOC.createElement('a');
        a.href = url;
        a.download = `ninguser-config-v${VERSION}.json`;
        a.click();
        setTimeout(() => HOST_URL.revokeObjectURL(url), 3000);
        showToast('已导出 0-Key 配置文件', 'success');
        warnModal.close();
      });
    });

    // 导入配置
    modal.body.querySelector('#nnus-set-import').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const incoming = stripSensitiveKeys(data.store || data);
        if (!incoming || typeof incoming !== 'object') throw new Error('格式无效');
        store = {
          ...getDefaultStore(),
          ...store,
          ...incoming,
          trash: Array.isArray(incoming.trash) ? incoming.trash.slice(0, 15) : store.trash
        };
        saveStore();
        applyThemeVars();
        renderMainPanel();
        showToast('配置导入成功', 'success');
        modal.close();
      } catch (err) {
        showToast(`导入失败：${err.message || err}`, 'error');
      }
    });

    // 回收站
    modal.body.querySelector('#nnus-set-trash').addEventListener('click', () => {
      const tm = createSubModal({
        title: `🗑️ 本地回收站（${store.trash.length}/15）`,
        bodyHtml: store.trash.length
          ? store.trash.map((t, idx) => `
              <div class="nnus-card" data-tidx="${idx}">
                <div class="nnus-row" style="justify-content:space-between;">
                  <b>${escHtml(t.name)}${t.title ? ` · ${escHtml(t.title)}` : ''}</b>
                  <span style="font-size:11.5px;color:var(--nnus-text-sub);">${escHtml(formatTime(t.deletedAt))}</span>
                </div>
                <div class="nnus-preview">${escHtml(t.description || '（无正文）')}</div>
                <div class="nnus-row">
                  <button type="button" class="nnus-btn nnus-btn-primary" data-restore="${idx}">♻️ 一键恢复</button>
                  <button type="button" class="nnus-btn nnus-btn-danger" data-drop="${idx}">彻底删除</button>
                </div>
              </div>
            `).join('')
          : `<div class="nnus-empty">回收站空空如也</div>`,
        footerHtml: store.trash.length ? `<button type="button" class="nnus-btn nnus-btn-danger" id="nnus-tr-clear">清空回收站</button>` : ''
      });

      tm.body.addEventListener('click', async (e) => {
        const rBtn = e.target.closest('[data-restore]');
        if (rBtn) {
          const idx = Number(rBtn.dataset.restore);
          const entry = store.trash[idx];
          if (!entry) return;
          rBtn.disabled = true;
          try {
            await createPersonaRecord({
              name: entry.name,
              title: entry.title,
              description: entry.description,
              lorebook: entry.lorebook,
              position: entry.position,
              depth: entry.depth,
              role: entry.role,
              switchAfter: false
            });
            store.trash.splice(idx, 1);
            saveStore();
            renderMainPanel();
            showToast(`已恢复自设「${entry.name}」`, 'success');
            tm.close();
          } catch (err) {
            showToast(`恢复失败：${err.message || err}`, 'error');
            rBtn.disabled = false;
          }
          return;
        }
        const dBtn = e.target.closest('[data-drop]');
        if (dBtn) {
          store.trash.splice(Number(dBtn.dataset.drop), 1);
          saveStore();
          tm.close();
          showToast('已彻底清除该条记录', 'info');
        }
      });

      const clearBtn = tm.footer && tm.footer.querySelector('#nnus-tr-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          store.trash = [];
          saveStore();
          tm.close();
          showToast('回收站已清空', 'info');
        });
      }
    });
  }

  // =========================================================================
  // 14. 构建主面板 DOM 与事件委托
  // =========================================================================
  function openMainPanel() {
    if (!rootEl) buildMainPanel();
    rootEl.classList.remove('nnus-hidden');
    applyThemeVars();
    renderMainPanel();
  }

  function closeMainPanel() {
    if (rootEl) rootEl.classList.add('nnus-hidden');
  }

  function buildMainPanel() {
    const old = DOC.getElementById('nnus-root');
    if (old) old.remove();

    rootEl = DOC.createElement('div');
    rootEl.id = 'nnus-root';
    rootEl.className = 'nnus-hidden';
    rootEl.innerHTML = `
      <div class="nnus-panel">
        <div class="nnus-header">
          <div class="nnus-header-left">
            <span class="nnus-title">🪪 宁宁自设管家</span>
            <button type="button" class="nnus-ver-btn" id="nnus-ver-btn">v${VERSION}</button>
          </div>
          <div class="nnus-header-actions">
            <button type="button" class="nnus-icon-btn" id="nnus-theme-toggle" title="切换夜间/日间毛玻璃">🌙</button>
            <button type="button" class="nnus-icon-btn" id="nnus-settings-btn" title="设置">⚙️</button>
            <button type="button" class="nnus-icon-btn" id="nnus-close-btn" title="关闭">✕</button>
          </div>
        </div>

        <div class="nnus-status-bar">
          <div class="nnus-status-info" id="nnus-status-info">当前：读取中…</div>
          <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-create-btn">➕ 新建自设</button>
        </div>

        <div class="nnus-toolbar">
          <input id="nnus-search-input" class="nnus-input" placeholder="🔍 搜索自设名、备注、正文、绑定世界书…">
          <div class="nnus-chips-row" id="nnus-chips-row"></div>
        </div>

        <div class="nnus-body" id="nnus-list"></div>
      </div>
    `;

    getMountRoot().appendChild(rootEl);
    onCleanup(() => { try { rootEl.remove(); } catch {} });

    // 点击遮罩空白处关闭
    rootEl.addEventListener('click', (e) => {
      if (e.target === rootEl) closeMainPanel();
    });

    rootEl.querySelector('#nnus-close-btn').addEventListener('click', closeMainPanel);
    rootEl.querySelector('#nnus-ver-btn').addEventListener('click', openChangelogModal);
    rootEl.querySelector('#nnus-settings-btn').addEventListener('click', openSettingsModal);
    rootEl.querySelector('#nnus-create-btn').addEventListener('click', () => openPersonaEditor(null));

    rootEl.querySelector('#nnus-theme-toggle').addEventListener('click', () => {
      store.theme = store.theme === 'glass-dark' ? 'glass-light' : 'glass-dark';
      saveStore();
      applyThemeVars();
    });

    rootEl.querySelector('#nnus-search-input').addEventListener('input', (e) => {
      uiState.search = e.target.value;
      renderMainPanel();
    });

    rootEl.querySelector('#nnus-chips-row').addEventListener('click', (e) => {
      if (e.target.id === 'nnus-manage-tags-btn') {
        openManageTagsModal();
        return;
      }
      const chip = e.target.closest('[data-filter]');
      if (!chip) return;
      uiState.filter = chip.dataset.filter;
      renderMainPanel();
    });

    // 卡片内操作委托（严格落实：除明确点 switch / lock / default 外，绝不切换当前自设）
    rootEl.querySelector('#nnus-list').addEventListener('click', async (e) => {
      if (e.target.closest('#nnus-clean-ghosts-btn')) {
        const ghosts = getPersonasList().filter(p => p.isGhost);
        const removable = ghosts.filter(p => !p.isProtected);
        const protectedCount = ghosts.length - removable.length;
        if (!removable.length) {
          showToast('没有可清理的幽灵自设', 'info');
          return;
        }
        const cm = createSubModal({
          title: '🧹 确认一键清理幽灵自设',
          bodyHtml: `<div style="font-size:13.5px;line-height:1.65;">即将永久删除 <b>${removable.length}</b> 个无正文、无备注、无绑定的幽灵残影自设。${protectedCount ? `<br><span style="color:var(--nnus-success);">✓ 已自动跳过 ${protectedCount} 个当前正在使用 / 本聊锁定 / 默认的自设。</span>` : ''}</div>`,
          footerHtml: `
            <button type="button" class="nnus-btn" id="nnus-cg-cancel">取消</button>
            <button type="button" class="nnus-btn nnus-btn-danger" id="nnus-cg-ok">确认清理 (${removable.length})</button>
          `
        });
        cm.footer.querySelector('#nnus-cg-cancel').addEventListener('click', cm.close);
        cm.footer.querySelector('#nnus-cg-ok').addEventListener('click', async () => {
          cm.close();
          await batchCleanGhosts();
          renderMainPanel();
        });
        return;
      }
      const actEl = e.target.closest('[data-act]');
      if (!actEl) return;
      const card = actEl.closest('.nnus-card');
      if (!card) return;
      const key = card.dataset.key;
      const item = getPersonasList().find(p => p.key === key);
      if (!item) return;

      const act = actEl.dataset.act;
      if (act === 'edit') {
        openPersonaEditor(item);
      } else if (act === 'switch') {
        await switchCurrentPersona(item.key, false);
        renderMainPanel();
      } else if (act === 'magic') {
        openMagicModal(item);
      } else if (act === 'more') {
        uiState.expandedMoreKey = uiState.expandedMoreKey === key ? '' : key;
        renderMainPanel();
      } else if (act === 'lock') {
        toggleChatLockPersona(item.key);
        renderMainPanel();
      } else if (act === 'default') {
        toggleDefaultPersona(item.key);
        renderMainPanel();
      } else if (act === 'bindchars') {
        openBatchBindCharsModal(item.key);
      } else if (act === 'clone') {
        const cm = createSubModal({
          title: `🧬 克隆变体：${item.name}`,
          bodyHtml: `
            <div class="nnus-form-group">
              <div class="nnus-label">新自设名称</div>
              <input id="nnus-cl-name" class="nnus-input" value="${escHtml(item.name)}">
            </div>
            <div class="nnus-form-group">
              <div class="nnus-label">新 ST 备注</div>
              <input id="nnus-cl-title" class="nnus-input" value="${escHtml(item.title ? `${item.title} 变体` : '变体')}">
            </div>
          `,
          footerHtml: `
            <button type="button" class="nnus-btn" id="nnus-cl-cancel">取消</button>
            <button type="button" class="nnus-btn nnus-btn-primary" id="nnus-cl-ok">🧬 创建克隆</button>
          `
        });
        cm.footer.querySelector('#nnus-cl-cancel').addEventListener('click', cm.close);
        cm.footer.querySelector('#nnus-cl-ok').addEventListener('click', async () => {
          const okBtn = cm.footer.querySelector('#nnus-cl-ok');
          const nName = cm.body.querySelector('#nnus-cl-name').value.trim() || item.name;
          const nTitle = cm.body.querySelector('#nnus-cl-title').value.trim();
          okBtn.disabled = true;
          try {
            let avatarFile = null;
            try {
              const avResp = await HOST_FETCH(getAvatarUrl(item.key));
              if (avResp && avResp.ok) {
                const avBlob = await avResp.blob();
                if (avBlob && avBlob.size > 0 && (!avBlob.type || avBlob.type.startsWith('image/'))) {
                  avatarFile = avBlob;
                }
              }
            } catch {}
            await createPersonaRecord({
              name: nName,
              title: nTitle,
              description: item.description,
              lorebook: item.lorebook,
              position: item.position,
              depth: item.depth,
              role: item.role,
              avatarFile,
              switchAfter: false
            });
            showToast(`已克隆变体「${nName}」（未切换当前自设）`, 'success');
            renderMainPanel();
            cm.close();
          } catch (err) {
            showToast(`克隆失败：${err.message || err}`, 'error');
            okBtn.disabled = false;
          }
        });
      } else if (act === 'pin') {
        if (store.pinned.includes(key)) store.pinned = store.pinned.filter(k => k !== key);
        else store.pinned.push(key);
        saveStore();
        renderMainPanel();
      } else if (act === 'tags') {
        openTagAssignModal(item);
      } else if (act === 'delete') {
        const dm = createSubModal({
          title: '🗑️ 确认删除自设',
          bodyHtml: `<div style="font-size:13.5px;line-height:1.6;">确定要删除自设 <b>「${escHtml(item.name)}」</b> 吗？<br><span style="color:var(--nnus-text-sub);">删除前会自动将正文备份到设置页回收站，可随时一键恢复。</span></div>`,
          footerHtml: `
            <button type="button" class="nnus-btn" id="nnus-del-cancel">取消</button>
            <button type="button" class="nnus-btn nnus-btn-danger" id="nnus-del-ok">确认删除</button>
          `
        });
        dm.footer.querySelector('#nnus-del-cancel').addEventListener('click', dm.close);
        dm.footer.querySelector('#nnus-del-ok').addEventListener('click', async () => {
          dm.close();
          await deletePersonaWithTrash(item);
          renderMainPanel();
        });
      }
    });

    if (store.fontName) applySharedFont(store.fontName);
  }

  // =========================================================================
  // 15. 独立悬浮球（#nnus-fab）+ 扩展菜单入口（#extensionsMenu）
  // =========================================================================
  function mountFab() {
    const old = DOC.getElementById('nnus-fab');
    if (old) old.remove();

    fabEl = DOC.createElement('div');
    fabEl.id = 'nnus-fab';
    fabEl.textContent = '🪪';
    fabEl.title = '宁宁自设管家';

    const side = store.fabPos?.side === 'left' ? 'left' : 'right';
    const topY = claimFabSlot(store.fabPos?.topRatio);
    const applyPos = (s, y) => {
      const vw = WIN.innerWidth || 390;
      const vh = WIN.innerHeight || 667;
      const clampedY = Math.max(54, Math.min(vh - 76, y));
      fabEl.style.top = `${clampedY}px`;
      fabEl.style.left = s === 'left' ? '8px' : `${Math.max(8, vw - 54)}px`;
      fabEl.classList.toggle('nnus-side-left', s === 'left');
      fabEl.classList.toggle('nnus-side-right', s === 'right');
      store.fabPos = { side: s, topRatio: clampedY / vh };
      saveStore();
      // 同步更新共享槽位
      try {
        const slots = JSON.parse(WIN.localStorage.getItem(SHARED_FAB_SLOTS_KEY) || '{}') || {};
        slots[PLUGIN_ID] = { y: clampedY, ts: Date.now() };
        WIN.localStorage.setItem(SHARED_FAB_SLOTS_KEY, JSON.stringify(slots));
      } catch {}
    };

    getMountRoot().appendChild(fabEl);
    applyPos(side, topY);
    onCleanup(() => { try { fabEl.remove(); } catch {} });

    // 空闲半透明贴边缩入
    let idleTimer = null;
    const resetIdle = () => {
      fabEl.classList.remove('nnus-fab-idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (fabEl) fabEl.classList.add('nnus-fab-idle');
      }, 3200);
    };
    resetIdle();
    onCleanup(() => clearTimeout(idleTimer));

    // 拖动与点击防 700ms 双触发
    let dragging = false;
    let moved = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;
    let lastTouchTrigger = 0;

    const getPoint = (ev) => (ev.touches && ev.touches[0]) ? ev.touches[0] : (ev.changedTouches && ev.changedTouches[0]) ? ev.changedTouches[0] : ev;

    const onStart = (ev) => {
      if (ev.type === 'mousedown' && Date.now() - lastTouchTrigger < 700) return;
      const pt = getPoint(ev);
      dragging = true;
      moved = false;
      startX = pt.clientX;
      startY = pt.clientY;
      origLeft = parseFloat(fabEl.style.left) || 0;
      origTop = parseFloat(fabEl.style.top) || 0;
      fabEl.style.transition = 'none';
      resetIdle();
    };

    const onMove = (ev) => {
      if (!dragging) return;
      const pt = getPoint(ev);
      const dx = pt.clientX - startX;
      const dy = pt.clientY - startY;
      if (Math.hypot(dx, dy) > 7) moved = true;
      if (moved) {
        if (ev.cancelable) ev.preventDefault();
        fabEl.style.left = `${origLeft + dx}px`;
        fabEl.style.top = `${origTop + dy}px`;
      }
    };

    const onEnd = (ev) => {
      if (!dragging) return;
      dragging = false;
      fabEl.style.transition = '';
      if (ev.type === 'touchend') lastTouchTrigger = Date.now();
      if (moved) {
        const vw = WIN.innerWidth || 390;
        const curLeft = parseFloat(fabEl.style.left) || 0;
        const curTop = parseFloat(fabEl.style.top) || 0;
        applyPos(curLeft + 23 < vw / 2 ? 'left' : 'right', curTop);
      } else {
        openMainPanel();
      }
      resetIdle();
    };

    addSafeListener(fabEl, 'touchstart', onStart, { passive: true });
    addSafeListener(fabEl, 'mousedown', onStart);
    addSafeListener(WIN, 'touchmove', onMove, { passive: false });
    addSafeListener(WIN, 'mousemove', onMove);
    addSafeListener(WIN, 'touchend', onEnd);
    addSafeListener(WIN, 'mouseup', onEnd);

    addSafeListener(WIN, 'resize', () => {
      if (!fabEl) return;
      const curSide = store.fabPos?.side === 'left' ? 'left' : 'right';
      const curY = (store.fabPos?.topRatio ?? 0.56) * (WIN.innerHeight || 667);
      applyPos(curSide, curY);
    });
  }

  function mountExtensionMenuEntry() {
    const tryAdd = () => {
      const menu = DOC.getElementById('extensionsMenu');
      if (!menu) return false;
      if (DOC.getElementById('nnus-ext-menu-item')) return true;
      const item = DOC.createElement('div');
      item.id = 'nnus-ext-menu-item';
      item.className = 'list-group-item flex-container flexGap5 interactable';
      item.tabIndex = 0;
      item.innerHTML = `<span>🪪</span><span>宁宁自设管家</span>`;
      item.addEventListener('click', () => {
        openMainPanel();
        menu.style.display = 'none';
      });
      menu.appendChild(item);
      onCleanup(() => { try { item.remove(); } catch {} });
      return true;
    };

    if (!tryAdd()) {
      const timer = setInterval(() => {
        if (tryAdd()) clearInterval(timer);
      }, 1500);
      setTimeout(() => clearInterval(timer), 30000);
      onCleanup(() => clearInterval(timer));
    }
  }

  // =========================================================================
  // 16. 启动与注册清理函数
  // =========================================================================
  WIN.__NNUS_CLEANUP__ = function () {
    while (cleanupCallbacks.length) {
      const fn = cleanupCallbacks.pop();
      try { fn(); } catch {}
    }
    try { DOC.getElementById('nnus-toast')?.remove(); } catch {}
    try { DOC.querySelectorAll('.nnus-fullscreen-editor, .nnus-select-sheet-backdrop').forEach(el => el.remove()); } catch {}
    try { delete WIN.__NNUS_OPEN__; } catch {}
  };

  WIN.__NNUS_OPEN__ = () => openMainPanel();

  function bindSTSyncEvents() {
    const ctx = getSTContext();
    const es = ctx.eventSource || WIN.eventSource;
    const et = ctx.eventTypes || WIN.event_types || {};
    if (!es || typeof es.on !== 'function') return;

    const onSync = () => {
      if (rootEl && !rootEl.classList.contains('nnus-hidden')) {
        renderMainPanel();
      }
    };

    const events = [
      et.CHAT_CHANGED || 'chat_id_changed',
      et.SETTINGS_UPDATED || 'settings_updated'
    ];
    const uniqueEvents = Array.from(new Set(events.filter(Boolean)));
    uniqueEvents.forEach((evName) => {
      try {
        es.on(evName, onSync);
        onCleanup(() => {
          try {
            if (typeof es.removeListener === 'function') es.removeListener(evName, onSync);
            else if (typeof es.off === 'function') es.off(evName, onSync);
          } catch {}
        });
      } catch {}
    });
  }

  injectStyles();
  mountFab();
  mountExtensionMenuEntry();
  bindSTSyncEvents();
  applyThemeVars();

  console.log(`[nnus] 🪪 宁宁自设管家 v${VERSION} 已加载`);
})();
