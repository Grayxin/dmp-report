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
const storageBadge = document.getElementById('storageBadge');

let members = [];
let allowedRoles = [];
let activeRoleFilter = '__ALL__';
let searchKw = '';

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
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function showFormError(msg) {
  if (!msg) {
    formErrorEl.classList.add('hidden');
    formErrorEl.textContent = '';
    return;
  }
  formErrorEl.textContent = msg;
  formErrorEl.classList.remove('hidden');
}

function showRoleError(msg) {
  if (!msg) {
    roleFormErrorEl.classList.add('hidden');
    roleFormErrorEl.textContent = '';
    return;
  }
  roleFormErrorEl.textContent = msg;
  roleFormErrorEl.classList.remove('hidden');
}

function renderRoleSelectDropdown() {
  const prevVal = memberRoleSelect.value;
  memberRoleSelect.innerHTML = [
    '<option value="">暂不设置职位</option>',
    ...allowedRoles.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`),
  ].join('');
  if (allowedRoles.includes(prevVal)) {
    memberRoleSelect.value = prevVal;
  }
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

function renderAllViews() {
  if (activeRoleFilter !== '__ALL__' && activeRoleFilter !== '__UNSET__' && !allowedRoles.includes(activeRoleFilter)) {
    activeRoleFilter = '__ALL__';
  }
  renderRoleSelectDropdown();
  renderRoleManageChips();
  renderRoleTabs();
  renderMemberTable();
}

window.promptRenameRole = async function (oldName) {
  showRoleError('');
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
    renderAllViews();
    showToast(`已将职位「${oldName}」修改为「${newName}」`);
  } catch (err) {
    showRoleError(err.message);
  }
};

window.removeRole = async function (roleName, usedCount) {
  showRoleError('');
  const tip =
    usedCount > 0
      ? `当前有 ${usedCount} 位成员的职位为「${roleName}」，删除后这些成员的职位将重置为「未设置职位」，确定删除吗？`
      : `确定要删除职位「${roleName}」吗？`;
  if (!confirm(tip)) return;

  try {
    const res = await fetch(`/api/roles/${encodeURIComponent(roleName)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');

    allowedRoles = data.roles || [];
    if (Array.isArray(data.members)) members = data.members;
    renderAllViews();
    showToast(`已删除职位「${roleName}」`);
  } catch (err) {
    showRoleError(err.message);
  }
};

addRoleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showRoleError('');
  const name = newRoleInput.value.trim();
  if (!name) {
    showRoleError('请输入要新增的职位名称');
    newRoleInput.focus();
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
    newRoleInput.focus();
    renderAllViews();
    showToast(`已新增职位「${name}」`);
  } catch (err) {
    showRoleError(err.message);
  }
});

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
    if (kw) {
      const hay = `${m.name} ${m.role || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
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
        ...allowedRoles.map(
          (r) => `<option value="${esc(r)}" ${m.role === r ? 'selected' : ''}>${esc(r)}</option>`
        ),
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
          <select class="select role-inline-select ${!m.role ? 'role-badge-unset' : ''}" onchange="updateMemberRole('${esc(
            m.id
          )}', this.value)">
            ${options}
          </select>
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
    renderAllViews();
    showToast(`已更新「${data.member.name}」的职位为：${newRole || '未设置'}`);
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
    renderAllViews();
    showToast(`已删除成员「${name}」`);
  } catch (err) {
    showToast('删除失败：' + err.message);
  }
};

addMemberForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showFormError('');
  const name = memberNameInput.value.trim();
  const role = memberRoleSelect.value;
  if (!name) {
    showFormError('请输入成员姓名');
    memberNameInput.focus();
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
    renderAllViews();
    showToast(`已添加成员「${data.member.name}」`);
  } catch (err) {
    showFormError(err.message);
  }
});

memberSearchInput.addEventListener('input', (e) => {
  searchKw = e.target.value;
  renderMemberTable();
});

async function loadMembers() {
  try {
    const res = await fetch('/api/members');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '加载失败');
    members = data.members || [];
    if (Array.isArray(data.roles)) allowedRoles = data.roles;
    if (data.dataFile) storageBadge.title = data.dataFile;
    renderAllViews();
  } catch (err) {
    memberTableBody.innerHTML = `<tr><td colspan="4" class="empty-cell">加载失败：${esc(err.message)}</td></tr>`;
  }
}

loadMembers();
