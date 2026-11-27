const { readSpreadsheetSheets, excelSerialToParts } = require('./excelReader');
const { extractIteration } = require('./parser');

function cleanHeader(h) {
  return String(h || '').replace(/^\uFEFF/, '').trim();
}

function pickField(row, aliases) {
  for (const key of aliases) {
    if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined && row[key] !== null) {
      const v = row[key];
      if (typeof v === 'string' && v.trim() === '') continue;
      return v;
    }
  }
  return '';
}

function parseDateTimeText(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    const d = excelSerialToParts(val);
    if (d && d.y && d.m && d.d) {
      const datePart = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
      if (d.H || d.M || d.S) {
        return `${datePart} ${String(d.H).padStart(2, '0')}:${String(d.M).padStart(2, '0')}:${String(d.S).padStart(2, '0')}`;
      }
      return datePart;
    }
  }
  return String(val).trim();
}

function pct(part, total) {
  if (!total) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

function splitNames(raw) {
  const str = String(raw || '').trim();
  if (!str) return [];
  return [...new Set(str.split(/[;,，、/\n]+/).map((s) => s.trim()).filter(Boolean))];
}

/**
 * Classify platform from project name:
 * - contains "web" (case-insensitive) => Web端
 * - contains "app" (case-insensitive) => App端
 * - otherwise => 其他端
 */
function classifyPlatform(projectName) {
  const lower = String(projectName || '').toLowerCase();
  const hasWeb = lower.includes('web');
  const hasApp = lower.includes('app');
  if (hasWeb && !hasApp) return 'Web端';
  if (hasApp && !hasWeb) return 'App端';
  if (hasWeb && hasApp) return 'Web端';
  return '其他端';
}

function isClosedStatus(status) {
  const s = String(status || '').trim();
  return ['验证通过', '已关闭', '已完成', '确认不处理', '已失效', '已拒绝', '不予修复', '重复缺陷'].some((k) =>
    s.includes(k)
  );
}

function isInvalidOrWonFixStatus(status) {
  const s = String(status || '').trim();
  return ['确认不处理', '已失效', '已拒绝', '不予修复', '重复缺陷'].some((k) => s.includes(k));
}

function isHighPriority(priority) {
  const p = String(priority || '').trim();
  return ['高', '紧急', '致命', 'P0', 'P1'].some((k) => p.includes(k));
}

function readDefectWorkbookRows(buffer, originalFilename) {
  const sheets = readSpreadsheetSheets(buffer, originalFilename);
  const allRows = [];

  for (const sheet of sheets) {
    const matrix = sheet.rows;
    if (!matrix || matrix.length < 2) continue;

    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(matrix.length, 10); i++) {
      const cells = matrix[i].map(cleanHeader);
      if (cells.includes('缺陷编码') || cells.includes('缺陷标题') || cells.includes('缺陷类型')) {
        headerRowIndex = i;
        break;
      }
    }

    const headers = matrix[headerRowIndex].map(cleanHeader);
    const hasRelevantHeader = headers.some((h) =>
      ['缺陷编码', '缺陷标题', '缺陷类型', '缺陷状态', '修复人', '项目名称'].includes(h)
    );
    if (!hasRelevantHeader) continue;

    for (let r = headerRowIndex + 1; r < matrix.length; r++) {
      const rowArr = matrix[r];
      if (!rowArr || rowArr.every((cell) => String(cell ?? '').trim() === '')) continue;

      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        if (headers[c]) {
          obj[headers[c]] = rowArr[c] ?? '';
        }
      }
      obj.__sourceFile = originalFilename;
      obj.__sheetName = sheet.name;
      allRows.push(obj);
    }
  }

  return allRows;
}

/**
 * Parse one or more uploaded defect Excel/CSV files and compute comprehensive QA/PM analytics.
 */
