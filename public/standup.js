const timelineListEl = document.getElementById('timelineList');
const meetingTotalCountEl = document.getElementById('meetingTotalCount');
const storagePathTipEl = document.getElementById('storagePathTip');
const globalSearchInput = document.getElementById('globalSearchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const viewModeContainer = document.getElementById('viewModeContainer');
const editModeContainer = document.getElementById('editModeContainer');

const inheritNewBtn = document.getElementById('inheritNewBtn');
const blankNewBtn = document.getElementById('blankNewBtn');
const presentToggleBtn = document.getElementById('presentToggleBtn');
const exitPresentBtn = document.getElementById('exitPresentBtn');
const prevMeetingBtn = document.getElementById('prevMeetingBtn');
const nextMeetingBtn = document.getElementById('nextMeetingBtn');
const presentIndicator = document.getElementById('presentIndicator');
const presentCopyBtn = document.getElementById('presentCopyBtn');

let standups = [];
let directoryMembers = [];
let directoryCategories = [
  { id: 'release', name: '发布窗口', icon: '🚀', color: 'emerald' },
  { id: 'intl', name: '国际版 / 专项', icon: '🌐', color: 'purple' },
  { id: 'iteration', name: '迭代开发', icon: '⚡', color: 'blue' },
  { id: 'other', name: '其它事项', icon: '📌', color: 'amber' },
];
let categoryColorPresets = [
  { key: 'emerald', accent: '#059669', bg: '#ecfdf5', border: '#a7f3d0' },
  { key: 'purple', accent: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
  { key: 'blue', accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
  { key: 'amber', accent: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  { key: 'rose', accent: '#e11d48', bg: '#fff1f2', border: '#fecdd3' },
  { key: 'cyan', accent: '#0891b2', bg: '#ecfeff', border: '#a5f3fc' },
  { key: 'indigo', accent: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe' },
  { key: 'slate', accent: '#475569', bg: '#f8fafc', border: '#cbd5e1' },
];
let selectedId = null;
let isEditing = false;
let isCreatingNew = false;
let draftMeeting = null;
let selectedOwnerSpotlight = '';
let searchQuery = '';
let openDropdownKey = null; // e.g. "sIdx-iIdx"
let dropdownSearchTerm = '';

function getCategoryMeta(catId) {
  const found =
    directoryCategories.find((c) => c.id === catId) ||
    directoryCategories[0] || { id: 'iteration', name: '迭代开发', icon: '⚡', color: 'blue' };
  const palette =
    categoryColorPresets.find((p) => p.key === found.color) ||
    categoryColorPresets[2] || { accent: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' };
  return {
    id: found.id,
    label: found.name,
    icon: found.icon || '📌',
    accent: palette.accent,
    bg: palette.bg,
    border: palette.border,
  };
}

const STATUS_META = {
  in_progress: { label: '进行中', symbol: '•', next: 'done' },
  done: { label: '已完成', symbol: '✓', next: 'risk' },
  risk: { label: '有风险', symbol: '!', next: 'todo' },
  todo: { label: '待开始', symbol: '', next: 'in_progress' },
};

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
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function genLocalId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getWeekdayCN(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][dt.getDay()] || '';
}

function getNextMondayDateStr() {
  const now = new Date();
  const day = now.getDay(); // 0=Sun, 1=Mon
  const diff = day === 1 ? 0 : (8 - day) % 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  const pad = (n) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

/**
 * Get normalized owner array from item.owners string.
 */
function getOwnerList(raw) {
  return String(raw || '')
    .trim()
    .split(/[\s,，、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Parse owner string into display chips.
 */
function parseOwnerChips(raw) {
  const parts = getOwnerList(raw);
  if (!parts.length) return [{ text: '待明确', type: 'empty' }];
  return parts.map((p) => ({
    text: p,
    type: p === '全员' ? 'all' : 'person',
  }));
}

function extractSpotlightOwners(meeting) {
  const counts = new Map();
  for (const sec of meeting.sections || []) {
    for (const it of sec.items || []) {
      for (const name of getOwnerList(it.owners)) {
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
}

async function loadDirectoryMembers() {
  try {
    const res = await fetch('/api/members');
    const data = await res.json();
    if (data.ok && Array.isArray(data.members)) {
      directoryMembers = data.members;
    }
  } catch (err) {
    console.error('Failed to load members:', err);
  }
}

async function loadDirectoryCategories() {
  try {
    const res = await fetch('/api/categories');
    const data = await res.json();
    if (data.ok && Array.isArray(data.categories) && data.categories.length) {
      directoryCategories = data.categories;
    }
    if (data.ok && Array.isArray(data.colorPresets) && data.colorPresets.length) {
      categoryColorPresets = data.colorPresets;
    }
  } catch (err) {
    console.error('Failed to load categories:', err);
  }
}

function getSelectedMeeting() {
  return standups.find((m) => m.id === selectedId) || standups[0] || null;
}

function meetingMatchesQuery(meeting, q) {
  if (!q) return { matched: true, hitCount: 0 };
  const lower = q.toLowerCase();
  let hitCount = 0;
  if ((meeting.title || '').toLowerCase().includes(lower) || (meeting.date || '').includes(lower)) hitCount++;
  if ((meeting.summaryNote || '').toLowerCase().includes(lower)) hitCount++;
  for (const sec of meeting.sections || []) {
    if ((sec.name || '').toLowerCase().includes(lower) || (sec.schedule || '').toLowerCase().includes(lower)) hitCount++;
    for (const it of sec.items || []) {
      if (
        (it.content || '').toLowerCase().includes(lower) ||
        (it.owners || '').toLowerCase().includes(lower) ||
        (it.note || '').toLowerCase().includes(lower)
      ) {
        hitCount++;
      }
    }
  }
  return { matched: hitCount > 0, hitCount };
}

function renderTimeline() {
  const q = searchQuery.trim();
  const filtered = [];
  for (const m of standups) {
    const res = meetingMatchesQuery(m, q);
    if (res.matched) filtered.push({ meeting: m, hitCount: res.hitCount });
  }

  meetingTotalCountEl.textContent = standups.length;

  if (!filtered.length) {
    timelineListEl.innerHTML = `<div class="empty-tip">${q ? '未找到包含「' + esc(q) + '」的历史早会' : '暂无早会记录，点击右上角新建'}</div>`;
    return;
  }

  timelineListEl.innerHTML = filtered
    .map(({ meeting: m, hitCount }) => {
      const totalItems = (m.sections || []).reduce((s, sec) => s + (sec.items || []).length, 0);
      const isActive = m.id === selectedId;
      const tags = (m.sections || [])
        .map((sec) => {
          const cm = getCategoryMeta(sec.category);
          return `<span class="tl-tag" style="background:${cm.bg};color:${cm.accent};">${esc(sec.name)}</span>`;
        })
        .join('');
      return `
      <button type="button" class="timeline-item ${isActive ? 'active' : ''}" onclick="selectMeeting('${esc(m.id)}')">
        <div class="tl-head">
          <span class="tl-title">${esc(m.title)}</span>
          <span class="tl-count">${totalItems} 项</span>
        </div>
        <div class="tl-tags">${tags}</div>
        ${q ? `<div class="tl-match-hint">匹配 ${hitCount} 处相关内容</div>` : ''}
      </button>`;
    })
    .join('');

  updatePresentNav();
}

function updatePresentNav() {
  const idx = standups.findIndex((m) => m.id === selectedId);
  if (idx === -1) return;
  presentIndicator.textContent = `${idx + 1} / ${standups.length} · ${standups[idx].title}`;
  // Newer meetings are at lower index; "上一期" goes to older (idx + 1), "下一期" goes to newer (idx - 1)
  prevMeetingBtn.disabled = idx >= standups.length - 1;
  nextMeetingBtn.disabled = idx <= 0;
}

window.selectMeeting = function (id) {
  if (isEditing && !confirm('当前有未保存的编辑内容，确定切换早会吗？')) return;
  isEditing = false;
  isCreatingNew = false;
  draftMeeting = null;
  selectedId = id;
  selectedOwnerSpotlight = '';
  renderTimeline();
  renderCurrentBoard();
};

function renderCurrentBoard() {
  if (isEditing && draftMeeting) {
    viewModeContainer.classList.add('hidden');
    editModeContainer.classList.remove('hidden');
    renderEditor();
    return;
  }

  editModeContainer.classList.add('hidden');
  viewModeContainer.classList.remove('hidden');

  const m = getSelectedMeeting();
  if (!m) {
    viewModeContainer.innerHTML = `
      <div class="empty-tip" style="margin-top:80px;">
        <h2>还没有早会记录</h2>
        <p>点击右上角「+ 新建空白早会」开始记录本周一早会内容。</p>
      </div>`;
    return;
  }
  selectedId = m.id;

  const sections = m.sections || [];
  const allItems = sections.flatMap((s) => s.items || []);
  const doneCount = allItems.filter((i) => i.status === 'done').length;
  const highOrRiskCount = allItems.filter((i) => i.priority === 'high' || i.status === 'risk').length;
  const weekday = getWeekdayCN(m.date);
  const spotlightOwners = extractSpotlightOwners(m);

  const spotlightHtml =
    spotlightOwners.length > 0
      ? `
    <div class="spotlight-bar">
      <span class="spotlight-label">👤 按跟进人聚焦：</span>
      <button type="button" class="owner-chip-btn ${selectedOwnerSpotlight === '' ? 'active' : ''}" onclick="setSpotlight('')">全部 (${allItems.length})</button>
      ${spotlightOwners
        .map(
          ([name, cnt]) =>
            `<button type="button" class="owner-chip-btn ${selectedOwnerSpotlight === name ? 'active' : ''}" onclick="setSpotlight('${esc(
              name
            )}')">${esc(name)} (${cnt})</button>`
        )
        .join('')}
    </div>`
      : '';

  const sectionsHtml = sections
    .map((sec, sIdx) => {
      const cat = getCategoryMeta(sec.category);
      const items = sec.items || [];
      const secDone = items.filter((i) => i.status === 'done').length;

      const itemsHtml = items.length
        ? items
            .map((it, iIdx) => {
              const st = STATUS_META[it.status] || STATUS_META.in_progress;
              const chips = parseOwnerChips(it.owners);
              let matchClass = '';
              if (selectedOwnerSpotlight) {
                const isHit = getOwnerList(it.owners).includes(selectedOwnerSpotlight);
                matchClass = isHit ? 'highlighted' : 'dimmed';
              }
              const ownerPillsHtml = chips
                .map((c) => {
                  const cls =
                    c.type === 'all'
                      ? 'owner-pill owner-pill-all'
                      : c.type === 'empty'
                      ? 'owner-pill owner-pill-empty'
                      : c.type === 'text'
                      ? 'owner-pill owner-pill-text'
                      : 'owner-pill';
                  return `<span class="${cls}">${esc(c.text)}</span>`;
                })
                .join('');

              return `
              <div class="task-row task-status-${esc(it.status)} ${it.priority === 'high' ? 'task-priority-high' : ''} ${matchClass}">
                <div class="task-left">
                  <button
                    type="button"
                    class="status-toggle st-${esc(it.status)}"
                    onclick="cycleItemStatus(${sIdx}, ${iIdx})"
                    title="当前状态：${st.label}（点击快速切换并保存）"
                  >${st.symbol}</button>
                  <div class="task-body">
                    <div class="task-content">
                      ${esc(it.content)}
                      <span class="task-badges">
                        ${it.status === 'risk' ? '<span class="pill-risk">风险关注</span>' : ''}
                        ${it.priority === 'high' ? '<span class="pill-high">重点</span>' : ''}
                      </span>
                    </div>
                    ${it.note ? `<div class="task-note">备注：${esc(it.note)}</div>` : ''}
                  </div>
                </div>
                <div class="task-owners">${ownerPillsHtml}</div>
              </div>`;
            })
            .join('')
        : `<div class="empty-tip" style="padding:18px;">该板块暂无具体事项</div>`;

      return `
      <article class="sec-card" style="--sec-accent:${cat.accent};--sec-bg:${cat.bg};--sec-border:${cat.border};">
        <div class="sec-card-header">
          <div class="sec-title-row">
            <div class="sec-name-wrap">
              <span class="sec-badge">${esc(cat.icon)} ${esc(cat.label)}</span>
              <h2 class="sec-name">${esc(sec.name)}</h2>
            </div>
            <span class="sec-count">${secDone > 0 ? `${secDone}/${items.length} 完成` : `共 ${items.length} 项`}</span>
          </div>
          ${sec.schedule ? `<div class="sec-schedule">📅 ${esc(sec.schedule)}</div>` : ''}
        </div>
        <div class="sec-items">${itemsHtml}</div>
      </article>`;
    })
    .join('');

  viewModeContainer.innerHTML = `
    <section class="meeting-hero">
      <div class="hero-row">
        <div>
          <div class="hero-date-pill">📅 ${esc(m.date)} ${weekday ? '· ' + weekday : ''}</div>
          <h1>${esc(m.title)}</h1>
          <div class="hero-stats">
            <span class="hero-stat-pill">板块：<strong>${sections.length}</strong> 个</span>
            <span class="hero-stat-pill">事项总计：<strong>${allItems.length}</strong> 项</span>
            <span class="hero-stat-pill">重点/风险：<strong>${highOrRiskCount}</strong> 项</span>
            <span class="hero-stat-pill">已完成：<strong>${doneCount}</strong> 项</span>
          </div>
        </div>
        <div class="hero-actions">
          <button type="button" class="btn btn-hero-primary" onclick="enterEditMode()">✏️ 编辑本次早会</button>
          <button type="button" class="btn btn-hero" onclick="copyMeetingText()">📋 复制早会纪要</button>
          <button type="button" class="btn btn-danger-soft" onclick="deleteCurrentMeeting()">删除</button>
        </div>
      </div>
    </section>

    ${spotlightHtml}

    <section class="sections-grid ${sections.length <= 1 ? 'single-col' : ''}">
      ${sectionsHtml}
    </section>

    ${
      m.summaryNote
        ? `
      <section class="summary-note-card">
        <div class="summary-note-title">📝 早会补充纪要 / 决议备忘</div>
        <div class="summary-note-body">${esc(m.summaryNote)}</div>
      </section>`
        : ''
    }
  `;

  updatePresentNav();
}

window.setSpotlight = function (name) {
  selectedOwnerSpotlight = selectedOwnerSpotlight === name ? '' : name;
  renderCurrentBoard();
};

/**
 * Toggle item status right from Display Mode and persist immediately to local JSON.
 */
window.cycleItemStatus = async function (sIdx, iIdx) {
  const m = getSelectedMeeting();
  if (!m || !m.sections[sIdx] || !m.sections[sIdx].items[iIdx]) return;
  const item = m.sections[sIdx].items[iIdx];
  const current = STATUS_META[item.status] || STATUS_META.in_progress;
  const prevStatus = item.status;
  item.status = current.next;
  renderCurrentBoard();

  try {
    const res = await fetch(`/api/standups/${encodeURIComponent(m.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(m),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '保存失败');
    const idx = standups.findIndex((x) => x.id === m.id);
    if (idx !== -1) standups[idx] = data.standup;
    showToast(`已切换为「${STATUS_META[item.status].label}」并保存到本地`);
  } catch (err) {
    item.status = prevStatus;
    renderCurrentBoard();
    showToast('保存失败：' + err.message);
  }
};

window.copyMeetingText = function () {
  const m = getSelectedMeeting();
  if (!m) return;
  const lines = [`【${m.title}】`];
  for (const sec of m.sections || []) {
    lines.push('');
    lines.push(`■ ${sec.name}${sec.schedule ? '（' + sec.schedule + '）' : ''}`);
    for (const it of sec.items || []) {
      const flag = it.status === 'done' ? '[已完成] ' : it.status === 'risk' ? '[风险] ' : it.priority === 'high' ? '[重点] ' : '';
      const owners = getOwnerList(it.owners);
      const formattedOwners = owners.map((name) => (name === '全员' ? '全员' : `@${name}`)).join(' ');
      const ownerPart = formattedOwners ? ` —— ${formattedOwners}` : '';
      lines.push(`  - ${flag}${it.content}${ownerPart}`);
      if (it.note) lines.push(`    备注：${it.note}`);
    }
  }
  if (m.summaryNote) {
    lines.push('');
    lines.push(`📝 补充纪要：${m.summaryNote}`);
  }
  const text = lines.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('已复制早会纪要（已自动 @负责人），可直接发群！')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
};

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  showToast('已复制早会纪要！');
}

// ============================================================
// EDIT & CREATE WORKFLOWS
// ============================================================
window.enterEditMode = async function () {
  const m = getSelectedMeeting();
  if (!m) return;
  document.body.classList.remove('present-mode');
  openDropdownKey = null;
  dropdownSearchTerm = '';
  await Promise.all([loadDirectoryMembers(), loadDirectoryCategories()]);
  isEditing = true;
  isCreatingNew = false;
  draftMeeting = JSON.parse(JSON.stringify(m));
  renderCurrentBoard();
};

async function startNewMeeting(inheritFromLatest) {
  if (isEditing && !confirm('当前有未保存的编辑内容，确定放弃并新建吗？')) return;
  document.body.classList.remove('present-mode');
  openDropdownKey = null;
  dropdownSearchTerm = '';
  await Promise.all([loadDirectoryMembers(), loadDirectoryCategories()]);

  const nextDate = getNextMondayDateStr();
  let sections;

  if (inheritFromLatest && standups.length > 0) {
    const latest = standups[0];
    sections = (latest.sections || []).map((sec) => ({
      id: genLocalId('sec'),
      name: sec.name,
      schedule: sec.schedule,
      category: sec.category || 'iteration',
      items: (sec.items || [])
        .filter((it) => it.status !== 'done')
        .map((it) => ({
          id: genLocalId('it'),
          content: it.content,
          owners: it.owners,
          status: it.status === 'risk' ? 'risk' : 'in_progress',
          priority: it.priority || 'normal',
          note: it.note || '',
        })),
    }));
    // Ensure at least one item slot in any section where all items were done
    sections.forEach((sec) => {
      if (!sec.items.length) {
        sec.items.push({ id: genLocalId('it'), content: '', owners: '', status: 'in_progress', priority: 'normal', note: '' });
      }
    });
    showToast(`已继承「${latest.title}」的迭代与未完成事项`);
  } else {
    sections = [
      {
        id: genLocalId('sec'),
        name: '4.10.0',
        schedule: '',
        category: 'iteration',
        items: [{ id: genLocalId('it'), content: '', owners: '', status: 'in_progress', priority: 'normal', note: '' }],
      },
      {
        id: genLocalId('sec'),
        name: '其它事项',
        schedule: '',
        category: 'other',
        items: [{ id: genLocalId('it'), content: '', owners: '', status: 'in_progress', priority: 'normal', note: '' }],
      },
    ];
  }

  draftMeeting = {
    id: null,
    date: nextDate,
    title: `${nextDate} 早会`,
    summaryNote: '',
    sections,
  };
  isEditing = true;
  isCreatingNew = true;
  renderCurrentBoard();
}

function renderOwnerOptionsHtml(sIdx, iIdx, selectedList, kw) {
  const q = String(kw || '').trim().toLowerCase();
  const options = [
    { name: '全员', role: '内置选项', isAll: true },
    ...directoryMembers.map((m) => ({ name: m.name, role: m.role || '', isAll: false })),
  ];
  const filtered = options.filter((opt) => {
    if (!q) return true;
    return opt.name.toLowerCase().includes(q) || opt.role.toLowerCase().includes(q);
  });

  if (!filtered.length) {
    return `<div class="owner-dd-empty">未找到匹配「${esc(kw)}」的人员</div>`;
  }

  return filtered
    .map((opt) => {
      const isSelected = selectedList.includes(opt.name);
      return `
      <div class="owner-dd-option ${isSelected ? 'selected' : ''} ${opt.isAll ? 'opt-all' : ''}" onclick="toggleOwnerSelection(event, ${sIdx}, ${iIdx}, '${esc(opt.name)}')">
        <span class="owner-dd-opt-left">
          <span class="owner-dd-check">${isSelected ? '✓' : ''}</span>
          <span>${esc(opt.name)}</span>
        </span>
        ${opt.role ? `<span class="owner-dd-role">${esc(opt.role)}</span>` : ''}
      </div>`;
    })
    .join('');
}

function renderOwnerMultiSelect(sIdx, iIdx, ownersStr) {
  const key = `${sIdx}-${iIdx}`;
  const isOpen = openDropdownKey === key;
  const selected = getOwnerList(ownersStr);

  const tagsHtml = selected.length
    ? selected
        .map(
          (name) => `
        <span class="owner-tag ${name === '全员' ? 'tag-all' : ''}">
          <span>${esc(name)}</span>
          <button type="button" class="owner-tag-x" onclick="removeOwnerTag(event, ${sIdx}, ${iIdx}, '${esc(name)}')" title="移除 ${esc(name)}">×</button>
        </span>`
        )
        .join('')
    : `<span class="owner-placeholder">选择跟进人（可多选，含全员）</span>`;

  return `
    <div class="owner-select-wrap ${isOpen ? 'open' : ''}" data-owner-picker="${key}">
      <div class="owner-select-trigger" onclick="toggleOwnerDropdown(event, ${sIdx}, ${iIdx})">
        ${tagsHtml}
        <span class="owner-select-caret">${isOpen ? '▲' : '▼'}</span>
      </div>
      ${
        isOpen
          ? `
        <div class="owner-dropdown" onclick="event.stopPropagation()">
          <div class="owner-dd-search">
            <input
              type="text"
              id="ownerDropdownSearchInput"
              placeholder="搜索姓名或职位..."
              value="${esc(dropdownSearchTerm)}"
              oninput="handleOwnerDropdownSearch(this.value, ${sIdx}, ${iIdx})"
              autocomplete="off"
            />
          </div>
          <div class="owner-dd-list" id="ownerDropdownList">
            ${renderOwnerOptionsHtml(sIdx, iIdx, selected, dropdownSearchTerm)}
          </div>
          <div class="owner-dd-footer">
            <a href="/settings#members" target="_blank">+ 去系统设置维护人员</a>
            <button type="button" class="owner-dd-clear" onclick="clearItemOwners(event, ${sIdx}, ${iIdx})">清空已选</button>
          </div>
        </div>`
          : ''
      }
    </div>`;
}

window.toggleOwnerDropdown = function (e, sIdx, iIdx) {
  e.stopPropagation();
  const key = `${sIdx}-${iIdx}`;
  if (openDropdownKey === key) {
    openDropdownKey = null;
    dropdownSearchTerm = '';
  } else {
    openDropdownKey = key;
    dropdownSearchTerm = '';
  }
  renderEditor();
  if (openDropdownKey === key) {
    const searchEl = document.getElementById('ownerDropdownSearchInput');
    if (searchEl) searchEl.focus();
  }
};

window.handleOwnerDropdownSearch = function (val, sIdx, iIdx) {
  dropdownSearchTerm = val;
  const listEl = document.getElementById('ownerDropdownList');
  if (!listEl || !draftMeeting) return;
  const selected = getOwnerList(draftMeeting.sections[sIdx].items[iIdx].owners);
  listEl.innerHTML = renderOwnerOptionsHtml(sIdx, iIdx, selected, dropdownSearchTerm);
};

window.toggleOwnerSelection = function (e, sIdx, iIdx, name) {
  e.stopPropagation();
  if (!draftMeeting) return;
  const item = draftMeeting.sections[sIdx].items[iIdx];
  let list = getOwnerList(item.owners);
  if (list.includes(name)) {
    list = list.filter((x) => x !== name);
  } else {
    list.push(name);
  }
  item.owners = list.join(' ');
  renderEditor();
  const searchEl = document.getElementById('ownerDropdownSearchInput');
  if (searchEl) {
    searchEl.focus();
    searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length);
  }
};

window.removeOwnerTag = function (e, sIdx, iIdx, name) {
  e.stopPropagation();
  if (!draftMeeting) return;
  const item = draftMeeting.sections[sIdx].items[iIdx];
  item.owners = getOwnerList(item.owners)
    .filter((x) => x !== name)
    .join(' ');
  renderEditor();
};

window.clearItemOwners = function (e, sIdx, iIdx) {
  e.stopPropagation();
  if (!draftMeeting) return;
  draftMeeting.sections[sIdx].items[iIdx].owners = '';
  renderEditor();
};

function renderEditor() {
  const m = draftMeeting;
  const sectionsHtml = (m.sections || [])
    .map((sec, sIdx) => {
      const itemsHtml = (sec.items || [])
        .map(
          (it, iIdx) => `
        <div class="editor-item-row">
          <div class="editor-item-main">
            <input
              type="text"
              class="input"
              placeholder="输入事项内容（按 Enter 快捷新增下一条）"
              value="${esc(it.content)}"
              data-role="item-content"
              data-sidx="${sIdx}"
              data-iidx="${iIdx}"
              oninput="updateItemField(${sIdx}, ${iIdx}, 'content', this.value)"
              onkeydown="handleItemKeydown(event, ${sIdx}, ${iIdx})"
            />
            ${renderOwnerMultiSelect(sIdx, iIdx, it.owners)}
            <select class="select" onchange="updateItemField(${sIdx}, ${iIdx}, 'status', this.value)">
              <option value="in_progress" ${it.status === 'in_progress' ? 'selected' : ''}>进行中</option>
              <option value="todo" ${it.status === 'todo' ? 'selected' : ''}>待开始</option>
              <option value="done" ${it.status === 'done' ? 'selected' : ''}>已完成</option>
              <option value="risk" ${it.status === 'risk' ? 'selected' : ''}>有风险</option>
            </select>
            <div style="display:flex;gap:5px;align-items:center;">
              <button type="button" class="star-btn ${it.priority === 'high' ? 'active' : ''}" onclick="toggleItemPriority(${sIdx}, ${iIdx})" title="标记为重点事项">★ 重点</button>
              <button type="button" class="icon-btn" onclick="moveItem(${sIdx}, ${iIdx}, -1)" title="上移">↑</button>
              <button type="button" class="icon-btn" onclick="moveItem(${sIdx}, ${iIdx}, 1)" title="下移">↓</button>
              <button type="button" class="icon-btn danger" onclick="removeItem(${sIdx}, ${iIdx})" title="删除事项">×</button>
            </div>
          </div>
          <div class="editor-item-sub">
            <input
              type="text"
              class="input editor-note-input"
              placeholder="补充备注（可选，例如当前卡点或进度说明）"
              value="${esc(it.note || '')}"
              oninput="updateItemField(${sIdx}, ${iIdx}, 'note', this.value)"
            />
          </div>
        </div>`
        )
        .join('');

      return `
      <div class="editor-section-card">
        <div class="editor-sec-head">
          <div>
            <label class="field-label">板块 / 迭代名称</label>
            <input type="text" class="input" placeholder="如：4.10.0 / 国际版4.9.1 / 其它事项" value="${esc(sec.name)}" oninput="updateSectionField(${sIdx}, 'name', this.value)" />
          </div>
          <div>
            <label class="field-label">板块类型（配色）</label>
            <select class="select" onchange="updateSectionField(${sIdx}, 'category', this.value)">
              ${directoryCategories
                .map(
                  (c) =>
                    `<option value="${esc(c.id)}" ${sec.category === c.id ? 'selected' : ''}>${esc(c.icon || '📌')} ${esc(
                      c.name
                    )}</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label class="field-label">提测 / 发布时间节点（可选）</label>
            <input type="text" class="input" placeholder="如：预计12月1日提测 12月23日发布后端web端 24客户端" value="${esc(sec.schedule || '')}" oninput="updateSectionField(${sIdx}, 'schedule', this.value)" />
          </div>
          <div class="editor-sec-tools">
            <button type="button" class="icon-btn" onclick="moveSection(${sIdx}, -1)" title="板块上移">↑</button>
            <button type="button" class="icon-btn" onclick="moveSection(${sIdx}, 1)" title="板块下移">↓</button>
            <button type="button" class="icon-btn danger" onclick="removeSection(${sIdx})" title="删除板块">🗑</button>
          </div>
        </div>

        <div class="editor-items-list">${itemsHtml}</div>

        <div style="margin-top:10px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="addItem(${sIdx})">+ 添加事项</button>
        </div>
      </div>`;
    })
    .join('');

  editModeContainer.innerHTML = `
    <div class="editor-sticky-bar">
      <div class="editor-bar-title">
        <span class="editing-dot"></span>
        <span>${isCreatingNew ? '新建早会记录' : '编辑早会记录'}：${esc(m.title)}</span>
      </div>
      <div class="editor-bar-actions">
        <button type="button" class="btn btn-outline" onclick="cancelEdit()">取消</button>
        <button type="button" class="btn btn-primary" onclick="saveDraft()">💾 保存到本地 (Ctrl+S)</button>
      </div>
    </div>

    <div class="editor-meta-card">
      <div class="editor-meta-grid">
        <div>
          <label class="field-label">早会日期</label>
          <input type="date" class="input" value="${esc(m.date)}" onchange="updateMetaDate(this.value)" />
        </div>
        <div>
          <label class="field-label">早会标题</label>
          <input type="text" class="input" value="${esc(m.title)}" oninput="draftMeeting.title = this.value" placeholder="如：2026-11-30 早会" />
        </div>
      </div>
      <div>
        <label class="field-label">早会补充纪要 / 决议备忘（可选）</label>
        <textarea class="textarea" placeholder="记录早会现场达成的结论、风险提醒或跨部门待协调事项..." oninput="draftMeeting.summaryNote = this.value">${esc(
          m.summaryNote || ''
        )}</textarea>
      </div>
    </div>

    ${sectionsHtml}

    <div class="editor-add-bar">
      <button type="button" class="btn btn-primary" onclick="addSection()">+ 新增板块</button>
    </div>
  `;
}

window.updateMetaDate = function (newDate) {
  if (!draftMeeting) return;
  const oldDefault = `${draftMeeting.date} 早会`;
  draftMeeting.date = newDate;
  if (!draftMeeting.title || draftMeeting.title === oldDefault) {
    draftMeeting.title = `${newDate} 早会`;
    renderEditor();
  }
};

window.updateSectionField = function (sIdx, field, val) {
  if (draftMeeting && draftMeeting.sections[sIdx]) {
    draftMeeting.sections[sIdx][field] = val;
  }
};

window.updateItemField = function (sIdx, iIdx, field, val) {
  if (draftMeeting && draftMeeting.sections[sIdx] && draftMeeting.sections[sIdx].items[iIdx]) {
    draftMeeting.sections[sIdx].items[iIdx][field] = val;
  }
};

window.toggleItemPriority = function (sIdx, iIdx) {
  const it = draftMeeting.sections[sIdx].items[iIdx];
  it.priority = it.priority === 'high' ? 'normal' : 'high';
  renderEditor();
};

window.addSection = function () {
  const defaultCat =
    directoryCategories.find((c) => c.id === 'iteration')?.id ||
    directoryCategories[0]?.id ||
    'iteration';
  draftMeeting.sections.push({
    id: genLocalId('sec'),
    name: '',
    schedule: '',
    category: defaultCat,
    items: [{ id: genLocalId('it'), content: '', owners: '', status: 'in_progress', priority: 'normal', note: '' }],
  });
  renderEditor();
};

window.removeSection = function (sIdx) {
  if (!confirm('确定删除整个板块及其下属事项吗？')) return;
  draftMeeting.sections.splice(sIdx, 1);
  renderEditor();
};

window.moveSection = function (sIdx, delta) {
  const target = sIdx + delta;
  if (target < 0 || target >= draftMeeting.sections.length) return;
  const arr = draftMeeting.sections;
  [arr[sIdx], arr[target]] = [arr[target], arr[sIdx]];
  renderEditor();
};

window.addItem = function (sIdx, focusNew = true) {
  draftMeeting.sections[sIdx].items.push({
    id: genLocalId('it'),
    content: '',
    owners: '',
    status: 'in_progress',
    priority: 'normal',
    note: '',
  });
  const newIdx = draftMeeting.sections[sIdx].items.length - 1;
  renderEditor();
  if (focusNew) {
    const input = editModeContainer.querySelector(`input[data-role="item-content"][data-sidx="${sIdx}"][data-iidx="${newIdx}"]`);
    if (input) input.focus();
  }
};

window.handleItemKeydown = function (e, sIdx, iIdx) {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    draftMeeting.sections[sIdx].items.splice(iIdx + 1, 0, {
      id: genLocalId('it'),
      content: '',
      owners: '',
      status: 'in_progress',
      priority: 'normal',
      note: '',
    });
    renderEditor();
    const nextInput = editModeContainer.querySelector(`input[data-role="item-content"][data-sidx="${sIdx}"][data-iidx="${iIdx + 1}"]`);
    if (nextInput) nextInput.focus();
  }
};

window.removeItem = function (sIdx, iIdx) {
  draftMeeting.sections[sIdx].items.splice(iIdx, 1);
  renderEditor();
};

window.moveItem = function (sIdx, iIdx, delta) {
  const arr = draftMeeting.sections[sIdx].items;
  const target = iIdx + delta;
  if (target < 0 || target >= arr.length) return;
  [arr[iIdx], arr[target]] = [arr[target], arr[iIdx]];
  renderEditor();
};

window.cancelEdit = function () {
  isEditing = false;
  isCreatingNew = false;
  draftMeeting = null;
  openDropdownKey = null;
  dropdownSearchTerm = '';
  renderCurrentBoard();
};

window.saveDraft = async function () {
  if (!draftMeeting) return;
  // Filter out completely empty item rows before saving
  const cleaned = {
    ...draftMeeting,
    sections: (draftMeeting.sections || [])
      .map((sec) => ({
        ...sec,
        items: (sec.items || []).filter((it) => (it.content || '').trim() || (it.owners || '').trim()),
      }))
      .filter((sec) => (sec.name || '').trim() || sec.items.length > 0),
  };

  if (!cleaned.sections.length) {
    showToast('请至少添加一个板块并填写事项内容');
    return;
  }

  try {
    const url = isCreatingNew ? '/api/standups' : `/api/standups/${encodeURIComponent(draftMeeting.id)}`;
    const method = isCreatingNew ? 'POST' : 'PUT';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cleaned),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '保存失败');

    selectedId = data.standup.id;
    isEditing = false;
    isCreatingNew = false;
    draftMeeting = null;
    await loadStandups(selectedId);
    showToast('早会记录已保存到本地！');
  } catch (err) {
    showToast('保存失败：' + err.message);
  }
};

window.deleteCurrentMeeting = async function () {
  const m = getSelectedMeeting();
  if (!m) return;
  if (!confirm(`确定要删除「${m.title}」吗？删除后无法恢复。`)) return;
  try {
    const res = await fetch(`/api/standups/${encodeURIComponent(m.id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');
    selectedId = null;
    await loadStandups();
    showToast('已删除该期早会记录');
  } catch (err) {
    showToast('删除失败：' + err.message);
  }
};

// Presentation Mode
function togglePresentMode(forceState) {
  if (isEditing) {
    showToast('请先保存或退出编辑模式后再进入投屏');
    return;
  }
  const next = typeof forceState === 'boolean' ? forceState : !document.body.classList.contains('present-mode');
  document.body.classList.toggle('present-mode', next);
  if (next) showToast('已进入投屏演示模式，按 ESC 可退出');
}

presentToggleBtn.addEventListener('click', () => togglePresentMode(true));
exitPresentBtn.addEventListener('click', () => togglePresentMode(false));
presentCopyBtn.addEventListener('click', () => window.copyMeetingText());

prevMeetingBtn.addEventListener('click', () => {
  const idx = standups.findIndex((m) => m.id === selectedId);
  if (idx >= 0 && idx < standups.length - 1) window.selectMeeting(standups[idx + 1].id);
});
nextMeetingBtn.addEventListener('click', () => {
  const idx = standups.findIndex((m) => m.id === selectedId);
  if (idx > 0) window.selectMeeting(standups[idx - 1].id);
});

inheritNewBtn.addEventListener('click', () => startNewMeeting(true));
blankNewBtn.addEventListener('click', () => startNewMeeting(false));

globalSearchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  clearSearchBtn.classList.toggle('hidden', !searchQuery);
  renderTimeline();
});
clearSearchBtn.addEventListener('click', () => {
  searchQuery = '';
  globalSearchInput.value = '';
  clearSearchBtn.classList.add('hidden');
  renderTimeline();
});

document.addEventListener('click', (e) => {
  if (openDropdownKey && !e.target.closest('[data-owner-picker]')) {
    openDropdownKey = null;
    dropdownSearchTerm = '';
    if (isEditing && draftMeeting) renderEditor();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (openDropdownKey) {
      openDropdownKey = null;
      dropdownSearchTerm = '';
      if (isEditing && draftMeeting) renderEditor();
      return;
    }
    if (document.body.classList.contains('present-mode')) {
      togglePresentMode(false);
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && isEditing) {
    e.preventDefault();
    window.saveDraft();
  }
});

async function loadStandups(keepSelectedId = null) {
  try {
    const [standupRes] = await Promise.all([
      fetch('/api/standups'),
      loadDirectoryMembers(),
      loadDirectoryCategories(),
    ]);
    const data = await standupRes.json();
    if (!data.ok) throw new Error(data.error || '加载失败');
    standups = data.standups || [];
    if (data.dataFile) {
      storagePathTipEl.textContent = `本地数据：data/standups.json`;
      storagePathTipEl.title = data.dataFile;
    }
    if (keepSelectedId && standups.some((m) => m.id === keepSelectedId)) {
      selectedId = keepSelectedId;
    } else if (!selectedId || !standups.some((m) => m.id === selectedId)) {
      selectedId = standups[0] ? standups[0].id : null;
    }
    renderTimeline();
    renderCurrentBoard();
  } catch (err) {
    timelineListEl.innerHTML = `<div class="empty-tip">加载失败：${esc(err.message)}</div>`;
  }
}

loadStandups();
