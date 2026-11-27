// =========================================================================
// System Settings Page: Sub-module 1 (人员管理) & Sub-module 2 (板块管理)
// =========================================================================

// Navigation & Counters
const navMemberCountEl = document.getElementById('navMemberCount');
const navCategoryCountEl = document.getElementById('navCategoryCount');

// Members & Roles DOM
const addMemberForm = document.getElementById('addMemberForm');
const memberNameInput = document.getElementById('memberNameInput');
const memberRoleSelect = document.getElementById('memberRoleSelect');
const formErrorEl = document.getElementById('formError');
const addRoleForm = document.getElementById('addRoleForm');
const newRoleInput = document.getElementById('newRoleInput');
const roleFormErrorEl = document.getElementById('roleFormError');
const roleChipsGridEl = document.getElementById('roleChipsGrid');
const roleTabsEl = document.getElementById('roleTabs');
const memberSearchInput = document.getElementById('memberSearchInput');
const memberTableBody = document.getElementById('memberTableBody');

// Categories DOM
const addCategoryForm = document.getElementById('addCategoryForm');
const catNameInput = document.getElementById('catNameInput');
const catIconSelect = document.getElementById('catIconSelect');
const catColorSelect = document.getElementById('catColorSelect');
const catAddPreview = document.getElementById('catAddPreview');
const catFormErrorEl = document.getElementById('catFormError');
const categoryTableBody = document.getElementById('categoryTableBody');

let members = [];
let allowedRoles = [];
let activeRoleFilter = '__ALL__';
let searchKw = '';

let categories = [];
let colorPresets = [];
let iconPresets = ['🚀', '🌐', '⚡', '📌', '🔥', '🎯', '🛠', '📦', '🧪', '📣', '🧩', '📋'];
let editingCategoryId = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
}

function setErrorBox(el, msg) {
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.classList.remove('hidden');
}

// =========================================================================
// Sub-module Tab Switcher
// =========================================================================
window.switchSettingsTab = function (tab) {
  const validTab = tab === 'categories' ? 'categories' : 'members';
  document.querySelectorAll('.subnav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === validTab);
  });
  document.getElementById('tab-members').classList.toggle('hidden', validTab !== 'members');
  document.getElementById('tab-categories').classList.toggle('hidden', validTab !== 'categories');
  if (window.location.hash !== `#${validTab}`) {
    history.replaceState(null, '', `#${validTab}`);
  }
};

// =========================================================================
// SUB-MODULE 1: 人员与职位管理
// =========================================================================
function avatarColorStyle(role) {
  const map = {
    后端开发: 'background:#eff6ff;color:#1d4ed8;',
    前端开发: 'background:#ecfeff;color:#0e7490;',
    应用测试: 'background:#ecfdf5;color:#047857;',
    产品经理: 'background:#f5f3ff;color:#6d28d9;',
    用户体验设计: 'background:#fdf2f8;color:#be185d;',
    经理: 'background:#fffbeb;color:#b45309;',
  };
  return map[role] || 'background:#eef2ff;color:#4f46e5;';
}

function renderRoleSelectDropdown() {
  const prevVal = memberRoleSelect.value;
  memberRoleSelect.innerHTML = [
    '<option value="">暂不设置职位</option>',
    ...allowedRoles.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`),
  ].join('');
  if (allowedRoles.includes(prevVal)) memberRoleSelect.value = prevVal;
}

function renderRoleManageChips() {
  if (!allowedRoles.length) {
    roleChipsGridEl.innerHTML = '<span style="color:var(--text-muted);font-size:13px;">暂无职位，请在上方新增</span>';
    return;
  }
  roleChipsGridEl.innerHTML = allowedRoles
    .map((role) => {
      const cnt = members.filter((m) => m.role === role).length;
      return `
      <span class="role-manage-chip">
        <span>${esc(role)}</span>
        <span class="role-chip-count">${cnt}人</span>
        <button type="button" class="role-chip-btn" onclick="promptRenameRole('${esc(role)}')" title="重命名职位">✎</button>
        <button type="button" class="role-chip-btn del" onclick="removeRole('${esc(role)}', ${cnt})" title="删除职位">×</button>
      </span>`;
    })
    .join('');
}

function renderRoleTabs() {
  const unsetCount = members.filter((m) => !m.role).length;
  const tabs = [
    { key: '__ALL__', label: `全部 (${members.length})` },
    ...allowedRoles.map((r) => ({
      key: r,
      label: `${r} (${members.filter((m) => m.role === r).length})`,
    })),
    { key: '__UNSET__', label: `未设置职位 (${unsetCount})` },
  ];
  roleTabsEl.innerHTML = tabs
    .map(
      (t) =>
        `<button type="button" class="role-tab ${activeRoleFilter === t.key ? 'active' : ''}" onclick="setRoleFilter('${esc(
          t.key
        )}')">${esc(t.label)}</button>`
    )
    .join('');
}

