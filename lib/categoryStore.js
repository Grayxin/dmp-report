const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CATEGORIES_FILE = path.join(DATA_DIR, 'categories.json');

const COLOR_PRESETS = [
  { key: 'emerald', label: '翠绿', accent: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  { key: 'purple', label: '紫罗兰', accent: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
  { key: 'blue', label: '科技蓝', accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
  { key: 'amber', label: '琥珀橙', accent: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  { key: 'rose', label: '玫红', accent: '#e11d48', bg: '#fff1f2', border: '#fecdd3' },
  { key: 'cyan', label: '青蓝', accent: '#0891b2', bg: '#ecfeff', border: '#a5f3fc' },
  { key: 'indigo', label: '靛蓝', accent: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe' },
  { key: 'slate', label: '质感灰', accent: '#475569', bg: '#f8fafc', border: '#cbd5e1' },
];

const ICON_PRESETS = ['🚀', '🌐', '⚡', '📌', '🔥', '🎯', '🛠', '📦', '🧪', '📣', '🧩', '📋'];

const DEFAULT_CATEGORIES = [
  { id: 'release', name: '发布窗口', icon: '🚀', color: 'emerald' },
  { id: 'intl', name: '国际版 / 专项', icon: '🌐', color: 'purple' },
  { id: 'iteration', name: '迭代开发', icon: '⚡', color: 'blue' },
  { id: 'other', name: '其它事项', icon: '📌', color: 'amber' },
];

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CATEGORIES_FILE)) {
    const now = new Date().toISOString();
    const initial = DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: now, updatedAt: now }));
    fs.writeFileSync(CATEGORIES_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readCategories() {
  ensureStore();
  try {
    const raw = fs.readFileSync(CATEGORIES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) return parsed;
    return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  } catch (err) {
    console.error('Failed to read categories.json:', err);
    return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  }
}

function writeCategories(list) {
  ensureStore();
  fs.writeFileSync(CATEGORIES_FILE, JSON.stringify(list, null, 2), 'utf8');
  return list;
}

function normalizeColor(color) {
  const valid = COLOR_PRESETS.some((p) => p.key === color);
  return valid ? color : 'blue';
}

function genId() {
  return `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Compute how many standup sections currently reference each category id.
 */
function countCategoryUsage(standups) {
  const usageMap = new Map();
  for (const m of standups || []) {
    for (const sec of m.sections || []) {
      const cid = String(sec.category || '');
      if (!cid) continue;
      if (!usageMap.has(cid)) {
        usageMap.set(cid, { count: 0, meetings: new Set() });
      }
      const entry = usageMap.get(cid);
      entry.count++;
      if (m.title) entry.meetings.add(m.title);
    }
  }
  return usageMap;
}

function listCategoriesWithUsage(standups) {
  const categories = readCategories();
  const usageMap = countCategoryUsage(standups);
  return categories.map((cat) => {
    const usage = usageMap.get(cat.id);
    return {
      ...cat,
      usageCount: usage ? usage.count : 0,
      meetingCount: usage ? usage.meetings.size : 0,
    };
  });
}

function createCategory(payload) {
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('请输入板块名称');
  if (name.length > 24) throw new Error('板块名称不能超过 24 个字');

  const list = readCategories();
  if (list.some((c) => c.name === name)) {
    throw new Error(`板块「${name}」已存在，请勿重复添加`);
  }

  const icon = String(payload.icon || '📌').trim() || '📌';
  const color = normalizeColor(payload.color);
  const now = new Date().toISOString();
  const created = {
    id: genId(),
    name,
    icon,
    color,
    createdAt: now,
    updatedAt: now,
  };
  list.push(created);
  writeCategories(list);
  return created;
}

function updateCategory(id, payload) {
  const list = readCategories();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return null;

  const existing = list[idx];
  const nextName = payload.name !== undefined ? String(payload.name || '').trim() : existing.name;
  if (!nextName) throw new Error('板块名称不能为空');
  if (nextName.length > 24) throw new Error('板块名称不能超过 24 个字');
  if (list.some((c, i) => i !== idx && c.name === nextName)) {
    throw new Error(`板块「${nextName}」已存在`);
  }

  const nextIcon = payload.icon !== undefined ? (String(payload.icon || '').trim() || existing.icon) : existing.icon;
  const nextColor = payload.color !== undefined ? normalizeColor(payload.color) : existing.color;

  const updated = {
    ...existing,
    name: nextName,
    icon: nextIcon,
    color: nextColor,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeCategories(list);
  return updated;
}

function deleteCategory(id, standups) {
  const list = readCategories();
  const target = list.find((c) => c.id === id);
  if (!target) return { found: false };

  const usageMap = countCategoryUsage(standups);
  const usage = usageMap.get(id);
  if (usage && usage.count > 0) {
    throw new Error(`板块「${target.name}」已被 ${usage.meetings.size} 期早会（共 ${usage.count} 处）引用，无法删除`);
  }

  if (list.length <= 1) {
    throw new Error('至少需要保留一个板块类型');
  }

  const next = list.filter((c) => c.id !== id);
  writeCategories(next);
  return { found: true, categories: next };
}

module.exports = {
  CATEGORIES_FILE,
  COLOR_PRESETS,
  ICON_PRESETS,
  DEFAULT_CATEGORIES,
  ensureStore,
  readCategories,
  listCategoriesWithUsage,
  createCategory,
  updateCategory,
  deleteCategory,
};
