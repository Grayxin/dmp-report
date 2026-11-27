function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function formatDateTimeCN(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function defectStatusBadgeClass(status) {
  const s = String(status || '');
  if (s.includes('验证通过') || s.includes('已关闭') || s.includes('已完成')) return 'badge-success';
  if (s.includes('待修复') || s.includes('重新打开') || s.includes('新建')) return 'badge-danger';
  if (s.includes('修复完成') || s.includes('待验证')) return 'badge-warning';
  if (s.includes('不处理') || s.includes('失效') || s.includes('拒绝')) return 'badge-neutral';
  return 'badge-info';
}

function priorityBadgeClass(priority) {
  const p = String(priority || '');
  if (p.includes('高') || p.includes('紧急') || p.includes('致命')) return 'badge-danger';
  if (p.includes('中')) return 'badge-warning';
  return 'badge-neutral';
}

function platformBadgeClass(platform) {
  if (platform === 'Web端') return 'badge-indigo';
  if (platform === 'App端') return 'badge-teal';
  return 'badge-neutral';
}

/**
 * Generate a 100% offline self-contained interactive HTML Defect Report.
 */
function generateDefectReportHtml(data) {
  const {
    meta,
    summary,
    platformStats,
    defectTypeStats,
    personStats,
    projectStats,
    iterationStats,
    charts,
    alerts,
    bugs,
  } = data;

  const generatedTimeText = formatDateTimeCN(meta.generatedAt);
  const fileNamesText = meta.files.map((f) => `${f.filename} (${f.rowCount}条)`).join('、');

  // Build quick copy text for open/unclosed bugs
  const openReminderLines = [
    `【${meta.reportTitle} - 未闭环缺陷跟进提醒】`,
    `当前共有 ${alerts.openBugList.length} 个未闭环缺陷（待修复 ${summary.pendingFixBugs} 个，修复完成待验证 ${summary.pendingVerifyBugs} 个）：`,
    ...alerts.openBugList.map(
      (b) =>
        `- [${b.project}][${b.status}][${b.priority}] ${b.code} ${b.title}｜当前处理人：${b.handler || '未指定'}｜账龄：${b.age}天`
    ),
  ];
  const openReminderText = openReminderLines.join('\n');

  // Open handlers chips
  const openHandlerChipsHtml =
    alerts.openHandlers.length > 0
      ? alerts.openHandlers
          .map(
            (h) => `
        <button type="button" class="dev-alert-chip" onclick="filterByKeyword('${escapeHtml(h.name)}')" title="点击在下方明细中筛选 ${escapeHtml(h.name)}">
          <span class="dev-avatar">${escapeHtml(h.name.slice(-1))}</span>
          <span>${escapeHtml(h.name)}</span>
          <span class="dev-count">${h.count}条</span>
        </button>`
          )
          .join('')
      : '<span class="text-success">全部缺陷已闭环！</span>';

  // Open bugs table rows
  const openBugsRowsHtml = alerts.openBugList.length
    ? alerts.openBugList
        .map(
          (b, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          <div class="story-title">${escapeHtml(b.title)}</div>
          <div class="story-sub">${escapeHtml(b.code)} · ${escapeHtml(b.defectType)}</div>
        </td>
        <td><span class="project-pill">${escapeHtml(b.project)}</span> <span class="badge ${platformBadgeClass(b.platform)}">${escapeHtml(b.platform)}</span></td>
        <td><span class="badge ${defectStatusBadgeClass(b.status)}">${escapeHtml(b.status)}</span></td>
        <td><span class="badge ${priorityBadgeClass(b.priority)}">${escapeHtml(b.priority)}</span></td>
        <td><strong>${escapeHtml(b.handler || '-')}</strong></td>
        <td>${escapeHtml(b.fixer || '-')}</td>
        <td class="num"><span class="${b.age >= 3 ? 'text-danger fw-700' : ''}">${b.age} 天</span></td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="8" class="empty-cell">太棒了！当前没有待修复或待验证的未闭环缺陷。</td></tr>`;

  // High priority bugs rows
  const highPriorityRowsHtml = alerts.highPriorityList.length
    ? alerts.highPriorityList
        .map(
          (b, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          <div class="story-title">${escapeHtml(b.title)}</div>
          <div class="story-sub">${escapeHtml(b.code)} · ${escapeHtml(b.defectType)}</div>
        </td>
        <td><span class="project-pill">${escapeHtml(b.project)}</span> <span class="badge ${platformBadgeClass(b.platform)}">${escapeHtml(b.platform)}</span></td>
        <td><span class="badge ${defectStatusBadgeClass(b.status)}">${escapeHtml(b.status)}</span></td>
        <td><strong>${escapeHtml(b.ownerRaw || '未指定')}</strong></td>
        <td>${escapeHtml(b.finder || '-')}</td>
        <td class="num">${b.age} 天</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="7" class="empty-cell">本批次无高优先级缺陷。</td></tr>`;

  // Defect Type rows
  const defectTypeRowsHtml = defectTypeStats
    .map(
      (t) => `
      <tr>
        <td><strong>${escapeHtml(t.label)}</strong></td>
        <td class="num"><strong>${t.count}</strong></td>
        <td class="num"><span class="pct-pill pct-indigo">${t.rate}%</span></td>
        <td class="num">${t.webCount}</td>
        <td class="num">${t.appCount}</td>
        <td class="num ${t.highCount > 0 ? 'text-danger fw-600' : ''}">${t.highCount}</td>
        <td class="num ${t.openCount > 0 ? 'text-warning fw-600' : ''}">${t.openCount}</td>
      </tr>`
    )
    .join('');

  // Project rows
  const projectRowsHtml = projectStats
    .map(
      (p) => `
      <tr>
        <td><strong>${escapeHtml(p.project)}</strong></td>
        <td><span class="badge ${platformBadgeClass(p.platform)}">${escapeHtml(p.platform)}</span></td>
        <td><span class="badge badge-neutral">${escapeHtml(p.iterationLabel)}</span></td>
        <td class="num"><strong>${p.total}</strong></td>
        <td class="num">${p.rate}%</td>
        <td class="num text-success">${p.verified}</td>
        <td class="num ${p.open > 0 ? 'text-danger fw-600' : ''}">${p.open}</td>
        <td class="num">${p.highPriority}</td>
        <td class="num">${p.avgAge} 天</td>
      </tr>`
    )
    .join('');

  // Per-person rows
  const personRowsHtml = personStats
    .map(
      (p, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          ${
            p.isUnassigned
              ? `<span class="muted">${escapeHtml(p.name)}</span>`
              : `<button type="button" class="name-link" onclick="filterByPerson('${escapeHtml(p.name)}')" title="点击查看 ${escapeHtml(p.name)} 的全部缺陷明细">${escapeHtml(
                  p.name
                )}</button>`
          }
        </td>
        <td class="num"><strong>${p.count}</strong></td>
        <td class="num"><span class="pct-pill pct-rose">${p.rate}%</span></td>
        <td class="num">${p.webCount}</td>
        <td class="num">${p.appCount}</td>
        <td><span class="mini-chip">${escapeHtml(p.topType)}</span></td>
        <td class="num ${p.highCount > 0 ? 'text-danger fw-600' : ''}">${p.highCount}</td>
        <td class="num ${p.openCount > 0 ? 'text-warning fw-600' : ''}">${p.openCount}</td>
        <td class="num">${p.avgAge} 天</td>
      </tr>`
    )
    .join('');

  // Filter dropdown options
  const projectOptionsHtml = projectStats
    .map((p) => `<option value="${escapeHtml(p.project)}">${escapeHtml(p.project)} (${p.total})</option>`)
    .join('');
  const typeOptionsHtml = defectTypeStats
    .map((t) => `<option value="${escapeHtml(t.label)}">${escapeHtml(t.label)} (${t.count})</option>`)
    .join('');
  const statusOptionsHtml = charts.statusStats
    .map((s) => `<option value="${escapeHtml(s.label)}">${escapeHtml(s.label)} (${s.count})</option>`)
    .join('');
  const personOptionsHtml = personStats
    .map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)} (${p.count})</option>`)
    .join('');

  const clientPayload = {
    meta,
    summary,
    platformStats,
    defectTypeStats,
    personStats,
    projectStats,
    iterationStats,
    charts,
    bugs,
    copyTexts: {
      open: openReminderText,
    },
  };

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(meta.reportTitle)} - ${escapeHtml(generatedTimeText)}</title>
  <style>
    :root {
      --bg: #f5f6fa;
      --surface: #ffffff;
      --surface-soft: #f8fafc;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-secondary: #475569;
      --text-muted: #94a3b8;
      --primary: #e11d48;
      --primary-light: #fff1f2;
      --indigo: #4f46e5;
      --indigo-light: #eef2ff;
      --teal: #0d9488;
      --teal-light: #f0fdfa;
      --success: #16a34a;
      --success-light: #f0fdf4;
      --warning: #d97706;
      --warning-light: #fffbeb;
      --danger: #dc2626;
      --danger-light: #fef2f2;
      --radius: 14px;
      --shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 4px 14px rgba(15, 23, 42, 0.04);
    }

    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      font-size: 14px;
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
      padding: 10px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .topbar-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 15px;
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: linear-gradient(135deg, #e11d48, #f97316);
      box-shadow: 0 0 0 4px rgba(225, 29, 72, 0.14);
    }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .nav-links a {
      text-decoration: none;
      color: var(--text-secondary);
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 500;
      transition: all 0.15s;
    }
    .nav-links a:hover {
      background: var(--primary-light);
      color: var(--primary);
    }
    .topbar-actions { display: flex; gap: 8px; }

    .container {
      max-width: 1440px;
      margin: 0 auto;
      padding: 24px 24px 64px;
    }

    .hero {
      background: linear-gradient(135deg, #4c0519 0%, #881337 52%, #9f1239 100%);
      color: #ffffff;
      border-radius: 18px;
      padding: 28px 32px;
      margin-bottom: 24px;
      box-shadow: 0 10px 28px rgba(136, 19, 55, 0.18);
      position: relative;
      overflow: hidden;
    }
    .hero::after {
      content: "";
      position: absolute;
      right: -50px;
      top: -50px;
      width: 240px;
      height: 240px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(251, 113, 133, 0.3), transparent 70%);
      pointer-events: none;
    }
    .hero h1 { margin: 0 0 8px; font-size: 26px; font-weight: 700; }
    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 13px;
      color: rgba(255, 255, 255, 0.86);
    }
    .hero-meta span {
      background: rgba(255, 255, 255, 0.12);
      padding: 4px 11px;
      border-radius: 999px;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 14px;
      margin-bottom: 28px;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 18px 20px;
      box-shadow: var(--shadow);
      position: relative;
      overflow: hidden;
    }
    .kpi-card::before {
      content: "";
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 3px;
      background: var(--accent, var(--primary));
    }
    .kpi-label { font-size: 12px; color: var(--text-secondary); font-weight: 600; margin-bottom: 6px; }
    .kpi-value {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.15;
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    .kpi-sub { margin-top: 6px; font-size: 12px; color: var(--text-secondary); }
    .kpi-pct {
      font-size: 13px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--primary-light);
      color: var(--primary);
    }

    .section { margin-bottom: 30px; scroll-margin-top: 72px; }
    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }
    .section-title {
      margin: 0;
      font-size: 19px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .section-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      background: var(--primary-light);
      color: var(--primary);
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 20px 22px;
      margin-bottom: 18px;
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }
    .card-title { margin: 0; font-size: 15px; font-weight: 700; }
    .card-subtitle { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }

    .alert-card-danger { border-left: 4px solid var(--danger); }
    .alert-card-warning { border-left: 4px solid var(--warning); }
    .alert-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      padding: 12px 16px;
      border-radius: 10px;
      margin-bottom: 14px;
      background: var(--danger-light);
      color: #991b1b;
      border: 1px solid #fecaca;
    }

    .dev-chips-wrap { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .dev-alert-chip {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      background: #fff;
      border: 1px solid #fca5a5;
      color: #991b1b;
      border-radius: 999px;
      padding: 4px 11px 4px 5px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .dev-alert-chip:hover { background: #fee2e2; }
    .dev-avatar {
      width: 22px; height: 22px; border-radius: 50%;
      background: #ef4444; color: #fff;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 11px; font-weight: 700;
    }
    .dev-count { background: #fef2f2; color: #dc2626; border-radius: 999px; padding: 1px 7px; font-size: 11px; }

    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-bottom: 18px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; margin-bottom: 18px; }
    @media (max-width: 1080px) { .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 820px) { .grid-2, .grid-3 { grid-template-columns: 1fr; } }

    .chart-box { position: relative; min-height: 250px; width: 100%; }
    .svg-chart { width: 100%; height: auto; display: block; overflow: visible; }
    .svg-legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px 14px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .svg-legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .svg-legend-dot { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
    .svg-interactive { transition: opacity 0.15s; cursor: pointer; }
    .svg-interactive:hover { opacity: 0.82; }

    .chart-tooltip {
      position: fixed;
      pointer-events: none;
      background: rgba(15, 23, 42, 0.94);
      color: #fff;
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 12.5px;
      line-height: 1.5;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
      z-index: 300;
      opacity: 0;
      transition: opacity 0.12s;
      max-width: 300px;
      white-space: pre-line;
    }
    .chart-tooltip.show { opacity: 1; }

    .table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; background: #fff; }
    thead th {
      background: #f8fafc;
      color: var(--text-secondary);
      font-weight: 700;
      text-align: left;
      padding: 11px 12px;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
      user-select: none;
    }
    thead th.sortable { cursor: pointer; }
    thead th.sortable:hover { color: var(--primary); background: #f1f5f9; }
    tbody td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    tbody tr:last-child td { border-bottom: none; }
    tbody tr:hover { background: #f8fafc; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    th.num { text-align: right; }
    .empty-cell { text-align: center; padding: 26px !important; color: var(--text-secondary); }

    .story-title { font-weight: 600; color: var(--text); line-height: 1.4; }
    .story-sub { font-size: 11.5px; color: var(--text-muted); margin-top: 3px; }
    .remark-note { font-size: 11.5px; color: #b45309; background: #fffbeb; padding: 2px 7px; border-radius: 5px; margin-top: 4px; display: inline-block; }

    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .badge-success { background: var(--success-light); color: var(--success); }
    .badge-danger { background: var(--danger-light); color: var(--danger); }
    .badge-warning { background: var(--warning-light); color: var(--warning); }
    .badge-indigo { background: var(--indigo-light); color: var(--indigo); }
    .badge-teal { background: var(--teal-light); color: var(--teal); }
    .badge-info { background: #eff6ff; color: #2563eb; }
    .badge-neutral { background: #f1f5f9; color: #475569; }

    .project-pill {
      display: inline-block;
      background: #f1f5f9;
      color: #334155;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .mini-chip {
      font-size: 11.5px;
      background: #f1f5f9;
      color: #475569;
      padding: 2px 8px;
      border-radius: 5px;
      white-space: nowrap;
    }
    .pct-pill {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 5px;
    }
    .pct-indigo { background: var(--indigo-light); color: var(--indigo); }
    .pct-rose { background: var(--primary-light); color: var(--primary); }

    .name-link {
      border: none;
      background: transparent;
      color: var(--indigo);
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      padding: 0;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .name-link:hover { color: var(--primary); }

    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin-bottom: 12px;
      background: var(--surface-soft);
      padding: 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
    }
    .filter-input, .filter-select {
      height: 36px;
      padding: 0 11px;
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      font-size: 13px;
      background: #fff;
      color: var(--text);
      outline: none;
    }
    .filter-input { min-width: 220px; flex: 1 1 220px; }
    .filter-select { min-width: 145px; }
    .filter-input:focus, .filter-select:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(225, 29, 72, 0.12);
    }

    .quick-pills { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 14px; }
    .quick-pill {
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text-secondary);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .quick-pill:hover { border-color: var(--primary); color: var(--primary); }
    .quick-pill.active { background: var(--primary); border-color: var(--primary); color: #fff; }

    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 34px;
      padding: 0 13px;
      border-radius: 8px;
      border: 1px solid var(--border-strong);
      background: #fff;
      color: var(--text);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn:hover { border-color: var(--primary); color: var(--primary); }
    .btn-primary { background: var(--primary); border-color: var(--primary); color: #fff; }
    .btn-primary:hover { background: #be123c; color: #fff; }
    .btn-danger-outline { border-color: #fca5a5; color: #b91c1c; }
    .btn-danger-outline:hover { background: #fef2f2; border-color: #ef4444; color: #991b1b; }

    .text-danger { color: var(--danger); }
    .text-warning { color: var(--warning); }
    .text-success { color: var(--success); }
    .muted { color: var(--text-muted); }
    .fw-600 { font-weight: 600; }
    .fw-700 { font-weight: 700; }

    .note-box {
      font-size: 12px;
      color: var(--text-secondary);
      background: var(--surface-soft);
      border: 1px dashed var(--border-strong);
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 14px;
    }

    .toast {
      position: fixed;
      right: 24px;
      bottom: 24px;
      background: #0f172a;
      color: #fff;
      padding: 10px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      opacity: 0;
      transform: translateY(10px);
      pointer-events: none;
      transition: all 0.2s;
      z-index: 200;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    footer { text-align: center; color: var(--text-muted); font-size: 12px; margin-top: 40px; }

    @media print {
      .topbar, .filter-bar, .quick-pills, .no-print { display: none !important; }
      body { background: #fff; }
      .card, .kpi-card { box-shadow: none; break-inside: avoid; }
      .container { max-width: 100%; padding: 0; }
    }
  </style>
</head>
<body>
  <nav class="topbar no-print">
    <div class="topbar-brand">
      <span class="brand-dot"></span>
      <span>${escapeHtml(meta.reportTitle)}</span>
    </div>
    <div class="nav-links">
      <a href="#sec-overview">缺陷总览</a>
      <a href="#sec-alerts">重点关注</a>
      <a href="#sec-stats">核心统计</a>
      <a href="#sec-person">人员占比</a>
      <a href="#sec-quality">质量维度</a>
      <a href="#sec-bugs">缺陷明细</a>
    </div>
    <div class="topbar-actions">
      <button type="button" class="btn" onclick="exportFilteredCsv()">导出明细 CSV</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">打印 / 存为 PDF</button>
    </div>
  </nav>

  <main class="container">
    <!-- Hero -->
    <section class="hero" id="sec-overview">
      <h1>${escapeHtml(meta.reportTitle)}</h1>
      <div class="hero-meta">
        <span>生成时间：${escapeHtml(generatedTimeText)}</span>
        <span>数据来源：${escapeHtml(fileNamesText)}</span>
        ${meta.duplicateCount > 0 ? `<span>已按缺陷编码自动去重：${meta.duplicateCount} 条</span>` : ''}
      </div>
    </section>

    <!-- KPI Cards -->
    <section class="kpi-grid">
      <div class="kpi-card" style="--accent: #e11d48;">
        <div class="kpi-label">Bug 总数</div>
        <div class="kpi-value">${summary.totalBugs}</div>
        <div class="kpi-sub">覆盖 <strong>${summary.totalIterations}</strong> 个大迭代 / <strong>${summary.totalProjects}</strong> 个项目</div>
      </div>
      <div class="kpi-card" style="--accent: #4f46e5;">
        <div class="kpi-label">Web 端 Bug</div>
        <div class="kpi-value" style="color:var(--indigo);">${summary.webBugs} <span class="kpi-pct" style="background:var(--indigo-light);color:var(--indigo);">${summary.webRate}%</span></div>
        <div class="kpi-sub">项目名称含 web（不区分大小写）</div>
      </div>
      <div class="kpi-card" style="--accent: #0d9488;">
        <div class="kpi-label">App 端 Bug</div>
        <div class="kpi-value" style="color:var(--teal);">${summary.appBugs} <span class="kpi-pct" style="background:var(--teal-light);color:var(--teal);">${summary.appRate}%</span></div>
        <div class="kpi-sub">${summary.otherPlatformBugs > 0 ? `另有其他端 ${summary.otherPlatformBugs} 个 (${summary.otherPlatformRate}%)` : '项目名称含 app（不区分大小写）'}</div>
      </div>
      <div class="kpi-card" style="--accent: #f59e0b;">
        <div class="kpi-label">最高发缺陷类型</div>
        <div class="kpi-value" style="font-size:21px;">${escapeHtml(summary.topDefectType ? summary.topDefectType.label : '暂无')}</div>
        <div class="kpi-sub">${summary.topDefectType ? `<strong>${summary.topDefectType.count}</strong> 个（占比 <strong>${summary.topDefectType.rate}%</strong>）` : '-'}</div>
      </div>
      <div class="kpi-card" style="--accent: ${summary.openBugs > 0 ? '#dc2626' : '#16a34a'};">
        <div class="kpi-label">尚未闭环 Bug</div>
        <div class="kpi-value" style="color:${summary.openBugs > 0 ? 'var(--danger)' : 'var(--success)'};">${summary.openBugs} <span class="kpi-pct" style="background:${
    summary.openBugs > 0 ? 'var(--danger-light)' : 'var(--success-light)'
  };color:${summary.openBugs > 0 ? 'var(--danger)' : 'var(--success)'};">${summary.openRate}%</span></div>
        <div class="kpi-sub">待修复 <strong>${summary.pendingFixBugs}</strong> · 待验证 <strong>${summary.pendingVerifyBugs}</strong> · 闭环率 <strong>${summary.closeRate}%</strong></div>
      </div>
      <div class="kpi-card" style="--accent: #b91c1c;">
        <div class="kpi-label">高优先级 & 平均账龄</div>
        <div class="kpi-value">${summary.highPriorityBugs} <span class="kpi-pct">${summary.highPriorityRate}%</span></div>
        <div class="kpi-sub">平均账龄 <strong>${summary.avgAge}</strong> 天（最长 ${summary.maxAge} 天）</div>
      </div>
    </section>

    <!-- Section 1: Alerts -->
    <section class="section" id="sec-alerts">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon">!</span>周会重点关注缺陷</h2>
      </div>

      <div class="card alert-card-danger">
        <div class="card-header">
          <div>
            <h3 class="card-title">未闭环缺陷（共 ${alerts.openBugList.length} 个：待修复 ${summary.pendingFixBugs} / 修复完成待验证 ${summary.pendingVerifyBugs}）</h3>
            <div class="card-subtitle">优先推动以下未闭环缺陷完成修复与测试验证</div>
          </div>
          ${
            alerts.openBugList.length > 0
              ? `<button type="button" class="btn btn-danger-outline no-print" onclick="copyOpenReminder()">一键复制跟进清单</button>`
              : ''
          }
        </div>
        ${
          alerts.openBugList.length > 0
            ? `<div class="alert-banner"><div><strong>当前处理人名单（${alerts.openHandlers.length} 人）：</strong></div><div style="font-size:12.5px;">点击人名可快速跳转下方明细筛选</div></div>
               <div class="dev-chips-wrap">${openHandlerChipsHtml}</div>`
            : ''
        }
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th>缺陷标题</th>
                <th>所属项目 / 端</th>
                <th>状态</th>
                <th>优先级</th>
                <th>当前处理人</th>
                <th>修复人</th>
                <th class="num">账龄</th>
              </tr>
            </thead>
            <tbody>${openBugsRowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="card alert-card-warning">
        <div class="card-header">
          <div>
            <h3 class="card-title">高优先级缺陷列表（共 ${alerts.highPriorityList.length} 个 / 占比 ${summary.highPriorityRate}%）</h3>
            <div class="card-subtitle">重点复盘高危缺陷成因，防止同类问题进入后续迭代</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th>缺陷标题</th>
                <th>所属项目 / 端</th>
                <th>状态</th>
                <th>归属修复/处理人</th>
                <th>发现人</th>
                <th class="num">账龄</th>
              </tr>
            </thead>
            <tbody>${highPriorityRowsHtml}</tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Section 2: Core Bug Statistics (Platform & Defect Type) -->
    <section class="section" id="sec-stats">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon">📊</span>Bug 核心统计数据（端分布 · 缺陷类型占比）</h2>
      </div>

      <div class="grid-2">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">Web 端 vs App 端 Bug 分布（扇形/环形图）</h3>
              <div class="card-subtitle">按项目名称包含 web / app 自动区分端归属</div>
            </div>
          </div>
          <div class="chart-box" id="platformPieChart"></div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">缺陷类型分布与占比（扇形/环形图）</h3>
              <div class="card-subtitle">直观识别功能错误、页面缺陷、需求缺陷等主要问题类型</div>
            </div>
          </div>
          <div class="chart-box" id="defectTypePieChart"></div>
        </div>
      </div>

      <div class="grid-2" style="margin-top:18px;">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">缺陷类型统计明细表</h3>
              <div class="card-subtitle">按缺陷类型展示数量、占比及 Web/App 端分布</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>缺陷类型</th>
                  <th class="num">Bug 数</th>
                  <th class="num">占比</th>
                  <th class="num">Web 端</th>
                  <th class="num">App 端</th>
                  <th class="num">高优数</th>
                  <th class="num">未闭环</th>
                </tr>
              </thead>
              <tbody>${defectTypeRowsHtml}</tbody>
            </table>
          </div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">按项目名称汇总</h3>
              <div class="card-subtitle">各子项目 Bug 总数、验证通过数、未闭环数与平均账龄</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>项目名称</th>
                  <th>所属端</th>
                  <th>大迭代</th>
                  <th class="num">Bug 数</th>
                  <th class="num">占比</th>
                  <th class="num">验证通过</th>
                  <th class="num">未闭环</th>
                  <th class="num">高优</th>
                  <th class="num">平均账龄</th>
                </tr>
              </thead>
              <tbody>${projectRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 3: Per-Person Bug Distribution -->
    <section class="section" id="sec-person">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon" style="background:var(--indigo-light);color:var(--indigo);">👤</span>每个人的 Bug 数与占比</h2>
      </div>

      <div class="card">
        <div class="note-box">
          <strong>统计口径说明：</strong>每条缺陷优先归属至「修复人」；若修复人为空（如待修复状态），则归属至「处理人」；两者均为空（通常为确认不处理 / 已失效的缺陷）单独归入「未指定」行，确保各项占比之和与总 Bug 数（${summary.totalBugs} 个）完全一致。点击任意姓名可直接跳转到下方明细查看该人员的全部 Bug。
        </div>

        <div class="grid-2" style="margin-bottom:0;">
          <div>
            <div class="card-title" style="margin-bottom:10px;">个人 Bug 数与占比分布（条形图，按端堆叠）</div>
            <div class="chart-box" id="personBarChart"></div>
          </div>
          <div>
            <div class="card-title" style="margin-bottom:10px;">个人 Bug 详细统计表</div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th class="num" style="width:40px;">#</th>
                    <th>人员姓名</th>
                    <th class="num">Bug 数</th>
                    <th class="num">占总数比</th>
                    <th class="num">Web</th>
                    <th class="num">App</th>
                    <th>最高发类型</th>
                    <th class="num">高优</th>
                    <th class="num">未闭环</th>
                    <th class="num">均账龄</th>
                  </tr>
                </thead>
                <tbody>${personRowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 4: Extra QA Quality Insights -->
    <section class="section" id="sec-quality">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon" style="background:var(--teal-light);color:var(--teal);">✦</span>质量复盘拓展维度（状态 · 优先级 · 发现阶段 · 测试提单）</h2>
      </div>

      <div class="grid-3">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">缺陷状态分布</h3>
              <div class="card-subtitle">验证通过率 ${summary.verifiedRate}% · 总闭环率 ${summary.closeRate}%</div>
            </div>
          </div>
          <div class="chart-box" id="statusPieChart"></div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">优先级分布</h3>
              <div class="card-subtitle">监控高优先级缺陷占比</div>
            </div>
          </div>
          <div class="chart-box" id="priorityPieChart"></div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">发现阶段分布</h3>
              <div class="card-subtitle">主干测试 vs 系统测试发现情况</div>
            </div>
          </div>
          <div class="chart-box" id="stagePieChart"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">测试发现人提单统计（按发现 Bug 数）</h3>
            <div class="card-subtitle">展示各位测试同事本迭代发现的缺陷数量与占比</div>
          </div>
        </div>
        <div class="chart-box" id="finderBarChart"></div>
      </div>
    </section>

    <!-- Section 5: Interactive Filterable Bug Details -->
    <section class="section" id="sec-bugs">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon">📋</span>缺陷明细列表</h2>
        <div style="font-size:13px;color:var(--text-secondary);">
          当前显示 <strong id="visibleCount" style="color:var(--primary);">${summary.totalBugs}</strong> / ${summary.totalBugs} 条
        </div>
      </div>

      <div class="card">
        <div class="filter-bar no-print">
          <input type="text" id="filterKeyword" class="filter-input" placeholder="按缺陷标题、编码、备注或姓名搜索..." oninput="applyFilters()" />
          <select id="filterPlatform" class="filter-select" onchange="applyFilters()">
            <option value="">全部端 (${summary.totalBugs})</option>
            <option value="Web端">Web端 (${summary.webBugs})</option>
            <option value="App端">App端 (${summary.appBugs})</option>
            ${summary.otherPlatformBugs > 0 ? `<option value="其他端">其他端 (${summary.otherPlatformBugs})</option>` : ''}
          </select>
          <select id="filterProject" class="filter-select" onchange="applyFilters()">
            <option value="">全部项目</option>
            ${projectOptionsHtml}
          </select>
          <select id="filterType" class="filter-select" onchange="applyFilters()">
            <option value="">全部缺陷类型</option>
            ${typeOptionsHtml}
          </select>
          <select id="filterStatus" class="filter-select" onchange="applyFilters()">
            <option value="">全部状态</option>
            ${statusOptionsHtml}
          </select>
          <select id="filterPerson" class="filter-select" onchange="applyFilters()">
            <option value="">全部归属人员</option>
            ${personOptionsHtml}
          </select>
          <button type="button" class="btn" onclick="resetFilters()">重置筛选</button>
        </div>

        <div class="quick-pills no-print" id="quickPills">
          <button type="button" class="quick-pill active" data-quick="all" onclick="setQuickFilter('all', this)">全部 (${summary.totalBugs})</button>
          <button type="button" class="quick-pill" data-quick="open" onclick="setQuickFilter('open', this)">未闭环 (${summary.openBugs})</button>
          <button type="button" class="quick-pill" data-quick="pendingFix" onclick="setQuickFilter('pendingFix', this)">待修复 (${summary.pendingFixBugs})</button>
          <button type="button" class="quick-pill" data-quick="pendingVerify" onclick="setQuickFilter('pendingVerify', this)">待验证 (${summary.pendingVerifyBugs})</button>
          <button type="button" class="quick-pill" data-quick="high" onclick="setQuickFilter('high', this)">高优先级 (${summary.highPriorityBugs})</button>
          <button type="button" class="quick-pill" data-quick="longAge" onclick="setQuickFilter('longAge', this)">账龄≥3天 (${alerts.longAgeList.length})</button>
          <button type="button" class="quick-pill" data-quick="invalid" onclick="setQuickFilter('invalid', this)">不处理/已失效 (${summary.invalidOrWontFixBugs})</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:44px;">#</th>
                <th style="min-width:280px;">缺陷标题 / 编码</th>
                <th>项目名称 / 端</th>
                <th>缺陷类型</th>
                <th>状态</th>
                <th class="sortable" onclick="toggleSort('priority')">优先级 <span id="sort-priority">↕</span></th>
                <th>修复人 / 处理人</th>
                <th>发现人 / 阶段</th>
                <th class="num sortable" onclick="toggleSort('age')">账龄 <span id="sort-age">↕</span></th>
                <th class="sortable" onclick="toggleSort('foundTime')">发现时间 <span id="sort-foundTime">↕</span></th>
              </tr>
            </thead>
            <tbody id="bugsTableBody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <footer>
      DMP 迭代周会项目汇报系统自动生成 · 独立离线缺陷 HTML 报告 · 生成时间 ${escapeHtml(generatedTimeText)}
    </footer>
  </main>

  <div class="toast" id="toast"></div>
  <div class="chart-tooltip" id="chartTooltip"></div>

  <script>
    const DEFECT_DATA = ${safeJsonForScript(clientPayload)};
    let currentQuickFilter = 'all';
    let sortState = { field: '', dir: 'desc' };
    let filteredBugs = [...DEFECT_DATA.bugs];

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

    function copyOpenReminder() {
      const text = DEFECT_DATA.copyTexts.open || '';
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('已复制未闭环缺陷清单，可直接粘贴到群聊！')).catch(() => fallbackCopy(text));
      } else {
        fallbackCopy(text);
      }
    }

    function fallbackCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('已复制到剪贴板！');
    }

    function statusBadge(s) {
      const str = String(s || '');
      if (str.includes('验证通过') || str.includes('已关闭') || str.includes('已完成')) return 'badge-success';
      if (str.includes('待修复') || str.includes('重新打开') || str.includes('新建')) return 'badge-danger';
      if (str.includes('修复完成') || str.includes('待验证')) return 'badge-warning';
      if (str.includes('不处理') || str.includes('失效') || str.includes('拒绝')) return 'badge-neutral';
      return 'badge-info';
    }

    function priorityBadge(p) {
      const str = String(p || '');
      if (str.includes('高') || str.includes('紧急') || str.includes('致命')) return 'badge-danger';
      if (str.includes('中')) return 'badge-warning';
      return 'badge-neutral';
    }

    function priorityWeight(p) {
      const str = String(p || '');
      if (str.includes('致命') || str.includes('紧急')) return 4;
      if (str.includes('高')) return 3;
      if (str.includes('中')) return 2;
      if (str.includes('低')) return 1;
      return 0;
    }

    function platformBadge(p) {
      if (p === 'Web端') return 'badge-indigo';
      if (p === 'App端') return 'badge-teal';
      return 'badge-neutral';
    }

    function renderBugsTable(list) {
      const tbody = document.getElementById('bugsTableBody');
      document.getElementById('visibleCount').textContent = list.length;

      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="10" class="empty-cell">没有匹配筛选条件的缺陷记录</td></tr>';
        return;
      }

      tbody.innerHTML = list.map((b, idx) => {
        const personDisplay = b.fixer
          ? '<strong>' + esc(b.fixer) + '</strong>' + (b.handler ? '<div class="story-sub">当前处理：' + esc(b.handler) + '</div>' : '')
          : (b.handler ? '<strong>' + esc(b.handler) + '</strong><div class="story-sub">待修复处理人</div>' : '<span class="muted">未指定</span>');

        return '<tr>' +
          '<td class="num muted">' + (idx + 1) + '</td>' +
          '<td>' +
            '<div class="story-title">' + esc(b.title) + '</div>' +
            '<div class="story-sub">' + esc(b.code) + (b.fixedTime ? ' · 修复于 ' + esc(b.fixedTime) : '') + '</div>' +
            (b.remark ? '<div class="remark-note">备注：' + esc(b.remark) + '</div>' : '') +
          '</td>' +
          '<td><span class="project-pill">' + esc(b.project) + '</span> <span class="badge ' + platformBadge(b.platform) + '">' + esc(b.platform) + '</span></td>' +
          '<td><span class="mini-chip">' + esc(b.defectType) + '</span></td>' +
          '<td><span class="badge ' + statusBadge(b.status) + '">' + esc(b.status) + '</span></td>' +
          '<td><span class="badge ' + priorityBadge(b.priority) + '">' + esc(b.priority) + '</span></td>' +
          '<td>' + personDisplay + '</td>' +
          '<td><div>' + esc(b.finder || '-') + '</div><div class="story-sub">' + esc(b.foundStage) + '</div></td>' +
          '<td class="num"><span class="' + (b.age >= 3 ? 'text-danger fw-700' : '') + '">' + b.age + ' 天</span></td>' +
          '<td style="white-space:nowrap;font-size:12px;color:var(--text-secondary);">' + esc(b.foundTime || '-') + '</td>' +
        '</tr>';
      }).join('');
    }

    function applyFilters() {
      const kw = document.getElementById('filterKeyword').value.trim().toLowerCase();
      const platform = document.getElementById('filterPlatform').value;
      const project = document.getElementById('filterProject').value;
      const type = document.getElementById('filterType').value;
      const status = document.getElementById('filterStatus').value;
      const person = document.getElementById('filterPerson').value;

      let list = DEFECT_DATA.bugs.filter(b => {
        if (kw) {
          const hay = (b.title + ' ' + b.code + ' ' + b.remark + ' ' + b.fixer + ' ' + b.handler + ' ' + b.finder).toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        if (platform && b.platform !== platform) return false;
        if (project && b.project !== project) return false;
        if (type && b.defectType !== type) return false;
        if (status && b.status !== status) return false;
        if (person) {
          if (person.startsWith('未指定')) {
            if (b.owners.length > 0) return false;
          } else if (!b.owners.includes(person)) {
            return false;
          }
        }
        if (currentQuickFilter === 'open' && b.isClosed) return false;
        if (currentQuickFilter === 'pendingFix' && !b.isPendingFix) return false;
        if (currentQuickFilter === 'pendingVerify' && !b.isPendingVerify) return false;
        if (currentQuickFilter === 'high' && !b.isHighPriority) return false;
        if (currentQuickFilter === 'longAge' && b.age < 3) return false;
        if (currentQuickFilter === 'invalid' && !b.isInvalidOrWontFix) return false;
        return true;
      });

      if (sortState.field) {
        const dir = sortState.dir === 'asc' ? 1 : -1;
        list = [...list].sort((a, b) => {
          if (sortState.field === 'age') return (a.age - b.age) * dir;
          if (sortState.field === 'priority') return (priorityWeight(a.priority) - priorityWeight(b.priority)) * dir;
          if (sortState.field === 'foundTime') return String(a.foundTime || '').localeCompare(String(b.foundTime || '')) * dir;
          return 0;
        });
      }

      filteredBugs = list;
      renderBugsTable(list);
    }

    function setQuickFilter(type, btn) {
      currentQuickFilter = type;
      document.querySelectorAll('#quickPills .quick-pill').forEach(el => el.classList.remove('active'));
      if (btn) btn.classList.add('active');
      applyFilters();
    }

    function toggleSort(field) {
      if (sortState.field === field) {
        sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
      } else {
        sortState.field = field;
        sortState.dir = 'desc';
      }
      ['priority', 'age', 'foundTime'].forEach(f => {
        const el = document.getElementById('sort-' + f);
        if (!el) return;
        el.textContent = f === sortState.field ? (sortState.dir === 'asc' ? '↑' : '↓') : '↕';
      });
      applyFilters();
    }

    function resetFilters() {
      document.getElementById('filterKeyword').value = '';
      document.getElementById('filterPlatform').value = '';
      document.getElementById('filterProject').value = '';
      document.getElementById('filterType').value = '';
      document.getElementById('filterStatus').value = '';
      document.getElementById('filterPerson').value = '';
      currentQuickFilter = 'all';
      sortState = { field: '', dir: 'desc' };
      document.querySelectorAll('#quickPills .quick-pill').forEach(el => {
        el.classList.toggle('active', el.dataset.quick === 'all');
      });
      ['priority', 'age', 'foundTime'].forEach(f => {
        const el = document.getElementById('sort-' + f);
        if (el) el.textContent = '↕';
      });
      applyFilters();
    }

    function filterByPerson(name) {
      resetFilters();
      document.getElementById('filterPerson').value = name;
      applyFilters();
      document.getElementById('sec-bugs').scrollIntoView({ behavior: 'smooth' });
      showToast('已筛选 ' + name + ' 归属的全部缺陷');
    }

    function filterByKeyword(kw) {
      resetFilters();
      document.getElementById('filterKeyword').value = kw;
      const openBtn = document.querySelector('#quickPills .quick-pill[data-quick="open"]');
      setQuickFilter('open', openBtn);
      document.getElementById('sec-bugs').scrollIntoView({ behavior: 'smooth' });
      showToast('已筛选 ' + kw + ' 相关的未闭环缺陷');
    }

    function exportFilteredCsv() {
      const headers = ['序号', '缺陷编码', '缺陷标题', '项目名称', '所属端', '缺陷类型', '缺陷状态', '优先级', '修复人', '处理人', '发现人', '发现阶段', '账龄', '发现时间', '修复时间', '备注'];
      const rows = filteredBugs.map((b, i) => [
        i + 1, b.code, b.title, b.project, b.platform, b.defectType, b.status, b.priority,
        b.fixer, b.handler, b.finder, b.foundStage, b.age, b.foundTime, b.fixedTime, b.remark
      ]);
      const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const csv = '\\uFEFF' + [headers, ...rows].map(r => r.map(csvCell).join(',')).join('\\r\\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '缺陷明细_筛选结果.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('已导出 ' + filteredBugs.length + ' 条缺陷 CSV');
    }

    // =====================================================================
    // Zero-Dependency Interactive SVG Charts
    // =====================================================================
    const tooltipEl = document.getElementById('chartTooltip');

    function bindTooltips(container) {
      if (!container) return;
      container.querySelectorAll('[data-tip]').forEach(el => {
        el.addEventListener('mouseenter', e => {
          tooltipEl.textContent = el.getAttribute('data-tip');
          tooltipEl.classList.add('show');
          moveTooltip(e);
        });
        el.addEventListener('mousemove', moveTooltip);
        el.addEventListener('mouseleave', () => tooltipEl.classList.remove('show'));
      });
    }

    function moveTooltip(e) {
      const pad = 14;
      let left = e.clientX + pad;
      let top = e.clientY + pad;
      const rect = tooltipEl.getBoundingClientRect();
      if (left + rect.width > window.innerWidth - 12) left = e.clientX - rect.width - pad;
      if (top + rect.height > window.innerHeight - 12) top = e.clientY - rect.height - pad;
      tooltipEl.style.left = Math.max(8, left) + 'px';
      tooltipEl.style.top = Math.max(8, top) + 'px';
    }

    function polarToCartesian(cx, cy, r, angleDeg) {
      const rad = (angleDeg - 90) * Math.PI / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    }

    function describeDonutArc(cx, cy, outerR, innerR, startAngle, endAngle) {
      const sweep = endAngle - startAngle;
      if (sweep >= 359.99) {
        return [
          'M', cx, cy - outerR,
          'A', outerR, outerR, 0, 1, 1, cx, cy + outerR,
          'A', outerR, outerR, 0, 1, 1, cx, cy - outerR,
          'M', cx, cy - innerR,
          'A', innerR, innerR, 0, 1, 0, cx, cy + innerR,
          'A', innerR, innerR, 0, 1, 0, cx, cy - innerR,
          'Z'
        ].join(' ');
      }
      const p1 = polarToCartesian(cx, cy, outerR, endAngle);
      const p2 = polarToCartesian(cx, cy, outerR, startAngle);
      const p3 = polarToCartesian(cx, cy, innerR, startAngle);
      const p4 = polarToCartesian(cx, cy, innerR, endAngle);
      const largeArc = sweep > 180 ? 1 : 0;
      return [
        'M', p1.x.toFixed(2), p1.y.toFixed(2),
        'A', outerR, outerR, 0, largeArc, 0, p2.x.toFixed(2), p2.y.toFixed(2),
        'L', p3.x.toFixed(2), p3.y.toFixed(2),
        'A', innerR, innerR, 0, largeArc, 1, p4.x.toFixed(2), p4.y.toFixed(2),
        'Z'
      ].join(' ');
    }

    function renderDonutChart(containerId, items, centerLabel, centerValue) {
      const container = document.getElementById(containerId);
      if (!container) return;
      const total = items.reduce((s, x) => s + x.value, 0);
      if (!total) {
        container.innerHTML = '<div style="text-align:center;padding:60px 0;color:#94a3b8;">暂无数据</div>';
        return;
      }

      const cx = 140, cy = 98, outerR = 80, innerR = 47;
      let angle = 0;
      const slices = items.map(item => {
        if (item.value <= 0) return '';
        const pct = ((item.value / total) * 100).toFixed(1);
        const sweep = (item.value / total) * 360;
        const start = angle;
        const end = angle + sweep;
        angle = end;
        const path = describeDonutArc(cx, cy, outerR, innerR, start, end);
        const tip = item.label + '：' + item.value + ' 个（占比 ' + pct + '%）';
        return '<path class="svg-interactive" d="' + path + '" fill="' + item.color + '" stroke="#ffffff" stroke-width="2" data-tip="' + esc(tip) + '"></path>';
      }).join('');

      const legend = items.map(item => {
        const pct = ((item.value / total) * 100).toFixed(1);
        return '<span class="svg-legend-item"><span class="svg-legend-dot" style="background:' + item.color + ';"></span>' +
          esc(item.label) + ' <strong>' + item.value + '</strong> (' + pct + '%)</span>';
      }).join('');

      container.innerHTML =
        '<svg class="svg-chart" viewBox="0 0 280 196" role="img">' +
          slices +
          '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="22" font-weight="800" fill="#0f172a">' + esc(centerValue) + '</text>' +
          '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="11.5" fill="#64748b">' + esc(centerLabel) + '</text>' +
        '</svg>' +
        '<div class="svg-legend">' + legend + '</div>';

      bindTooltips(container);
    }

    function renderPersonStackedBars(containerId, persons) {
      const container = document.getElementById(containerId);
      if (!container) return;
      if (!persons.length) {
        container.innerHTML = '<div style="text-align:center;padding:60px 0;color:#94a3b8;">暂无数据</div>';
        return;
      }

      const rowH = 30;
      const padL = 86, padR = 92, padT = 8, padB = 10;
      const W = 560;
      const H = padT + padB + persons.length * rowH;
      const plotW = W - padL - padR;
      const maxVal = Math.max(1, ...persons.map(p => p.count));

      let rowsSvg = '';
      persons.forEach((p, i) => {
        const y = padT + i * rowH;
        const totalW = (p.count / maxVal) * plotW;
        const webW = (p.webCount / maxVal) * plotW;
        const appW = (p.appCount / maxVal) * plotW;
        const otherW = Math.max(0, totalW - webW - appW);
        const label = p.isUnassigned ? '未指定' : p.name.slice(0, 6);
        const tip = p.name + '\\nBug 总数：' + p.count + ' 个（占总数 ' + p.rate + '%）\\nWeb 端：' + p.webCount + ' 个 · App 端：' + p.appCount + ' 个\\n高优先级：' + p.highCount + ' 个 · 未闭环：' + p.openCount + ' 个\\n平均账龄：' + p.avgAge + ' 天';
        const clickAttr = p.isUnassigned ? '' : ' onclick="filterByPerson(\\'' + esc(p.name) + '\\')"';

        rowsSvg += '<text x="' + (padL - 8) + '" y="' + (y + 18) + '" text-anchor="end" font-size="12" font-weight="' + (p.isUnassigned ? '400' : '600') + '" fill="' + (p.isUnassigned ? '#94a3b8' : '#334155') + '">' + esc(label) + '</text>';
        rowsSvg += '<rect x="' + padL + '" y="' + (y + 5) + '" width="' + plotW + '" height="18" rx="4" fill="#f1f5f9"/>';

        let curX = padL;
        if (p.webCount > 0) {
          rowsSvg += '<rect class="svg-interactive"' + clickAttr + ' x="' + curX.toFixed(1) + '" y="' + (y + 5) + '" width="' + Math.max(2, webW).toFixed(1) + '" height="18" rx="3" fill="#4f46e5" data-tip="' + esc(tip) + '"/>';
          curX += webW;
        }
        if (p.appCount > 0) {
          rowsSvg += '<rect class="svg-interactive"' + clickAttr + ' x="' + curX.toFixed(1) + '" y="' + (y + 5) + '" width="' + Math.max(2, appW).toFixed(1) + '" height="18" rx="3" fill="#14b8a6" data-tip="' + esc(tip) + '"/>';
          curX += appW;
        }
        if (otherW > 0.5) {
          rowsSvg += '<rect class="svg-interactive"' + clickAttr + ' x="' + curX.toFixed(1) + '" y="' + (y + 5) + '" width="' + Math.max(2, otherW).toFixed(1) + '" height="18" rx="3" fill="#94a3b8" data-tip="' + esc(tip) + '"/>';
        }

        rowsSvg += '<text x="' + (padL + totalW + 7).toFixed(1) + '" y="' + (y + 18) + '" font-size="11.5" font-weight="700" fill="#1e293b">' + p.count + ' (' + p.rate + '%)</text>';
      });

      const legend =
        '<span class="svg-legend-item"><span class="svg-legend-dot" style="background:#4f46e5;"></span>Web 端</span>' +
        '<span class="svg-legend-item"><span class="svg-legend-dot" style="background:#14b8a6;"></span>App 端</span>' +
        '<span class="svg-legend-item"><span class="svg-legend-dot" style="background:#94a3b8;"></span>其他端</span>';

      container.innerHTML =
        '<div class="svg-legend" style="margin-top:0;margin-bottom:8px;">' + legend + '</div>' +
        '<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + rowsSvg + '</svg>';

      bindTooltips(container);
    }

    function renderSimpleHorizontalBars(containerId, items, color) {
      const container = document.getElementById(containerId);
      if (!container) return;
      if (!items.length) {
        container.innerHTML = '<div style="text-align:center;padding:40px 0;color:#94a3b8;">暂无数据</div>';
        return;
      }

      const rowH = 28;
      const padL = 78, padR = 96, padT = 6, padB = 6;
      const W = 720;
      const H = padT + padB + items.length * rowH;
      const plotW = W - padL - padR;
      const maxVal = Math.max(1, ...items.map(x => x.count));

      let rowsSvg = '';
      items.forEach((item, i) => {
        const y = padT + i * rowH;
        const w = (item.count / maxVal) * plotW;
        const tip = item.label + '：发现 ' + item.count + ' 个缺陷（占总数 ' + item.rate + '%）';
        rowsSvg += '<text x="' + (padL - 8) + '" y="' + (y + 17) + '" text-anchor="end" font-size="12" font-weight="600" fill="#334155">' + esc(item.label.slice(0, 6)) + '</text>';
        rowsSvg += '<rect x="' + padL + '" y="' + (y + 5) + '" width="' + plotW + '" height="16" rx="4" fill="#f1f5f9"/>';
        rowsSvg += '<rect class="svg-interactive" x="' + padL + '" y="' + (y + 5) + '" width="' + Math.max(4, w).toFixed(1) + '" height="16" rx="4" fill="' + color + '" data-tip="' + esc(tip) + '"/>';
        rowsSvg += '<text x="' + (padL + w + 8).toFixed(1) + '" y="' + (y + 17) + '" font-size="11.5" font-weight="700" fill="#334155">' + item.count + ' (' + item.rate + '%)</text>';
      });

      container.innerHTML = '<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + rowsSvg + '</svg>';
      bindTooltips(container);
    }

    function initAllCharts() {
      // 1. Platform Donut (Web vs App)
      const platColors = { 'Web端': '#4f46e5', 'App端': '#14b8a6', '其他端': '#94a3b8' };
      renderDonutChart(
        'platformPieChart',
        DEFECT_DATA.platformStats.map(p => ({ label: p.label, value: p.count, color: platColors[p.label] || '#64748b' })),
        'Bug 总数',
        String(DEFECT_DATA.summary.totalBugs)
      );

      // 2. Defect Type Donut
      const typePalette = ['#e11d48', '#f59e0b', '#6366f1', '#0ea5e9', '#10b981', '#8b5cf6', '#ec4899', '#64748b'];
      renderDonutChart(
        'defectTypePieChart',
        DEFECT_DATA.defectTypeStats.map((t, i) => ({ label: t.label, value: t.count, color: typePalette[i % typePalette.length] })),
        '缺陷类型',
        DEFECT_DATA.defectTypeStats.length + '类'
      );

      // 3. Per-person stacked horizontal bars
      renderPersonStackedBars('personBarChart', DEFECT_DATA.personStats);

      // 4. Status Donut
      const statusPalette = ['#22c55e', '#94a3b8', '#ef4444', '#f59e0b', '#64748b', '#3b82f6'];
      renderDonutChart(
        'statusPieChart',
        DEFECT_DATA.charts.statusStats.map((s, i) => ({ label: s.label, value: s.count, color: statusPalette[i % statusPalette.length] })),
        '闭环率',
        DEFECT_DATA.summary.closeRate + '%'
      );

      // 5. Priority Donut
      const priColor = p => (p.includes('高') || p.includes('紧急') ? '#ef4444' : p.includes('中') ? '#f59e0b' : '#38bdf8');
      renderDonutChart(
        'priorityPieChart',
        DEFECT_DATA.charts.priorityStats.map(p => ({ label: p.label, value: p.count, color: priColor(p.label) })),
        '高优占比',
        DEFECT_DATA.summary.highPriorityRate + '%'
      );

      // 6. Found Stage Donut
      const stagePalette = ['#6366f1', '#14b8a6', '#f97316', '#ec4899', '#94a3b8'];
      renderDonutChart(
        'stagePieChart',
        DEFECT_DATA.charts.stageStats.map((s, i) => ({ label: s.label, value: s.count, color: stagePalette[i % stagePalette.length] })),
        '发现阶段',
        String(DEFECT_DATA.summary.totalBugs)
      );

      // 7. Finder Bar Chart
      renderSimpleHorizontalBars('finderBarChart', DEFECT_DATA.charts.finderStats, '#0ea5e9');
    }

    renderBugsTable(DEFECT_DATA.bugs);
    initAllCharts();
  </script>
</body>
</html>`;
}

module.exports = {
  generateDefectReportHtml,
};