window.setRoleFilter = function (key) {
  activeRoleFilter = key;
  renderRoleTabs();
  renderMemberTable();
};

function renderMemberTable() {
  const kw = searchKw.trim().toLowerCase();
  const filtered = members.filter((m) => {
    if (activeRoleFilter === '__UNSET__' && m.role) return false;
    if (activeRoleFilter !== '__ALL__' && activeRoleFilter !== '__UNSET__' && m.role !== activeRoleFilter) return false;
    if (kw && !`${m.name} ${m.role || ''}`.toLowerCase().includes(kw)) return false;
    return true;
  });

  if (!filtered.length) {
    memberTableBody.innerHTML = '<tr><td colspan="4" class="empty-cell">暂无匹配的成员记录</td></tr>';
    return;
  }

  memberTableBody.innerHTML = filtered
    .map((m, idx) => {
      const options = [
        `<option value="" ${!m.role ? 'selected' : ''}>未设置职位</option>`,
        ...allowedRoles.map((r) => `<option value="${esc(r)}" ${m.role === r ? 'selected' : ''}>${esc(r)}</option>`),
      ].join('');
      return `
      <tr>
        <td class="num">${idx + 1}</td>
        <td>
          <div class="member-cell">
            <span class="avatar" style="${avatarColorStyle(m.role)}">${esc(m.name.slice(-1))}</span>
            <span class="member-name">${esc(m.name)}</span>
          </div>
        </td>
        <td>
          <select class="select inline-select ${!m.role ? 'role-badge-unset' : ''}" onchange="updateMemberRole('${esc(
            m.id
          )}', this.value)">${options}</select>
        </td>
        <td style="text-align:right;">
          <button type="button" class="btn btn-xs btn-danger-ghost" onclick="deleteMember('${esc(m.id)}', '${esc(
            m.name
          )}')">删除</button>
        </td>
      </tr>`;
    })
    .join('');
}

function renderMembersAll() {
  navMemberCountEl.textContent = members.length;
  if (activeRoleFilter !== '__ALL__' && activeRoleFilter !== '__UNSET__' && !allowedRoles.includes(activeRoleFilter)) {
    activeRoleFilter = '__ALL__';
  }
  renderRoleSelectDropdown();
  renderRoleManageChips();
  renderRoleTabs();
  renderMemberTable();
}

