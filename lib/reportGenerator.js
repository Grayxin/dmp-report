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
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${h}:${min}:${sec}`;
}

function statusBadgeClass(status) {
  const s = String(status || '');
  if (s.includes('提测完成') || s.includes('已完成') || s.includes('已上线') || s.includes('测试完成')) {
    return 'badge-success';
  }
  if (s.includes('开发中') || s.includes('测试中')) {
    return 'badge-info';
  }
  if (s.includes('已讲解') || s.includes('评审')) {
    return 'badge-purple';
  }
  if (s.includes('计划')) {
    return 'badge-neutral';
  }
  return 'badge-neutral';
}

function renderTagChips(tagsStr) {
  if (!tagsStr) return '<span class="muted">-</span>';
  const parts = String(tagsStr)
    .split(/[;；,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return '<span class="muted">-</span>';
  return parts
    .map((t) => {
      if (t.includes('研发自测')) {
        return `<span class="tag tag-selftest">${escapeHtml(t)}</span>`;
      }
      if (t.includes('L4') || t.includes('高')) {
        return `<span class="tag tag-high">${escapeHtml(t)}</span>`;
      }
      if (t.includes('L3') || t.includes('中')) {
        return `<span class="tag tag-mid">${escapeHtml(t)}</span>`;
      }
      return `<span class="tag tag-default">${escapeHtml(t)}</span>`;
    })
    .join('');
}

/**
 * Generate a 100% self-contained standalone HTML weekly report.
 */
function generateReportHtml(data) {
  const { meta, summary, projectStats, iterationStats, alerts, charts, stories } = data;
  const generatedTimeText = formatDateTimeCN(meta.generatedAt);
  const fileNamesText = meta.files.map((f) => `${f.filename} (${f.rowCount}条)`).join('、');

  // Build quick copy text for missing plan test dates
  const missingReminderLines = [
    `【${meta.reportTitle} - 提测时间待补全提醒】`,
    `共有 ${alerts.missingPlanTestStories.length} 个用户故事尚未填写「计划提测完成时间」，请相关开发同事尽快补充：`,
    ...alerts.missingPlanTestDevelopers.map((dev) => {
      const titles = dev.stories.map((s) => `[${s.project}] ${s.name}`).join('；');
      return `@${dev.name} (${dev.count}条)：${titles}`;
    }),
  ];
  if (alerts.unassignedMissingCount > 0) {
    missingReminderLines.push(`另有 ${alerts.unassignedMissingCount} 条故事未分配开发人员，请项目负责人确认。`);
  }
  const missingReminderText = missingReminderLines.join('\n');

  // Build quick copy text for overdue stories
  const overdueReminderText = alerts.overdueStories.length
    ? [
        `【${meta.reportTitle} - 已逾期未提测跟进提醒（基准日：${meta.referenceDate}）】`,
        `共有 ${alerts.overdueStories.length} 个用户故事已超过计划提测时间尚未提测：`,
        ...alerts.overdueStories.map(
          (s) =>
            `- [${s.project}] ${s.name}｜计划提测：${s.planTestDate}（逾期${s.overdueDays}天）｜状态：${s.status}｜开发：${
              s.developersRaw || '未分配'
            }`
        ),
      ].join('\n')
    : '';

  // Render Project Stats Rows
  const projectRowsHtml = projectStats
    .map(
      (p) => `
      <tr>
        <td><strong>${escapeHtml(p.project)}</strong></td>
        <td><span class="badge badge-indigo">${escapeHtml(p.iterationLabel)}</span></td>
        <td class="num"><strong>${p.total}</strong></td>
        <td class="num">${p.shareRate}%</td>
        <td class="num">${p.internalBuild} <span class="muted">(${p.internalBuildRate}%)</span></td>
        <td class="num">${p.devSelfTest} <span class="muted">(${p.devSelfTestRate}%)</span></td>
        <td class="num ${p.missingPlanTest > 0 ? 'text-danger fw-600' : ''}">${p.missingPlanTest} <span class="muted">(${p.missingPlanTestRate}%)</span></td>
        <td class="num text-success">${p.submitted} <span class="muted">(${p.submittedRate}%)</span></td>
      </tr>`
    )
    .join('');

  // Render Iteration Stats Rows
  const iterationRowsHtml = iterationStats
    .map(
      (it) => `
      <tr>
        <td>
          <div class="fw-700">${escapeHtml(it.label)}</div>
          <div class="sub-projects">${it.projects.map((p) => `<span class="mini-chip">${escapeHtml(p)}</span>`).join('')}</div>
        </td>
        <td class="num"><strong>${it.total}</strong></td>
        <td class="num">
          <div><strong>${it.internalBuild}</strong> <span class="pct-pill pct-indigo">${it.internalBuildRate}%</span></div>
        </td>
        <td class="num">
          <div><strong class="${it.missingPlanTest > 0 ? 'text-danger' : ''}">${it.missingPlanTest}</strong> <span class="pct-pill ${
        it.missingPlanTest > 0 ? 'pct-danger' : 'pct-success'
      }">${it.missingPlanTestRate}%</span></div>
        </td>
        <td class="num">
          <div><strong>${it.devSelfTest}</strong> <span class="pct-pill pct-teal">${it.devSelfTestRate}%</span></div>
        </td>
        <td class="num">
          <div><strong class="text-success">${it.submitted}</strong> <span class="pct-pill pct-success">${it.submittedRate}%</span></div>
        </td>
        <td class="num">${it.latestPlanTestDate ? `<span class="date-chip">${escapeHtml(it.latestPlanTestDate)}</span>` : '<span class="muted">-</span>'}</td>
      </tr>`
    )
    .join('');

  // Render Missing Plan Test Developers chips
  const missingDevChipsHtml =
    alerts.missingPlanTestDevelopers.length > 0
      ? alerts.missingPlanTestDevelopers
          .map(
            (d) =>
              `<button type="button" class="dev-alert-chip" onclick="filterByDeveloper('${escapeHtml(d.name)}')" title="点击在下方明细中筛选 ${escapeHtml(
                d.name
              )}">
                <span class="dev-avatar">${escapeHtml(d.name.slice(-1))}</span>
                <span>${escapeHtml(d.name)}</span>
                <span class="dev-count">${d.count}条</span>
              </button>`
          )
          .join('') +
        (alerts.unassignedMissingCount > 0
          ? `<span class="dev-alert-chip dev-unassigned">未分配开发 <span class="dev-count">${alerts.unassignedMissingCount}条</span></span>`
          : '')
      : '<span class="text-success">全部用户故事均已填写计划提测完成时间！</span>';

  // Render Missing Plan Test Stories rows
  const missingStoriesHtml = alerts.missingPlanTestStories.length
    ? alerts.missingPlanTestStories
        .map(
          (s, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          <div class="story-title">${escapeHtml(s.name)}</div>
          <div class="story-sub">${escapeHtml(s.code)} ${s.isInternalBuild ? '<span class="mini-badge mini-internal">内建需求</span>' : ''} ${
            s.isDevSelfTest ? '<span class="mini-badge mini-selftest">研发自测</span>' : ''
          }</div>
        </td>
        <td><span class="project-pill">${escapeHtml(s.project)}</span></td>
        <td><span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(s.status)}</span></td>
        <td><strong>${escapeHtml(s.developersRaw || '未分配')}</strong></td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="5" class="empty-cell">太棒了！所有用户故事都已填写计划提测完成时间。</td></tr>`;

  // Render Latest Plan Test Date Stories rows
  const latestStoriesHtml = alerts.latestPlanTestStories.length
    ? alerts.latestPlanTestStories
        .map(
          (s, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          <div class="story-title">${escapeHtml(s.name)}</div>
          <div class="story-sub">${escapeHtml(s.code)}</div>
        </td>
        <td><span class="project-pill">${escapeHtml(s.project)}</span></td>
        <td><span class="date-chip date-latest">${escapeHtml(s.planTestDate)}</span></td>
        <td><span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(s.status)}</span></td>
        <td>${renderTagChips(s.tags)}</td>
        <td><strong>${escapeHtml(s.developersRaw || '未分配')}</strong></td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="7" class="empty-cell">暂无包含计划提测完成时间的用户故事。</td></tr>`;

  // Render Overdue Stories rows
  const overdueStoriesHtml = alerts.overdueStories.length
    ? alerts.overdueStories
        .map(
          (s, idx) => `
      <tr>
        <td class="num muted">${idx + 1}</td>
        <td>
          <div class="story-title">${escapeHtml(s.name)}</div>
          <div class="story-sub">${escapeHtml(s.code)}</div>
        </td>
        <td><span class="project-pill">${escapeHtml(s.project)}</span></td>
        <td><span class="date-chip date-overdue">${escapeHtml(s.planTestDate)}</span></td>
        <td class="num"><span class="badge badge-danger">逾期 ${s.overdueDays} 天</span></td>
        <td><span class="badge ${statusBadgeClass(s.status)}">${escapeHtml(s.status)}</span></td>
        <td><strong>${escapeHtml(s.developersRaw || '未分配')}</strong></td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="7" class="empty-cell">当前基准日期（${escapeHtml(meta.referenceDate)}）下无逾期未提测故事。</td></tr>`;

  // Iteration selector buttons for Pie/Doughnut charts
  const iterationSelectorHtml =
    iterationStats.length > 0
      ? [
          `<button type="button" class="iter-tab active" data-iter="__ALL__" onclick="selectIterationChart('__ALL__', this)">全部汇总 (${summary.totalStories})</button>`,
          ...iterationStats.map(
            (it) =>
              `<button type="button" class="iter-tab" data-iter="${escapeHtml(it.key)}" onclick="selectIterationChart('${escapeHtml(
                it.key
              )}', this)">${escapeHtml(it.label)} (${it.total})</button>`
          ),
        ].join('')
      : '';

  // Dropdown options for story table filter
  const projectOptionsHtml = projectStats
    .map((p) => `<option value="${escapeHtml(p.project)}">${escapeHtml(p.project)} (${p.total})</option>`)
    .join('');

  const iterationOptionsHtml = iterationStats
    .map((it) => `<option value="${escapeHtml(it.key)}">${escapeHtml(it.label)} (${it.total})</option>`)
    .join('');

  const devOptionsHtml = charts.developerStats
    .map((d) => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name)} (${d.storyCount})</option>`)
    .join('');

  const clientPayload = {
    meta,
    summary,
    projectStats,
    iterationStats,
    alerts: {
      latestPlanTestDate: alerts.latestPlanTestDate,
      missingCount: alerts.missingPlanTestStories.length,
      overdueCount: alerts.overdueStories.length,
    },
    charts,
    stories,
    copyTexts: {
      missing: missingReminderText,
      overdue: overdueReminderText,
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
      --bg: #f4f6fb;
      --surface: #ffffff;
      --surface-soft: #f8fafc;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-secondary: #475569;
      --text-muted: #94a3b8;
      --primary: #4f46e5;
      --primary-light: #eef2ff;
      --indigo: #6366f1;
      --teal: #0d9488;
      --teal-light: #f0fdfa;
      --success: #16a34a;
      --success-light: #f0fdf4;
      --warning: #d97706;
      --warning-light: #fffbeb;
      --danger: #dc2626;
      --danger-light: #fef2f2;
      --purple: #7c3aed;
      --purple-light: #f5f3ff;
      --radius: 14px;
      --radius-sm: 8px;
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

    /* Top Sticky Navigation */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: rgba(255, 255, 255, 0.92);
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
      color: var(--text);
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: linear-gradient(135deg, #4f46e5, #06b6d4);
      box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.15);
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
    .topbar-actions {
      display: flex;
      gap: 8px;
    }

    .container {
      max-width: 1440px;
      margin: 0 auto;
      padding: 24px 24px 64px;
    }

    /* Hero Header */
    .hero {
      background: linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #1e40af 100%);
      color: #ffffff;
      border-radius: 18px;
      padding: 28px 32px;
      margin-bottom: 24px;
      box-shadow: 0 10px 28px rgba(30, 27, 75, 0.18);
      position: relative;
      overflow: hidden;
    }
    .hero::after {
      content: "";
      position: absolute;
      right: -60px;
      top: -60px;
      width: 260px;
      height: 260px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(99, 102, 241, 0.35), transparent 70%);
      pointer-events: none;
    }
    .hero-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
    }
    .hero h1 {
      margin: 0 0 8px;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 13px;
      color: rgba(255, 255, 255, 0.82);
    }
    .hero-meta span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: rgba(255, 255, 255, 0.1);
      padding: 4px 10px;
      border-radius: 999px;
    }

    /* KPI Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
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
      transition: transform 0.15s, box-shadow 0.15s;
    }
    .kpi-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
    }
    .kpi-card::before {
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: var(--accent, var(--primary));
    }
    .kpi-label {
      font-size: 12px;
      color: var(--text-secondary);
      font-weight: 600;
      margin-bottom: 6px;
    }
    .kpi-value {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.15;
      color: var(--text);
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .kpi-sub {
      margin-top: 6px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .kpi-pct {
      font-size: 13px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--primary-light);
      color: var(--primary);
    }

    /* Section Headings */
    .section {
      margin-bottom: 30px;
      scroll-margin-top: 72px;
    }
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

    /* Cards & Panels */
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
    .card-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .card-subtitle {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 2px;
    }

    /* Alert Styling */
    .alert-card-danger {
      border-left: 4px solid var(--danger);
    }
    .alert-card-purple {
      border-left: 4px solid var(--purple);
    }
    .alert-card-warning {
      border-left: 4px solid var(--warning);
    }
    .alert-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      padding: 12px 16px;
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .alert-banner-danger {
      background: var(--danger-light);
      color: #991b1b;
      border: 1px solid #fecaca;
    }
    .alert-banner-purple {
      background: var(--purple-light);
      color: #5b21b6;
      border: 1px solid #ddd6fe;
    }
    .alert-banner-warning {
      background: var(--warning-light);
      color: #92400e;
      border: 1px solid #fde68a;
    }

    .dev-chips-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
      align-items: center;
    }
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
      transition: all 0.15s;
    }
    .dev-alert-chip:hover {
      background: #fee2e2;
      transform: translateY(-1px);
    }
    .dev-avatar {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #ef4444;
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
    }
    .dev-count {
      background: #fef2f2;
      color: #dc2626;
      border-radius: 999px;
      padding: 1px 7px;
      font-size: 11px;
    }
    .dev-unassigned {
      border-color: #cbd5e1;
      color: #475569;
      padding-left: 11px;
      cursor: default;
    }

    /* Grids for Charts */
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      margin-bottom: 18px;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 18px;
      margin-bottom: 18px;
    }
    @media (max-width: 1080px) {
      .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 820px) {
      .grid-2, .grid-3 { grid-template-columns: 1fr; }
    }

    .chart-box {
      position: relative;
      min-height: 270px;
      width: 100%;
    }
    .chart-box-tall {
      position: relative;
      min-height: 310px;
      width: 100%;
    }
    .chart-box-pie {
      position: relative;
      min-height: 230px;
      width: 100%;
    }
    .svg-chart {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }
    .svg-legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px 16px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .svg-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .svg-legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      flex-shrink: 0;
    }
    .svg-interactive {
      transition: opacity 0.15s, transform 0.15s;
      cursor: pointer;
    }
    .svg-interactive:hover {
      opacity: 0.84;
    }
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
      max-width: 280px;
      white-space: pre-line;
    }
    .chart-tooltip.show {
      opacity: 1;
    }

    /* Iteration Selector Tabs */
    .iter-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .iter-tab {
      border: 1px solid var(--border);
      background: var(--surface-soft);
      color: var(--text-secondary);
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
    }
    .iter-tab:hover {
      border-color: var(--primary);
      color: var(--primary);
    }
    .iter-tab.active {
      background: var(--primary);
      border-color: var(--primary);
      color: #fff;
    }

    /* Tables */
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      background: #fff;
    }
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
    thead th.sortable {
      cursor: pointer;
    }
    thead th.sortable:hover {
      color: var(--primary);
      background: #f1f5f9;
    }
    tbody td {
      padding: 10px 12px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
    }
    tbody tr:last-child td {
      border-bottom: none;
    }
    tbody tr:hover {
      background: #f8fafc;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    th.num {
      text-align: right;
    }
    .empty-cell {
      text-align: center;
      padding: 28px !important;
      color: var(--text-secondary);
    }

    /* Badges & Tags */
    .story-title {
      font-weight: 600;
      color: var(--text);
      line-height: 1.4;
    }
    .story-sub {
      font-size: 11.5px;
      color: var(--text-muted);
      margin-top: 3px;
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .badge-success { background: var(--success-light); color: var(--success); }
    .badge-info { background: #eff6ff; color: #2563eb; }
    .badge-purple { background: var(--purple-light); color: var(--purple); }
    .badge-indigo { background: var(--primary-light); color: var(--primary); }
    .badge-danger { background: var(--danger-light); color: var(--danger); }
    .badge-warning { background: var(--warning-light); color: var(--warning); }
    .badge-neutral { background: #f1f5f9; color: #475569; }

    .mini-badge {
      font-size: 10.5px;
      padding: 1px 6px;
      border-radius: 4px;
      font-weight: 600;
    }
    .mini-internal { background: #eef2ff; color: #4338ca; }
    .mini-selftest { background: #f0fdfa; color: #0f766e; }
    .mini-latest { background: #f5f3ff; color: #6d28d9; }
    .mini-overdue { background: #fef2f2; color: #b91c1c; }

    .sub-projects {
      margin-top: 4px;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .mini-chip {
      font-size: 11px;
      background: #f1f5f9;
      color: #475569;
      padding: 1px 7px;
      border-radius: 5px;
    }
    .project-pill {
      display: inline-block;
      background: #f1f5f9;
      color: #334155;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }

    .tag {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 11.5px;
      margin: 2px 4px 2px 0;
      white-space: nowrap;
    }
    .tag-selftest { background: #ccfbf1; color: #0f766e; font-weight: 600; }
    .tag-high { background: #ffedd5; color: #c2410c; font-weight: 600; }
    .tag-mid { background: #e0f2fe; color: #0369a1; }
    .tag-default { background: #f1f5f9; color: #475569; }

    .pct-pill {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 5px;
      margin-left: 4px;
    }
    .pct-indigo { background: var(--primary-light); color: var(--primary); }
    .pct-danger { background: var(--danger-light); color: var(--danger); }
    .pct-teal { background: var(--teal-light); color: var(--teal); }
    .pct-success { background: var(--success-light); color: var(--success); }

    .date-chip {
      display: inline-block;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12.5px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #1e293b;
      white-space: nowrap;
    }
    .date-missing { background: #fee2e2; color: #b91c1c; }
    .date-latest { background: #ede9fe; color: #6d28d9; }
    .date-overdue { background: #ffedd5; color: #c2410c; }

    /* Filter Toolbar */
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
      padding: 0 12px;
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      font-size: 13px;
      background: #fff;
      color: var(--text);
      outline: none;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .filter-input {
      min-width: 240px;
      flex: 1 1 240px;
    }
    .filter-select {
      min-width: 170px;
    }
    .filter-input:focus, .filter-select:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.12);
    }

    .quick-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      align-items: center;
      margin-bottom: 14px;
    }
    .quick-pill {
      border: 1px solid var(--border);
      background: #fff;
      color: var(--text-secondary);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
    }
    .quick-pill:hover {
      border-color: var(--primary);
      color: var(--primary);
    }
    .quick-pill.active {
      background: var(--primary);
      border-color: var(--primary);
      color: #fff;
    }

    /* Buttons */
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
      transition: all 0.15s;
      white-space: nowrap;
    }
    .btn:hover {
      background: #f8fafc;
      border-color: var(--primary);
      color: var(--primary);
    }
    .btn-primary {
      background: var(--primary);
      border-color: var(--primary);
      color: #fff;
    }
    .btn-primary:hover {
      background: #4338ca;
      color: #fff;
    }
    .btn-danger-outline {
      border-color: #fca5a5;
      color: #b91c1c;
      background: #fff;
    }
    .btn-danger-outline:hover {
      background: #fef2f2;
      border-color: #ef4444;
      color: #991b1b;
    }

    .text-danger { color: var(--danger); }
    .text-success { color: var(--success); }
    .muted { color: var(--text-muted); }
    .fw-600 { font-weight: 600; }
    .fw-700 { font-weight: 700; }

    .pie-summary-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 8px;
      padding-top: 10px;
      border-top: 1px dashed var(--border);
      font-size: 12.5px;
      color: var(--text-secondary);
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
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
      opacity: 0;
      transform: translateY(10px);
      pointer-events: none;
      transition: all 0.22s ease;
      z-index: 200;
    }
    .toast.show {
      opacity: 1;
      transform: translateY(0);
    }

    footer {
      text-align: center;
      color: var(--text-muted);
      font-size: 12px;
      margin-top: 40px;
    }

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
      <a href="#sec-overview">核心总览</a>
      <a href="#sec-alerts">风险提醒</a>
      <a href="#sec-stats">统计与图表</a>
      <a href="#sec-insights">状态与复杂度</a>
      <a href="#sec-stories">用户故事明细</a>
    </div>
    <div class="topbar-actions">
      <button type="button" class="btn" onclick="exportFilteredCsv()">导出明细 CSV</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">打印 / 存为 PDF</button>
    </div>
  </nav>

  <main class="container">
    <!-- Hero Header -->
    <section class="hero" id="sec-overview">
      <div class="hero-top">
        <div>
          <h1>${escapeHtml(meta.reportTitle)}</h1>
          <div class="hero-meta">
            <span>生成时间：${escapeHtml(generatedTimeText)}</span>
            <span>统计基准日：${escapeHtml(meta.referenceDate)}</span>
            <span>数据来源：${escapeHtml(fileNamesText)}</span>
            ${
              meta.duplicateCount > 0
                ? `<span>已自动按编码去重：${meta.duplicateCount} 条</span>`
                : ''
            }
          </div>
        </div>
      </div>
    </section>

    <!-- KPI Cards -->
    <section class="kpi-grid">
      <div class="kpi-card" style="--accent: #4f46e5;">
        <div class="kpi-label">用户故事总数</div>
        <div class="kpi-value">${summary.totalStories}</div>
        <div class="kpi-sub">覆盖 <strong>${summary.totalIterations}</strong> 个大迭代 / <strong>${summary.totalProjects}</strong> 个项目</div>
      </div>
      <div class="kpi-card" style="--accent: #6366f1;">
        <div class="kpi-label">【内建需求】</div>
        <div class="kpi-value">${summary.totalInternalBuild} <span class="kpi-pct">${summary.internalBuildRate}%</span></div>
        <div class="kpi-sub">非内建需求 ${summary.totalStories - summary.totalInternalBuild} 个</div>
      </div>
      <div class="kpi-card" style="--accent: #0d9488;">
        <div class="kpi-label">研发自测</div>
        <div class="kpi-value">${summary.totalDevSelfTest} <span class="kpi-pct" style="background:var(--teal-light);color:var(--teal);">${summary.devSelfTestRate}%</span></div>
        <div class="kpi-sub">需测试介入 / 非自测 ${summary.totalStories - summary.totalDevSelfTest} 个</div>
      </div>
      <div class="kpi-card" style="--accent: ${summary.totalMissingPlanTest > 0 ? '#dc2626' : '#16a34a'};">
        <div class="kpi-label">未填计划提测时间</div>
        <div class="kpi-value" style="color:${summary.totalMissingPlanTest > 0 ? 'var(--danger)' : 'var(--success)'};">${summary.totalMissingPlanTest} <span class="kpi-pct" style="background:${
    summary.totalMissingPlanTest > 0 ? 'var(--danger-light)' : 'var(--success-light)'
  };color:${summary.totalMissingPlanTest > 0 ? 'var(--danger)' : 'var(--success)'};">${summary.missingPlanTestRate}%</span></div>
        <div class="kpi-sub">涉及 <strong>${alerts.missingPlanTestDevelopers.length}</strong> 位开发人员</div>
      </div>
      <div class="kpi-card" style="--accent: #16a34a;">
        <div class="kpi-label">已提测完成</div>
        <div class="kpi-value" style="color:var(--success);">${summary.totalSubmitted} <span class="kpi-pct" style="background:var(--success-light);color:var(--success);">${summary.submittedRate}%</span></div>
        <div class="kpi-sub">已逾期未提测：<strong class="${summary.totalOverdue > 0 ? 'text-danger' : ''}">${summary.totalOverdue}</strong> 个</div>
      </div>
      <div class="kpi-card" style="--accent: #7c3aed;">
        <div class="kpi-label">最晚计划提测时间</div>
        <div class="kpi-value" style="font-size:22px;color:var(--purple);">${escapeHtml(summary.latestPlanTestDate || '暂无')}</div>
        <div class="kpi-sub">当日共 <strong>${alerts.latestPlanTestStories.length}</strong> 个用户故事待收口</div>
      </div>
    </section>

    <!-- Section 1: Alerts & Risk Reminders -->
    <section class="section" id="sec-alerts">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon" style="background:var(--danger-light);color:var(--danger);">!</span>重点提醒区域（周会优先跟进）</h2>
      </div>

      <!-- Alert 1: Missing Planned Test Date -->
      <div class="card alert-card-danger">
        <div class="card-header">
          <div>
            <h3 class="card-title">未填写「计划提测完成时间」的用户故事（${alerts.missingPlanTestStories.length} 个 / 占比 ${summary.missingPlanTestRate}%）</h3>
            <div class="card-subtitle">请以下开发人员尽快在系统中补齐计划提测完成时间（点击人名可快速跳转至明细筛选）</div>
          </div>
          ${
            alerts.missingPlanTestStories.length > 0
              ? `<button type="button" class="btn btn-danger-outline no-print" onclick="copyReminder('missing')">一键复制催办名单</button>`
              : ''
          }
        </div>

        <div class="alert-banner alert-banner-danger">
          <div><strong>待补全开发人员名单（共 ${alerts.missingPlanTestDevelopers.length} 人）：</strong></div>
          <div style="font-size:12.5px;">共 ${alerts.missingPlanTestStories.length} 条记录缺少计划提测完成时间</div>
        </div>

        <div class="dev-chips-wrap">
          ${missingDevChipsHtml}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th>用户故事名称</th>
                <th>所属项目</th>
                <th>当前状态</th>
                <th>开发人员名称</th>
              </tr>
            </thead>
            <tbody>
              ${missingStoriesHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Alert 2: Latest Planned Test Date -->
      <div class="card alert-card-purple">
        <div class="card-header">
          <div>
            <h3 class="card-title">最晚计划提测完成时间预警：${escapeHtml(alerts.latestPlanTestDate || '无有效日期')}</h3>
            <div class="card-subtitle">关键路径节点：以下 ${alerts.latestPlanTestStories.length} 个用户故事的计划提测时间最晚，直接决定本迭代提测收口时间</div>
          </div>
          ${
            summary.earliestPlanTestDate && summary.latestPlanTestDate
              ? `<span class="badge badge-purple">提测时间跨度：${escapeHtml(summary.earliestPlanTestDate)} ~ ${escapeHtml(summary.latestPlanTestDate)}</span>`
              : ''
          }
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th>用户故事名称</th>
                <th>所属项目</th>
                <th>计划提测时间</th>
                <th>状态</th>
                <th>用户故事标签</th>
                <th>开发人员名称</th>
              </tr>
            </thead>
            <tbody>
              ${latestStoriesHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Alert 3: Overdue Stories (Extra Value) -->
      <div class="card alert-card-warning">
        <div class="card-header">
          <div>
            <h3 class="card-title">已逾期未提测提醒（${alerts.overdueStories.length} 个，基准日 ${escapeHtml(meta.referenceDate)}）</h3>
            <div class="card-subtitle">计划提测完成时间早于基准日，且尚未标记提测完成的用户故事（额外风险识别）</div>
          </div>
          ${
            alerts.overdueStories.length > 0
              ? `<button type="button" class="btn no-print" onclick="copyReminder('overdue')">一键复制逾期清单</button>`
              : ''
          }
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th>用户故事名称</th>
                <th>所属项目</th>
                <th>计划提测时间</th>
                <th class="num">逾期天数</th>
                <th>当前状态</th>
                <th>开发人员名称</th>
              </tr>
            </thead>
            <tbody>
              ${overdueStoriesHtml}
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Section 2: Statistics & Visual Charts -->
    <section class="section" id="sec-stats">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon">📊</span>统计数据与可视化分析</h2>
      </div>

      <!-- 2.1 Group by Project -->
      <div class="grid-2">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">按所属项目分组统计</h3>
              <div class="card-subtitle">各所属项目的用户故事合计、内建需求、研发自测与提测汇总</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>所属项目</th>
                  <th>大迭代</th>
                  <th class="num">故事数</th>
                  <th class="num">占比</th>
                  <th class="num">内建需求</th>
                  <th class="num">研发自测</th>
                  <th class="num">未填提测</th>
                  <th class="num">已提测</th>
                </tr>
              </thead>
              <tbody>
                ${projectRowsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">所属项目用户故事数量对比（条形图）</h3>
              <div class="card-subtitle">直观对比各项目总故事数、内建需求与研发自测分布</div>
            </div>
          </div>
          <div class="chart-box" id="projectBarChart"></div>
        </div>
      </div>

      <!-- 2.2 Group by Major Iteration -->
      <div class="card" style="margin-top:18px;">
        <div class="card-header">
          <div>
            <h3 class="card-title">按大迭代分组统计（相同版本号自动聚合）</h3>
            <div class="card-subtitle">同一版本号的不同端项目（如 web / app）自动合并为一个大迭代，统计内建需求、未填提测时间、研发自测及各项占比</div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>大迭代（含子项目）</th>
                <th class="num">总用户故事</th>
                <th class="num">【内建需求】及占比</th>
                <th class="num">未填提测时间及占比</th>
                <th class="num">研发自测及占比</th>
                <th class="num">已提测完成及占比</th>
                <th class="num">最晚计划提测</th>
              </tr>
            </thead>
            <tbody>
              ${iterationRowsHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 2.3 Major Iteration Ratio Pie/Doughnut Charts -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">大迭代核心维度占比（扇形/环形图）</h3>
            <div class="card-subtitle" id="iterChartSubtitle">当前展示：全部大迭代汇总（共 ${summary.totalStories} 个用户故事）</div>
          </div>
          <div class="iter-tabs no-print">
            ${iterationSelectorHtml}
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:0;">
          <div style="border:1px solid var(--border);border-radius:12px;padding:16px;">
            <div class="card-title" style="margin-bottom:8px;font-size:14px;">【内建需求】占比</div>
            <div class="chart-box-pie" id="pieInternalChart"></div>
            <div class="pie-summary-strip" id="pieInternalSummary"></div>
          </div>
          <div style="border:1px solid var(--border);border-radius:12px;padding:16px;">
            <div class="card-title" style="margin-bottom:8px;font-size:14px;">计划提测时间填写完整度</div>
            <div class="chart-box-pie" id="pieMissingDateChart"></div>
            <div class="pie-summary-strip" id="pieMissingDateSummary"></div>
          </div>
          <div style="border:1px solid var(--border);border-radius:12px;padding:16px;">
            <div class="card-title" style="margin-bottom:8px;font-size:14px;">研发自测占比</div>
            <div class="chart-box-pie" id="pieSelfTestChart"></div>
            <div class="pie-summary-strip" id="pieSelfTestSummary"></div>
          </div>
        </div>
      </div>

      ${
        iterationStats.length > 1
          ? `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">各大迭代横向对比（分组柱状图）</h3>
            <div class="card-subtitle">对比不同大迭代的总故事数、内建需求、研发自测与未填提测时间数量</div>
          </div>
        </div>
        <div class="chart-box" id="iterationCompareChart"></div>
      </div>`
          : ''
      }
    </section>

    <!-- Section 3: Extra PM Insights (Status & Complexity) -->
    <section class="section" id="sec-insights">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon" style="background:var(--teal-light);color:var(--teal);">✦</span>项目经理拓展视角（状态进度 · 复杂度分布）</h2>
      </div>

      <div class="grid-2">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">用户故事当前状态分布</h3>
              <div class="card-subtitle">直观掌握整体研发推进阶段</div>
            </div>
          </div>
          <div class="chart-box" id="statusChart"></div>
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <h3 class="card-title">需求复杂度分布（提取自标签）</h3>
              <div class="card-subtitle">关注 L4-高 复杂度故事的研发与测试风险</div>
            </div>
          </div>
          <div class="chart-box" id="complexityChart"></div>
        </div>
      </div>
    </section>

    <!-- Section 4: Filterable User Story Details -->
    <section class="section" id="sec-stories">
      <div class="section-header">
        <h2 class="section-title"><span class="section-icon">📋</span>用户故事明细列表</h2>
        <div style="font-size:13px;color:var(--text-secondary);">
          当前显示 <strong id="visibleCount" style="color:var(--primary);">${summary.totalStories}</strong> / ${summary.totalStories} 条
        </div>
      </div>

      <div class="card">
        <div class="filter-bar no-print">
          <input
            type="text"
            id="filterName"
            class="filter-input"
            placeholder="按用户故事名称（或编码）关键词过滤..."
            oninput="applyFilters()"
          />
          <select id="filterProject" class="filter-select" onchange="applyFilters()">
            <option value="">全部所属项目 (${summary.totalStories})</option>
            ${projectOptionsHtml}
          </select>
          <select id="filterIteration" class="filter-select" onchange="applyFilters()">
            <option value="">全部大迭代 (${summary.totalIterations})</option>
            ${iterationOptionsHtml}
          </select>
          <select id="filterDeveloper" class="filter-select" onchange="applyFilters()">
            <option value="">全部开发人员</option>
            ${devOptionsHtml}
          </select>
          <button type="button" class="btn" onclick="resetFilters()">重置筛选</button>
        </div>

        <div class="quick-pills no-print" id="quickPills">
          <button type="button" class="quick-pill active" data-quick="all" onclick="setQuickFilter('all', this)">全部 (${summary.totalStories})</button>
          <button type="button" class="quick-pill" data-quick="missing" onclick="setQuickFilter('missing', this)">未填提测时间 (${summary.totalMissingPlanTest})</button>
          <button type="button" class="quick-pill" data-quick="internal" onclick="setQuickFilter('internal', this)">内建需求 (${summary.totalInternalBuild})</button>
          <button type="button" class="quick-pill" data-quick="selftest" onclick="setQuickFilter('selftest', this)">研发自测 (${summary.totalDevSelfTest})</button>
          <button type="button" class="quick-pill" data-quick="latest" onclick="setQuickFilter('latest', this)">最晚提测 (${alerts.latestPlanTestStories.length})</button>
          <button type="button" class="quick-pill" data-quick="overdue" onclick="setQuickFilter('overdue', this)">已逾期未提测 (${summary.totalOverdue})</button>
          <button type="button" class="quick-pill" data-quick="submitted" onclick="setQuickFilter('submitted', this)">已提测完成 (${summary.totalSubmitted})</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num" style="width:48px;">#</th>
                <th style="min-width:280px;">用户故事名称</th>
                <th class="sortable" onclick="toggleSort('planTestDate')">计划提测时间 <span id="sort-planTestDate">↕</span></th>
                <th style="min-width:170px;">用户故事标签</th>
                <th class="sortable" onclick="toggleSort('project')">所属项目 <span id="sort-project">↕</span></th>
                <th style="min-width:120px;">开发人员名称</th>
                <th>状态</th>
                <th>实际提测时间</th>
              </tr>
            </thead>
            <tbody id="storiesTableBody"></tbody>
          </table>
        </div>
      </div>
    </section>

    <footer>
      DMP 迭代周会项目汇报系统自动生成 · 独立离线 HTML 报告 · 生成时间 ${escapeHtml(generatedTimeText)}
    </footer>
  </main>

  <div class="toast" id="toast"></div>
  <div class="chart-tooltip" id="chartTooltip"></div>

  <script>
    const REPORT_DATA = ${safeJsonForScript(clientPayload)};
    let currentQuickFilter = 'all';
    let sortState = { field: '', dir: 'asc' };
    let filteredStories = [...REPORT_DATA.stories];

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

    function copyReminder(type) {
      const text = REPORT_DATA.copyTexts[type] || '';
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('已复制到剪贴板，可直接粘贴到群聊！')).catch(() => fallbackCopy(text));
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

    function statusClass(status) {
      const s = String(status || '');
      if (s.includes('提测完成') || s.includes('已完成') || s.includes('已上线') || s.includes('测试完成')) return 'badge-success';
      if (s.includes('开发中') || s.includes('测试中')) return 'badge-info';
      if (s.includes('已讲解') || s.includes('评审')) return 'badge-purple';
      return 'badge-neutral';
    }

    function renderTagsHtml(tagsStr) {
      if (!tagsStr) return '<span class="muted">-</span>';
      const parts = String(tagsStr).split(/[;；,，]+/).map(s => s.trim()).filter(Boolean);
      if (!parts.length) return '<span class="muted">-</span>';
      return parts.map(t => {
        if (t.includes('研发自测')) return '<span class="tag tag-selftest">' + esc(t) + '</span>';
        if (t.includes('L4') || t.includes('高')) return '<span class="tag tag-high">' + esc(t) + '</span>';
        if (t.includes('L3') || t.includes('中')) return '<span class="tag tag-mid">' + esc(t) + '</span>';
        return '<span class="tag tag-default">' + esc(t) + '</span>';
      }).join('');
    }

    function renderStoriesTable(list) {
      const tbody = document.getElementById('storiesTableBody');
      const countEl = document.getElementById('visibleCount');
      countEl.textContent = list.length;

      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-cell">没有匹配筛选条件的用户故事</td></tr>';
        return;
      }

      const latestDate = REPORT_DATA.alerts.latestPlanTestDate;
      tbody.innerHTML = list.map((s, idx) => {
        const isLatest = latestDate && s.planTestDate === latestDate;
        const badges = [
          s.isInternalBuild ? '<span class="mini-badge mini-internal">内建需求</span>' : '',
          s.isDevSelfTest ? '<span class="mini-badge mini-selftest">研发自测</span>' : '',
          isLatest ? '<span class="mini-badge mini-latest">最晚提测</span>' : '',
          s.isOverdue ? '<span class="mini-badge mini-overdue">逾期' + s.overdueDays + '天</span>' : '',
        ].filter(Boolean).join(' ');

        let dateHtml = '';
        if (!s.planTestDate) {
          dateHtml = '<span class="date-chip date-missing">未填写</span>';
        } else if (s.isOverdue) {
          dateHtml = '<span class="date-chip date-overdue">' + esc(s.planTestDate) + '</span>';
        } else if (isLatest) {
          dateHtml = '<span class="date-chip date-latest">' + esc(s.planTestDate) + '</span>';
        } else {
          dateHtml = '<span class="date-chip">' + esc(s.planTestDate) + '</span>';
        }

        return '<tr>' +
          '<td class="num muted">' + (idx + 1) + '</td>' +
          '<td>' +
            '<div class="story-title">' + esc(s.name) + '</div>' +
            '<div class="story-sub">' + esc(s.code) + (badges ? ' ' + badges : '') + '</div>' +
          '</td>' +
          '<td>' + dateHtml + '</td>' +
          '<td>' + renderTagsHtml(s.tags) + '</td>' +
          '<td><span class="project-pill">' + esc(s.project) + '</span></td>' +
          '<td>' + (s.developersRaw ? '<strong>' + esc(s.developersRaw) + '</strong>' : '<span class="muted">未分配</span>') + '</td>' +
          '<td><span class="badge ' + statusClass(s.status) + '">' + esc(s.status) + '</span></td>' +
          '<td style="white-space:nowrap;font-size:12px;color:var(--text-secondary);">' + (s.actualTestTime ? esc(s.actualTestTime) : '<span class="muted">-</span>') + '</td>' +
        '</tr>';
      }).join('');
    }

    function applyFilters() {
      const keyword = document.getElementById('filterName').value.trim().toLowerCase();
      const project = document.getElementById('filterProject').value;
      const iteration = document.getElementById('filterIteration').value;
      const developer = document.getElementById('filterDeveloper').value;
      const latestDate = REPORT_DATA.alerts.latestPlanTestDate;

      let list = REPORT_DATA.stories.filter(s => {
        if (keyword) {
          const hay = (s.name + ' ' + s.code).toLowerCase();
          if (!hay.includes(keyword)) return false;
        }
        if (project && s.project !== project) return false;
        if (iteration && s.iterationKey !== iteration) return false;
        if (developer) {
          if (developer === '未分配') {
            if (s.developers.length > 0) return false;
          } else if (!s.developers.includes(developer)) {
            return false;
          }
        }
        if (currentQuickFilter === 'missing' && !s.hasMissingPlanTestDate) return false;
        if (currentQuickFilter === 'internal' && !s.isInternalBuild) return false;
        if (currentQuickFilter === 'selftest' && !s.isDevSelfTest) return false;
        if (currentQuickFilter === 'latest' && (!latestDate || s.planTestDate !== latestDate)) return false;
        if (currentQuickFilter === 'overdue' && !s.isOverdue) return false;
        if (currentQuickFilter === 'submitted' && !s.isSubmitted) return false;
        return true;
      });

      if (sortState.field) {
        const dir = sortState.dir === 'asc' ? 1 : -1;
        list = [...list].sort((a, b) => {
          if (sortState.field === 'planTestDate') {
            const va = a.planTestDate || '9999-99-99';
            const vb = b.planTestDate || '9999-99-99';
            return va.localeCompare(vb) * dir;
          }
          if (sortState.field === 'project') {
            return a.project.localeCompare(b.project, 'zh-CN') * dir;
          }
          return 0;
        });
      }

      filteredStories = list;
      renderStoriesTable(list);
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
        sortState.dir = 'asc';
      }
      ['planTestDate', 'project'].forEach(f => {
        const el = document.getElementById('sort-' + f);
        if (!el) return;
        if (f === sortState.field) el.textContent = sortState.dir === 'asc' ? '↑' : '↓';
        else el.textContent = '↕';
      });
      applyFilters();
    }

    function resetFilters() {
      document.getElementById('filterName').value = '';
      document.getElementById('filterProject').value = '';
      document.getElementById('filterIteration').value = '';
      document.getElementById('filterDeveloper').value = '';
      currentQuickFilter = 'all';
      sortState = { field: '', dir: 'asc' };
      document.querySelectorAll('#quickPills .quick-pill').forEach(el => {
        el.classList.toggle('active', el.dataset.quick === 'all');
      });
      ['planTestDate', 'project'].forEach(f => {
        const el = document.getElementById('sort-' + f);
        if (el) el.textContent = '↕';
      });
      applyFilters();
    }

    function filterByDeveloper(devName) {
      resetFilters();
      document.getElementById('filterDeveloper').value = devName;
      const missingBtn = document.querySelector('#quickPills .quick-pill[data-quick="missing"]');
      setQuickFilter('missing', missingBtn);
      document.getElementById('sec-stories').scrollIntoView({ behavior: 'smooth' });
      showToast('已筛选 ' + devName + ' 未填提测时间的用户故事');
    }

    function exportFilteredCsv() {
      const headers = ['序号', '用户故事编码', '用户故事名称', '计划提测完成时间', '用户故事标签', '所属项目', '开发人员名称', '状态', '提测完成时间'];
      const rows = filteredStories.map((s, i) => [
        i + 1,
        s.code,
        s.name,
        s.planTestDate || '',
        s.tags || '',
        s.project,
        s.developersRaw || '',
        s.status,
        s.actualTestTime || '',
      ]);
      const csvCell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const csv = '\\uFEFF' + [headers, ...rows].map(r => r.map(csvCell).join(',')).join('\\r\\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '用户故事明细_筛选结果.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('已导出 ' + filteredStories.length + ' 条明细 CSV');
    }

    // =====================================================================
    // Zero-Dependency Interactive SVG Chart Engine (100% Offline & Crisp)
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

      const cx = 130, cy = 96, outerR = 78, innerR = 46;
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
        '<svg class="svg-chart" viewBox="0 0 260 192" role="img">' +
          slices +
          '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">' + esc(centerValue) + '</text>' +
          '<text x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle" font-size="11" fill="#64748b">' + esc(centerLabel) + '</text>' +
        '</svg>' +
        '<div class="svg-legend">' + legend + '</div>';

      bindTooltips(container);
    }

    function renderGroupedBarChart(containerId, categories, seriesList, options = {}) {
      const container = document.getElementById(containerId);
      if (!container) return;
      if (!categories.length) {
        container.innerHTML = '<div style="text-align:center;padding:80px 0;color:#94a3b8;">暂无数据</div>';
        return;
      }

      const stacked = Boolean(options.stacked);
      const W = 560, H = options.height || 260;
      const padL = 38, padR = 16, padT = 22, padB = 46;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      let maxVal = 1;
      if (stacked) {
        categories.forEach((_, i) => {
          const sum = seriesList.reduce((acc, s) => acc + (s.data[i] || 0), 0);
          if (sum > maxVal) maxVal = sum;
        });
      } else {
        seriesList.forEach(s => {
          s.data.forEach(v => { if (v > maxVal) maxVal = v; });
        });
      }
      const niceMax = Math.max(4, Math.ceil(maxVal / 4) * 4);
      const gridLines = 4;

      let gridSvg = '';
      for (let i = 0; i <= gridLines; i++) {
        const val = Math.round((niceMax / gridLines) * i);
        const y = padT + plotH - (plotH * i) / gridLines;
        gridSvg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="#e2e8f0" stroke-dasharray="' + (i === 0 ? '' : '3,3') + '"/>';
        gridSvg += '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#94a3b8">' + val + '</text>';
      }

      const slotW = plotW / categories.length;
      let barsSvg = '';
      let labelsSvg = '';

      categories.forEach((cat, idx) => {
        const xCenter = padL + idx * slotW + slotW / 2;
        const shortCat = cat.length > 12 ? cat.slice(0, 11) + '…' : cat;
        labelsSvg += '<text x="' + xCenter.toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle" font-size="11.5" fill="#475569">' + esc(shortCat) + '</text>';

        if (stacked) {
          const barW = Math.min(34, Math.max(12, slotW * 0.56));
          let yCursor = padT + plotH;
          let colTotal = 0;
          const tipLines = [ (options.tooltipPrefix ? options.tooltipPrefix[idx] : cat) ];

          seriesList.forEach(s => {
            const v = s.data[idx] || 0;
            colTotal += v;
            if (v > 0) tipLines.push(s.label + '：' + v + ' 个');
          });
          tipLines.push('合计：' + colTotal + ' 个');
          const tipText = tipLines.join('\\n');

          seriesList.forEach(s => {
            const v = s.data[idx] || 0;
            if (v <= 0) return;
            const h = (v / niceMax) * plotH;
            yCursor -= h;
            barsSvg += '<rect class="svg-interactive" x="' + (xCenter - barW / 2).toFixed(1) + '" y="' + yCursor.toFixed(1) +
              '" width="' + barW.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="3" fill="' + s.color + '" data-tip="' + esc(tipText) + '"/>';
          });
          if (colTotal > 0) {
            barsSvg += '<text x="' + xCenter.toFixed(1) + '" y="' + (yCursor - 5).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">' + colTotal + '</text>';
          }
        } else {
          const groupW = Math.min(slotW * 0.74, seriesList.length * 26);
          const barW = Math.max(8, (groupW - (seriesList.length - 1) * 4) / seriesList.length);
          const startX = xCenter - groupW / 2;

          seriesList.forEach((s, sIdx) => {
            const v = s.data[idx] || 0;
            const h = (v / niceMax) * plotH;
            const x = startX + sIdx * (barW + 4);
            const y = padT + plotH - h;
            const tip = cat + '\\n' + s.label + '：' + v + ' 个';
            if (v > 0) {
              barsSvg += '<rect class="svg-interactive" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) +
                '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, h).toFixed(1) + '" rx="3" fill="' + s.color + '" data-tip="' + esc(tip) + '"/>';
              barsSvg += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">' + v + '</text>';
            }
          });
        }
      });

      const legend = seriesList.map(s =>
        '<span class="svg-legend-item"><span class="svg-legend-dot" style="background:' + s.color + ';"></span>' + esc(s.label) + '</span>'
      ).join('');

      container.innerHTML =
        '<div class="svg-legend" style="margin-top:0;margin-bottom:6px;">' + legend + '</div>' +
        '<svg class="svg-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' +
          gridSvg + barsSvg + labelsSvg +
        '</svg>';

      bindTooltips(container);
    }

    function renderIterationPies(iterKey) {
      let stats;
      let subtitle;
      if (iterKey === '__ALL__') {
        const s = REPORT_DATA.summary;
        stats = {
          total: s.totalStories,
          internalBuild: s.totalInternalBuild,
          internalBuildRate: s.internalBuildRate,
          missingPlanTest: s.totalMissingPlanTest,
          missingPlanTestRate: s.missingPlanTestRate,
          devSelfTest: s.totalDevSelfTest,
          devSelfTestRate: s.devSelfTestRate,
        };
        subtitle = '当前展示：全部大迭代汇总（共 ' + s.totalStories + ' 个用户故事）';
      } else {
        const it = REPORT_DATA.iterationStats.find(x => x.key === iterKey);
        if (!it) return;
        stats = it;
        subtitle = '当前展示：' + it.label + '（含 ' + it.projects.join(' / ') + '，共 ' + it.total + ' 个用户故事）';
      }

      document.getElementById('iterChartSubtitle').textContent = subtitle;

      renderDonutChart(
        'pieInternalChart',
        [
          { label: '内建需求', value: stats.internalBuild, color: '#6366f1' },
          { label: '非内建需求', value: Math.max(0, stats.total - stats.internalBuild), color: '#e2e8f0' },
        ],
        '内建占比',
        stats.internalBuildRate + '%'
      );
      document.getElementById('pieInternalSummary').innerHTML =
        '<span>内建需求：<strong>' + stats.internalBuild + '</strong> 个</span><span>占比：<strong style="color:#4f46e5;">' + stats.internalBuildRate + '%</strong></span>';

      renderDonutChart(
        'pieMissingDateChart',
        [
          { label: '未填提测时间', value: stats.missingPlanTest, color: '#ef4444' },
          { label: '已填提测时间', value: Math.max(0, stats.total - stats.missingPlanTest), color: '#22c55e' },
        ],
        '未填占比',
        stats.missingPlanTestRate + '%'
      );
      document.getElementById('pieMissingDateSummary').innerHTML =
        '<span>未填写：<strong>' + stats.missingPlanTest + '</strong> 个</span><span>占比：<strong style="color:#dc2626;">' + stats.missingPlanTestRate + '%</strong></span>';

      renderDonutChart(
        'pieSelfTestChart',
        [
          { label: '研发自测', value: stats.devSelfTest, color: '#14b8a6' },
          { label: '非研发自测', value: Math.max(0, stats.total - stats.devSelfTest), color: '#cbd5e1' },
        ],
        '自测占比',
        stats.devSelfTestRate + '%'
      );
      document.getElementById('pieSelfTestSummary').innerHTML =
        '<span>研发自测：<strong>' + stats.devSelfTest + '</strong> 个</span><span>占比：<strong style="color:#0d9488;">' + stats.devSelfTestRate + '%</strong></span>';
    }

    function selectIterationChart(iterKey, btn) {
      document.querySelectorAll('.iter-tab').forEach(el => el.classList.remove('active'));
      if (btn) btn.classList.add('active');
      renderIterationPies(iterKey);
    }

    function initAllCharts() {
      // 1. Project Comparison Bar Chart
      const ps = REPORT_DATA.projectStats;
      renderGroupedBarChart(
        'projectBarChart',
        ps.map(p => p.project),
        [
          { label: '故事总数', data: ps.map(p => p.total), color: '#4f46e5' },
          { label: '内建需求', data: ps.map(p => p.internalBuild), color: '#a5b4fc' },
          { label: '研发自测', data: ps.map(p => p.devSelfTest), color: '#14b8a6' },
          { label: '未填提测', data: ps.map(p => p.missingPlanTest), color: '#f87171' },
        ]
      );

      // 2. Major Iteration Ratio Pies
      renderIterationPies('__ALL__');

      // 3. Multi-Iteration Comparison Chart (only when >1 iteration)
      if (REPORT_DATA.iterationStats.length > 1) {
        const its = REPORT_DATA.iterationStats;
        renderGroupedBarChart(
          'iterationCompareChart',
          its.map(i => i.label),
          [
            { label: '总用户故事', data: its.map(i => i.total), color: '#4f46e5' },
            { label: '内建需求', data: its.map(i => i.internalBuild), color: '#818cf8' },
            { label: '研发自测', data: its.map(i => i.devSelfTest), color: '#14b8a6' },
            { label: '未填提测', data: its.map(i => i.missingPlanTest), color: '#ef4444' },
          ]
        );
      }

      // 4. Status Distribution Donut
      const statusColors = ['#3b82f6', '#22c55e', '#8b5cf6', '#94a3b8', '#f59e0b', '#ec4899', '#06b6d4'];
      renderDonutChart(
        'statusChart',
        REPORT_DATA.charts.statusStats.map((s, i) => ({
          label: s.label,
          value: s.count,
          color: statusColors[i % statusColors.length],
        })),
        '总故事数',
        String(REPORT_DATA.summary.totalStories)
      );

      // 5. Complexity Distribution Donut
      const compColors = ['#0ea5e9', '#f97316', '#10b981', '#8b5cf6', '#94a3b8'];
      renderDonutChart(
        'complexityChart',
        REPORT_DATA.charts.complexityStats.map((c, i) => ({
          label: c.label,
          value: c.count,
          color: compColors[i % compColors.length],
        })),
        '复杂度分布',
        String(REPORT_DATA.summary.totalStories)
      );
    }

    // Boot
    renderStoriesTable(REPORT_DATA.stories);
    initAllCharts();
  </script>
</body>
</html>`;
}

module.exports = {
  generateReportHtml,
};
