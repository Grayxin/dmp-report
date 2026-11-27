const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const MEMBERS_FILE = path.join(DATA_DIR, 'members.json');
const ROLES_FILE = path.join(DATA_DIR, 'roles.json');

const DEFAULT_ROLES = [
  '后端开发',
  '应用测试',
  '产品经理',
  '经理',
  '前端开发',
  '用户体验设计',
];

/**
 * 32 existing team members from the group roster screenshot (role left blank as requested).
 */
const INITIAL_MEMBER_NAMES = [
  '周鑫',
  '张进',
  '曹家兴',
  '詹惠英',
  '赵刚',
  '吕沛嵘',
  '姚政航',
  '丁攀文',
  '吴家琪',
  '郭翠萍',
  '曾文苑',
  '郭晓琴',
  '王志明',
  '刘建菊',
  '詹皓文',
  '古映威',
  '戴升球',
  '李刚',
  '李静',
  '欧子豪',
  '陈滢',
  '谭义',
  '方立圆',
  '李瑞文',
  '罗永宝',
  '许文捷',
  '张云星',
  '卞璐',
  '李敏',
  '傅文浩',
  '王仲欢',
  '陈香',
];

function buildInitialMembers() {
  const now = new Date().toISOString();
  return INITIAL_MEMBER_NAMES.map((name, idx) => ({
    id: `mem-${String(idx + 1).padStart(3, '0')}`,
    name,
    role: '',
    createdAt: now,
    updatedAt: now,
  }));
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ROLES_FILE)) {
    fs.writeFileSync(ROLES_FILE, JSON.stringify(DEFAULT_ROLES, null, 2), 'utf8');
  }
  if (!fs.existsSync(MEMBERS_FILE)) {
    fs.writeFileSync(MEMBERS_FILE, JSON.stringify(buildInitialMembers(), null, 2), 'utf8');
  }
}

function readRoles() {
  ensureStore();
  try {
    const raw = fs.readFileSync(ROLES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((r) => String(r || '').trim()).filter(Boolean) : [...DEFAULT_ROLES];
  } catch (err) {
    console.error('Failed to read roles.json:', err);
    return [...DEFAULT_ROLES];
  }
}

function writeRoles(roles) {
  ensureStore();
  const cleaned = [...new Set(roles.map((r) => String(r || '').trim()).filter(Boolean))];
  fs.writeFileSync(ROLES_FILE, JSON.stringify(cleaned, null, 2), 'utf8');
  return cleaned;
}

function readMembers() {
  ensureStore();
  try {
    const raw = fs.readFileSync(MEMBERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read members.json:', err);
    return [];
  }
}

function writeMembers(list) {
  ensureStore();
  fs.writeFileSync(MEMBERS_FILE, JSON.stringify(list, null, 2), 'utf8');
  return list;
}

function genId() {
  return `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function validateRole(role) {
  const r = String(role || '').trim();
  if (!r) return '';
  const roles = readRoles();
  if (!roles.includes(r)) {
    throw new Error(`职位「${r}」不存在，请先在职位管理中添加或从已有职位中选择`);
  }
  return r;
}

// ============================================================
// Role CRUD
// ============================================================
function addRole(name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('请输入职位名称');
  if (clean.length > 30) throw new Error('职位名称不能超过 30 个字');

  const roles = readRoles();
  if (roles.includes(clean)) {
    throw new Error(`职位「${clean}」已存在`);
  }
  roles.push(clean);
  return writeRoles(roles);
}

function renameRole(oldName, newName) {
  const oldClean = String(oldName || '').trim();
  const newClean = String(newName || '').trim();
  if (!oldClean || !newClean) throw new Error('原职位名和新职位名均不能为空');
  if (newClean.length > 30) throw new Error('职位名称不能超过 30 个字');

  const roles = readRoles();
  const idx = roles.indexOf(oldClean);
  if (idx === -1) throw new Error(`原职位「${oldClean}」不存在`);
  if (oldClean === newClean) return { roles, members: readMembers() };
  if (roles.includes(newClean)) throw new Error(`职位「${newClean}」已存在`);

  roles[idx] = newClean;
  const nextRoles = writeRoles(roles);

  // Cascade update to members holding oldClean
  const now = new Date().toISOString();
  const members = readMembers();
  let changed = false;
  for (const m of members) {
    if (m.role === oldClean) {
      m.role = newClean;
      m.updatedAt = now;
      changed = true;
    }
  }
  if (changed) writeMembers(members);

  return { roles: nextRoles, members };
}

function deleteRole(name) {
  const clean = String(name || '').trim();
  const roles = readRoles();
  if (!roles.includes(clean)) return null;

  const nextRoles = writeRoles(roles.filter((r) => r !== clean));

  // Clear role on members that held the deleted role
  const now = new Date().toISOString();
  const members = readMembers();
  let changed = false;
  for (const m of members) {
    if (m.role === clean) {
      m.role = '';
      m.updatedAt = now;
      changed = true;
    }
  }
  if (changed) writeMembers(members);

  return { roles: nextRoles, members };
}

// ============================================================
// Member CRUD
// ============================================================
function createMember(payload) {
  const name = String(payload.name || '').trim();
  if (!name) throw new Error('请输入人员姓名');
  if (name === '全员') throw new Error('「全员」为系统内置选项，无需手动录入');
  const role = validateRole(payload.role);

  const list = readMembers();
  if (list.some((m) => m.name === name)) {
    throw new Error(`人员「${name}」已存在，请勿重复添加`);
  }

  const now = new Date().toISOString();
  const created = {
    id: genId(),
    name,
    role,
    createdAt: now,
    updatedAt: now,
  };
  list.push(created);
  writeMembers(list);
  return created;
}

function updateMember(id, payload) {
  const list = readMembers();
  const idx = list.findIndex((m) => m.id === id);
  if (idx === -1) return null;

  const existing = list[idx];
  const nextName = payload.name !== undefined ? String(payload.name || '').trim() : existing.name;
  if (!nextName) throw new Error('人员姓名不能为空');
  if (nextName === '全员') throw new Error('「全员」为系统内置选项');
  if (list.some((m, i) => i !== idx && m.name === nextName)) {
    throw new Error(`人员「${nextName}」已存在`);
  }

  const nextRole = payload.role !== undefined ? validateRole(payload.role) : existing.role;
  const updated = {
    ...existing,
    name: nextName,
    role: nextRole,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeMembers(list);
  return updated;
}

function deleteMember(id) {
  const list = readMembers();
  const next = list.filter((m) => m.id !== id);
  if (next.length === list.length) return false;
  writeMembers(next);
  return true;
}

module.exports = {
  MEMBERS_FILE,
  ROLES_FILE,
  DEFAULT_ROLES,
  INITIAL_MEMBER_NAMES,
  ensureStore,
  readRoles,
  addRole,
  renameRole,
  deleteRole,
  readMembers,
  createMember,
  updateMember,
  deleteMember,
};