window.promptRenameRole = async function (oldName) {
  setErrorBox(roleFormErrorEl, '');
  const next = prompt(`修改职位名称「${oldName}」为：`, oldName);
  if (next === null) return;
  const newName = next.trim();
  if (!newName || newName === oldName) return;

  try {
    const res = await fetch('/api/roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldName, newName }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '修改失败');
    allowedRoles = data.roles || [];
    if (Array.isArray(data.members)) members = data.members;
    if (activeRoleFilter === oldName) activeRoleFilter = newName;
    renderMembersAll();
    showToast(`已将职位「${oldName}」修改为「${newName}」`);
  } catch (err) {
    setErrorBox(roleFormErrorEl, err.message);
  }
};

window.removeRole = async function (roleName, usedCount) {
  setErrorBox(roleFormErrorEl, '');
  const tip =
    usedCount > 0
      ? `当前有 ${usedCount} 位成员的职位为「${roleName}」，删除后将重置为「未设置职位」，确定删除吗？`
      : `确定要删除职位「${roleName}」吗？`;
  if (!confirm(tip)) return;
  try {
    const res = await fetch(`/api/roles/${encodeURIComponent(roleName)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');
    allowedRoles = data.roles || [];
    if (Array.isArray(data.members)) members = data.members;
    renderMembersAll();
    showToast(`已删除职位「${roleName}」`);
  } catch (err) {
    setErrorBox(roleFormErrorEl, err.message);
  }
};

addRoleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setErrorBox(roleFormErrorEl, '');
  const name = newRoleInput.value.trim();
  if (!name) {
    setErrorBox(roleFormErrorEl, '请输入要新增的职位名称');
    return;
  }
  try {
    const res = await fetch('/api/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '新增职位失败');
    allowedRoles = data.roles || [];
    newRoleInput.value = '';
    renderMembersAll();
    showToast(`已新增职位「${name}」`);
  } catch (err) {
    setErrorBox(roleFormErrorEl, err.message);
  }
});

window.updateMemberRole = async function (id, newRole) {
  try {
    const res = await fetch(`/api/members/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '更新失败');
    const idx = members.findIndex((m) => m.id === id);
    if (idx !== -1) members[idx] = data.member;
    renderMembersAll();
    showToast(`已更新「${data.member.name}」的职位`);
  } catch (err) {
    showToast('更新失败：' + err.message);
    loadMembers();
  }
};

window.deleteMember = async function (id, name) {
  if (!confirm(`确定要从人员库中删除「${name}」吗？`)) return;
  try {
    const res = await fetch(`/api/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');
    members = members.filter((m) => m.id !== id);
    renderMembersAll();
    showToast(`已删除成员「${name}」`);
  } catch (err) {
    showToast('删除失败：' + err.message);
  }
};

addMemberForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setErrorBox(formErrorEl, '');
  const name = memberNameInput.value.trim();
  const role = memberRoleSelect.value;
  if (!name) {
    setErrorBox(formErrorEl, '请输入成员姓名');
    return;
  }
  try {
    const res = await fetch('/api/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, role }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '添加失败');
    members.push(data.member);
    memberNameInput.value = '';
    memberRoleSelect.value = '';
    memberNameInput.focus();
    renderMembersAll();
    showToast(`已添加成员「${data.member.name}」`);
  } catch (err) {
    setErrorBox(formErrorEl, err.message);
  }
});

memberSearchInput.addEventListener('input', (e) => {
  searchKw = e.target.value;
  renderMemberTable();
});

// =========================================================================
// SUB-MODULE 2: 板块管理
// =========================================================================
function getColorPreset(key) {
  return (
    colorPresets.find((c) => c.key === key) ||
    colorPresets[0] || { key: 'blue', label: '科技蓝', accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' }
  );
}

function badgeStyleForColor(colorKey) {
  const p = getColorPreset(colorKey);
  return `background:${p.bg};color:${p.accent};border-color:${p.border};`;
}

function updateAddCatPreview() {
  const name = catNameInput.value.trim() || '新板块';
  const icon = catIconSelect.value || '📌';
  const color = catColorSelect.value || 'blue';
  catAddPreview.textContent = `${icon} ${name}`;
  catAddPreview.setAttribute('style', badgeStyleForColor(color));
}

function initCategoryFormOptions() {
  catIconSelect.innerHTML = iconPresets.map((ic) => `<option value="${esc(ic)}">${esc(ic)}</option>`).join('');
  catColorSelect.innerHTML = colorPresets
    .map((c) => `<option value="${esc(c.key)}">${esc(c.label)}</option>`)
    .join('');
  catIconSelect.value = '📌';
  catColorSelect.value = 'blue';
  updateAddCatPreview();
}

function renderCategoriesTable() {
  navCategoryCountEl.textContent = categories.length;

  if (!categories.length) {
    categoryTableBody.innerHTML = '<tr><td colspan="7" class="empty-cell">暂无板块类型</td></tr>';
    return;
  }

  categoryTableBody.innerHTML = categories
    .map((cat, idx) => {
      const isEditingRow = editingCategoryId === cat.id;
      const inUse = cat.usageCount > 0;
      const colorPreset = getColorPreset(cat.color);

      const usageHtml = inUse
        ? `<span class="usage-pill usage-used" title="已被 ${cat.meetingCount} 期早会共 ${cat.usageCount} 个板块引用，不可删除">已引用 ${cat.usageCount} 处（${cat.meetingCount} 期）</span>`
        : `<span class="usage-pill usage-free">未被引用</span>`;

      if (isEditingRow) {
        const iconOpts = iconPresets
          .map((ic) => `<option value="${esc(ic)}" ${ic === cat.icon ? 'selected' : ''}>${esc(ic)}</option>`)
          .join('');
        const colorOpts = colorPresets
          .map((c) => `<option value="${esc(c.key)}" ${c.key === cat.color ? 'selected' : ''}>${esc(c.label)}</option>`)
          .join('');
        return `
        <tr>
          <td class="num">${idx + 1}</td>
          <td><span class="cat-badge-preview" id="editCatPreview" style="${badgeStyleForColor(cat.color)}">${esc(cat.icon)} ${esc(cat.name)}</span></td>
          <td><input type="text" id="editCatName" class="input inline-input" value="${esc(cat.name)}" oninput="refreshRowPreview()" /></td>
          <td><select id="editCatIcon" class="select inline-select" onchange="refreshRowPreview()">${iconOpts}</select></td>
          <td><select id="editCatColor" class="select inline-select" onchange="refreshRowPreview()">${colorOpts}</select></td>
          <td>${usageHtml}</td>
          <td style="text-align:right;">
            <span class="action-group">
              <button type="button" class="btn btn-xs btn-primary" onclick="saveEditCategory('${esc(cat.id)}')">保存</button>
              <button type="button" class="btn btn-xs btn-ghost" onclick="cancelEditCategory()">取消</button>
            </span>
          </td>
        </tr>`;
      }

      return `
      <tr>
        <td class="num">${idx + 1}</td>
        <td><span class="cat-badge-preview" style="${badgeStyleForColor(cat.color)}">${esc(cat.icon)} ${esc(cat.name)}</span></td>
        <td><strong>${esc(cat.name)}</strong></td>
        <td style="font-size:17px;">${esc(cat.icon)}</td>
        <td>${esc(colorPreset.label)}</td>
        <td>${usageHtml}</td>
        <td style="text-align:right;">
          <span class="action-group">
            <button type="button" class="btn btn-xs btn-ghost" onclick="startEditCategory('${esc(cat.id)}')">修改</button>
            <button
              type="button"
              class="btn btn-xs btn-danger-ghost"
              onclick="deleteCategory('${esc(cat.id)}', '${esc(cat.name)}')"
              ${inUse ? 'disabled title="该板块已被早会引用，不可删除"' : ''}
            >删除</button>
          </span>
        </td>
      </tr>`;
    })
    .join('');
}

window.refreshRowPreview = function () {
  const preview = document.getElementById('editCatPreview');
  const nameEl = document.getElementById('editCatName');
  const iconEl = document.getElementById('editCatIcon');
  const colorEl = document.getElementById('editCatColor');
  if (!preview || !nameEl || !iconEl || !colorEl) return;
  preview.textContent = `${iconEl.value} ${nameEl.value.trim() || '未命名'}`;
  preview.setAttribute('style', badgeStyleForColor(colorEl.value));
};

window.startEditCategory = function (id) {
  setErrorBox(catFormErrorEl, '');
  editingCategoryId = id;
  renderCategoriesTable();
  const input = document.getElementById('editCatName');
  if (input) input.focus();
};

window.cancelEditCategory = function () {
  editingCategoryId = null;
  renderCategoriesTable();
};

window.saveEditCategory = async function (id) {
  setErrorBox(catFormErrorEl, '');
  const name = document.getElementById('editCatName').value.trim();
  const icon = document.getElementById('editCatIcon').value;
  const color = document.getElementById('editCatColor').value;
  if (!name) {
    setErrorBox(catFormErrorEl, '板块名称不能为空');
    return;
  }

  try {
    const res = await fetch(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, icon, color }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '修改失败');
    categories = data.categories || [];
    editingCategoryId = null;
    renderCategoriesTable();
    showToast(`已更新板块「${name}」`);
  } catch (err) {
    setErrorBox(catFormErrorEl, err.message);
  }
};

window.deleteCategory = async function (id, name) {
  setErrorBox(catFormErrorEl, '');
  if (!confirm(`确定要删除板块「${name}」吗？`)) return;
  try {
    const res = await fetch(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');
    categories = data.categories || [];
    renderCategoriesTable();
    showToast(`已删除板块「${name}」`);
  } catch (err) {
    setErrorBox(catFormErrorEl, err.message);
  }
};

addCategoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setErrorBox(catFormErrorEl, '');
  const name = catNameInput.value.trim();
  const icon = catIconSelect.value;
  const color = catColorSelect.value;
  if (!name) {
    setErrorBox(catFormErrorEl, '请输入板块名称');
    return;
  }
  try {
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, icon, color }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '新增板块失败');
    categories = data.categories || [];
    catNameInput.value = '';
    updateAddCatPreview();
    renderCategoriesTable();
    showToast(`已新增板块「${name}」`);
  } catch (err) {
    setErrorBox(catFormErrorEl, err.message);
  }
});

catNameInput.addEventListener('input', updateAddCatPreview);
catIconSelect.addEventListener('change', updateAddCatPreview);
catColorSelect.addEventListener('change', updateAddCatPreview);

// =========================================================================
// Initial Data Boot
// =========================================================================
async function loadMembers() {
  try {
    const res = await fetch('/api/members');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '加载失败');
    members = data.members || [];
    if (Array.isArray(data.roles)) allowedRoles = data.roles;
    renderMembersAll();
  } catch (err) {
    memberTableBody.innerHTML = `<tr><td colspan="4" class="empty-cell">加载失败：${esc(err.message)}</td></tr>`;
  }
}

async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '加载失败');
    categories = data.categories || [];
    if (Array.isArray(data.colorPresets) && data.colorPresets.length) colorPresets = data.colorPresets;
    if (Array.isArray(data.iconPresets) && data.iconPresets.length) iconPresets = data.iconPresets;
    initCategoryFormOptions();
    renderCategoriesTable();
  } catch (err) {
    categoryTableBody.innerHTML = `<tr><td colspan="7" class="empty-cell">加载失败：${esc(err.message)}</td></tr>`;
  }
}

// Support hash deep-linking (#members / #categories)
const initialTab = window.location.hash === '#categories' ? 'categories' : 'members';
switchSettingsTab(initialTab);
loadMembers();
loadCategories();