function parseAndAnalyzeDefects(files, options = {}) {
  const { deduplicate = true, reportTitle = 'DMP迭代周会缺陷报告' } = options;

  const rawRows = [];
  const fileSummaries = [];

  for (const file of files) {
    const rows = readDefectWorkbookRows(file.buffer, file.originalname);
    fileSummaries.push({
      filename: file.originalname,
      size: file.size || file.buffer.length,
      rowCount: rows.length,
    });
    rawRows.push(...rows);
  }

  const normalized = [];
  const seenCodes = new Set();
  let duplicateCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const code = String(pickField(r, ['缺陷编码', 'Bug编码', '编码', 'ID'])).trim();
    const title = String(pickField(r, ['缺陷标题', '标题', '缺陷名称', 'Bug标题'])).trim();
    const project = String(pickField(r, ['项目名称', '所属项目', '项目'])).trim() || '未分类项目';

    if (!title && !code) continue;

    if (deduplicate && code) {
      if (seenCodes.has(code)) {
        duplicateCount++;
        continue;
      }
      seenCodes.add(code);
    }

    const status = String(pickField(r, ['缺陷状态', '状态'])).trim() || '未知状态';
    const priority = String(pickField(r, ['优先级', '严重程度'])).trim() || '未标注';
    const defectType = String(pickField(r, ['缺陷类型', '类型'])).trim() || '未分类';
    const remark = String(pickField(r, ['备注'])).trim();
    const handler = String(pickField(r, ['处理人', '当前处理人'])).trim();
    const fixer = String(pickField(r, ['修复人', '解决人', '开发人员'])).trim();
    const finder = String(pickField(r, ['发现人', '创建人', '测试人员'])).trim();
    const foundStage = String(pickField(r, ['发现阶段', '测试阶段'])).trim() || '未标注';
    const modulePath = String(pickField(r, ['模块路径', '所属模块'])).trim();
    const projectGroup = String(pickField(r, ['项目组'])).trim();
    const foundTime = parseDateTimeText(pickField(r, ['发现时间', '创建时间']));
    const fixedTime = parseDateTimeText(pickField(r, ['修复时间', '解决时间']));

    const ageRaw = pickField(r, ['账龄', '停留天数']);
    const age = ageRaw !== '' && !isNaN(Number(ageRaw)) ? Number(ageRaw) : 0;

    const platform = classifyPlatform(project);
    const iteration = extractIteration(project);

    // Owner attribution for per-person bug stats: prefer 修复人, fallback to 处理人, else 未指定
    const ownerRaw = fixer || handler || '';
    const owners = splitNames(ownerRaw);
    const closed = isClosedStatus(status);
    const invalidOrWontFix = isInvalidOrWonFixStatus(status);
    const highPriority = isHighPriority(priority);
    const isPendingFix = status.includes('待修复') || status.includes('重新打开') || status.includes('处理中') || status.includes('新建');
    const isPendingVerify = status.includes('修复完成') || status.includes('待验证') || status.includes('已解决');

    normalized.push({
      index: normalized.length + 1,
      code: code || `BUG-${i + 1}`,
      title,
      status,
      priority,
      defectType,
      remark,
      handler,
      fixer,
      ownerRaw,
      owners,
      finder,
      foundStage,
      modulePath,
      projectGroup,
      project,
      platform,
      iterationKey: iteration.key,
      iterationLabel: iteration.label,
      iterationVersion: iteration.version,
      age,
      foundTime,
      fixedTime,
      isClosed: closed,
      isInvalidOrWontFix: invalidOrWontFix,
      isHighPriority: highPriority,
      isPendingFix,
      isPendingVerify,
      sourceFile: r.__sourceFile,
    });
  }

  const totalBugs = normalized.length;
  const webBugs = normalized.filter((b) => b.platform === 'Web端').length;
  const appBugs = normalized.filter((b) => b.platform === 'App端').length;
  const otherPlatformBugs = totalBugs - webBugs - appBugs;

  const closedBugs = normalized.filter((b) => b.isClosed).length;
  const openBugs = totalBugs - closedBugs;
  const pendingFixBugs = normalized.filter((b) => b.isPendingFix).length;
  const pendingVerifyBugs = normalized.filter((b) => b.isPendingVerify).length;
  const verifiedBugs = normalized.filter((b) => b.status.includes('验证通过') || b.status.includes('已关闭')).length;
  const invalidOrWontFixBugs = normalized.filter((b) => b.isInvalidOrWontFix).length;
  const highPriorityBugs = normalized.filter((b) => b.isHighPriority).length;

  const avgAge = totalBugs
    ? Number((normalized.reduce((acc, b) => acc + b.age, 0) / totalBugs).toFixed(2))
    : 0;
  const maxAge = totalBugs ? Math.max(...normalized.map((b) => b.age)) : 0;

  // Platform breakdown
  const platformStats = [
    { label: 'Web端', count: webBugs, rate: pct(webBugs, totalBugs) },
    { label: 'App端', count: appBugs, rate: pct(appBugs, totalBugs) },
  ];
  if (otherPlatformBugs > 0) {
    platformStats.push({ label: '其他端', count: otherPlatformBugs, rate: pct(otherPlatformBugs, totalBugs) });
  }

  // Defect type breakdown
  const typeMap = new Map();
  for (const b of normalized) {
    if (!typeMap.has(b.defectType)) {
      typeMap.set(b.defectType, { label: b.defectType, count: 0, webCount: 0, appCount: 0, highCount: 0, openCount: 0 });
    }
    const t = typeMap.get(b.defectType);
    t.count++;
    if (b.platform === 'Web端') t.webCount++;
    else if (b.platform === 'App端') t.appCount++;
    if (b.isHighPriority) t.highCount++;
    if (!b.isClosed) t.openCount++;
  }
  const defectTypeStats = [...typeMap.values()]
    .map((t) => ({ ...t, rate: pct(t.count, totalBugs) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN'));

  // Per-person bug breakdown (prefer 修复人, fallback 处理人, else 未指定修复/处理人)
  const personMap = new Map();
  let attributedBugCount = 0;
  for (const b of normalized) {
    const names = b.owners.length ? b.owners : ['未指定(不处理/已失效等)'];
    if (b.owners.length) attributedBugCount++;
    for (const name of names) {
      if (!personMap.has(name)) {
        personMap.set(name, {
          name,
          isUnassigned: b.owners.length === 0,
          count: 0,
          webCount: 0,
          appCount: 0,
          highCount: 0,
          openCount: 0,
          verifiedCount: 0,
          totalAge: 0,
          typeCounts: {},
        });
      }
      const p = personMap.get(name);
      p.count++;
      if (b.platform === 'Web端') p.webCount++;
      else if (b.platform === 'App端') p.appCount++;
      if (b.isHighPriority) p.highCount++;
      if (!b.isClosed) p.openCount++;
      if (b.status.includes('验证通过')) p.verifiedCount++;
      p.totalAge += b.age;
      p.typeCounts[b.defectType] = (p.typeCounts[b.defectType] || 0) + 1;
    }
  }
  const personStats = [...personMap.values()]
    .map((p) => {
      const topTypeEntry = Object.entries(p.typeCounts).sort((a, b) => b[1] - a[1])[0];
      return {
        name: p.name,
        isUnassigned: p.isUnassigned,
        count: p.count,
        rate: pct(p.count, totalBugs),
        attributedRate: p.isUnassigned ? 0 : pct(p.count, attributedBugCount),
        webCount: p.webCount,
        appCount: p.appCount,
        highCount: p.highCount,
        openCount: p.openCount,
        verifiedCount: p.verifiedCount,
        avgAge: p.count ? Number((p.totalAge / p.count).toFixed(1)) : 0,
        topType: topTypeEntry ? `${topTypeEntry[0]} (${topTypeEntry[1]})` : '-',
        typeCounts: p.typeCounts,
      };
    })
    .sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      return b.count - a.count || a.name.localeCompare(b.name, 'zh-CN');
    });

  // Project breakdown
  const projectMap = new Map();
  for (const b of normalized) {
    if (!projectMap.has(b.project)) {
      projectMap.set(b.project, {
        project: b.project,
        platform: b.platform,
        iterationLabel: b.iterationLabel,
        total: 0,
        open: 0,
        verified: 0,
        invalidOrWontFix: 0,
        highPriority: 0,
        totalAge: 0,
      });
    }
    const p = projectMap.get(b.project);
    p.total++;
    if (!b.isClosed) p.open++;
    if (b.status.includes('验证通过')) p.verified++;
    if (b.isInvalidOrWontFix) p.invalidOrWontFix++;
    if (b.isHighPriority) p.highPriority++;
    p.totalAge += b.age;
  }
  const projectStats = [...projectMap.values()]
    .map((p) => ({
      ...p,
      rate: pct(p.total, totalBugs),
      avgAge: p.total ? Number((p.totalAge / p.total).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.project.localeCompare(b.project, 'zh-CN'));

  // Major iteration breakdown
  const iterMap = new Map();
  for (const b of normalized) {
    if (!iterMap.has(b.iterationKey)) {
      iterMap.set(b.iterationKey, {
        key: b.iterationKey,
        label: b.iterationLabel,
        projects: new Set(),
        total: 0,
        web: 0,
        app: 0,
        other: 0,
        open: 0,
        highPriority: 0,
        verified: 0,
      });
    }
    const it = iterMap.get(b.iterationKey);
    it.projects.add(b.project);
    it.total++;
    if (b.platform === 'Web端') it.web++;
    else if (b.platform === 'App端') it.app++;
    else it.other++;
    if (!b.isClosed) it.open++;
    if (b.isHighPriority) it.highPriority++;
    if (b.status.includes('验证通过')) it.verified++;
  }
  const iterationStats = [...iterMap.values()]
    .map((it) => ({
      ...it,
      projects: [...it.projects].sort(),
      webRate: pct(it.web, it.total),
      appRate: pct(it.app, it.total),
      closeRate: pct(it.total - it.open, it.total),
    }))
    .sort((a, b) => b.total - a.total);

  // Status, Priority, Stage, Finder breakdowns
  const countBy = (getter) => {
    const map = new Map();
    for (const b of normalized) {
      const k = getter(b) || '未标注';
      map.set(k, (map.get(k) || 0) + 1);
    }
    return [...map.entries()]
      .map(([label, count]) => ({ label, count, rate: pct(count, totalBugs) }))
      .sort((a, b) => b.count - a.count);
  };

  const statusStats = countBy((b) => b.status);
  const priorityStats = countBy((b) => b.priority);
  const stageStats = countBy((b) => b.foundStage);
  const finderStats = countBy((b) => b.finder || '未标注');

  // Alerts
  const openBugList = normalized
    .filter((b) => !b.isClosed)
    .sort((a, b) => (a.isPendingFix === b.isPendingFix ? b.age - a.age : a.isPendingFix ? -1 : 1));

  const openHandlerMap = new Map();
  for (const b of openBugList) {
    const names = splitNames(b.handler || b.fixer);
    if (!names.length) continue;
    for (const n of names) {
      if (!openHandlerMap.has(n)) openHandlerMap.set(n, { name: n, count: 0, bugs: [] });
      const entry = openHandlerMap.get(n);
      entry.count++;
      entry.bugs.push({ code: b.code, title: b.title, status: b.status, project: b.project });
    }
  }
  const openHandlers = [...openHandlerMap.values()].sort((a, b) => b.count - a.count);

  const highPriorityList = normalized
    .filter((b) => b.isHighPriority)
    .sort((a, b) => (a.isClosed === b.isClosed ? b.age - a.age : a.isClosed ? 1 : -1));

  const longAgeList = normalized
    .filter((b) => b.age >= 3)
    .sort((a, b) => b.age - a.age);

  return {
    meta: {
      reportTitle,
      generatedAt: new Date().toISOString(),
      deduplicate,
      rawRowCount: rawRows.length,
      duplicateCount,
      files: fileSummaries,
    },
    summary: {
      totalBugs,
      webBugs,
      webRate: pct(webBugs, totalBugs),
      appBugs,
      appRate: pct(appBugs, totalBugs),
      otherPlatformBugs,
      otherPlatformRate: pct(otherPlatformBugs, totalBugs),
      totalProjects: projectStats.length,
      totalIterations: iterationStats.length,
      closedBugs,
      closeRate: pct(closedBugs, totalBugs),
      openBugs,
      openRate: pct(openBugs, totalBugs),
      pendingFixBugs,
      pendingVerifyBugs,
      verifiedBugs,
      verifiedRate: pct(verifiedBugs, totalBugs),
      invalidOrWontFixBugs,
      highPriorityBugs,
      highPriorityRate: pct(highPriorityBugs, totalBugs),
      avgAge,
      maxAge,
      attributedBugCount,
      topDefectType: defectTypeStats[0] || null,
    },
    platformStats,
    defectTypeStats,
    personStats,
    projectStats,
    iterationStats,
    charts: {
      statusStats,
      priorityStats,
      stageStats,
      finderStats,
    },
    alerts: {
      openBugList,
      openHandlers,
      highPriorityList,
      longAgeList,
    },
    bugs: normalized,
  };
}

module.exports = {
  parseAndAnalyzeDefects,
  classifyPlatform,
};
