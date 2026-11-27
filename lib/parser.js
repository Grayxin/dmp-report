const { readSpreadsheetSheets, excelSerialToParts } = require('./excelReader');

/**
 * Normalize a header key by trimming whitespace and BOM characters.
 */
function cleanHeader(h) {
  return String(h || '').replace(/^\uFEFF/, '').trim();
}

/**
 * Parse an Excel cell value into a normalized YYYY-MM-DD date string (or '').
 */
function parseDateOnly(val) {
  if (val === null || val === undefined || val === '') return '';

  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    const d = excelSerialToParts(val);
    if (d && d.y && d.m && d.d) {
      return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
    }
  }

  if (val instanceof Date && !isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
  }

  const str = String(val).trim();
  if (!str) return '';

  const match = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) {
    const [, y, m, d] = match;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  return '';
}

/**
 * Parse an Excel cell value into a readable date/datetime string (for actual test time etc.).
 */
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

  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    const H = String(val.getHours()).padStart(2, '0');
    const M = String(val.getMinutes()).padStart(2, '0');
    const S = String(val.getSeconds()).padStart(2, '0');
    return H === '00' && M === '00' && S === '00' ? `${y}-${m}-${d}` : `${y}-${m}-${d} ${H}:${M}:${S}`;
  }

  return String(val).trim();
}

/**
 * Extract major iteration version from project name.
 * e.g. "星火web4.10.0" and "星火app4.10.0" => version "4.10.0", label "V4.10.0"
 */
function extractIteration(projectName) {
  const name = String(projectName || '').trim();
  if (!name) {
    return { key: '未归属项目', label: '未归属项目', version: '' };
  }
  const match = name.match(/(?:[vV])?(\d+\.\d+(?:\.\d+)*)/);
  if (match) {
    return {
      key: match[1],
      label: `V${match[1]}`,
      version: match[1],
    };
  }
  return {
    key: `其他-${name}`,
    label: `其他(${name})`,
    version: '',
  };
}

/**
 * Compare version strings descending (latest first), putting non-versions at the end.
 */
function compareVersionsDesc(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na !== nb) return nb - na;
  }
  return 0;
}

/**
 * Split developer/person list string into clean array of names.
 */
function splitNames(raw) {
  const str = String(raw || '').trim();
  if (!str) return [];
  const parts = str
    .split(/[;,，、/\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

/**
 * Extract complexity label from tags, e.g. "用户故事复杂度：L3-中;研发自测" -> "L3-中"
 */
function extractComplexity(tags) {
  const str = String(tags || '');
  const match = str.match(/复杂度[：:]\s*([^;；,，]+)/);
  if (match) return match[1].trim();
  const levelMatch = str.match(/\b(L[1-5][^\s;；,，]*)/i);
  if (levelMatch) return levelMatch[1].trim();
  return '未标注';
}

/**
 * Helper to fetch a cell value by checking multiple possible header aliases.
 */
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

/**
 * Parse a single uploaded file buffer (xlsx / xls / csv) into raw row objects.
 */
function readWorkbookRows(buffer, originalFilename) {
  const sheets = readSpreadsheetSheets(buffer, originalFilename);
  const allRows = [];

  for (const sheet of sheets) {
    const matrix = sheet.rows;
    if (!matrix || matrix.length < 2) continue;

    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(matrix.length, 10); i++) {
      const cells = matrix[i].map(cleanHeader);
      if (cells.includes('用户故事名称') || cells.includes('所属项目') || cells.includes('用户故事编码')) {
        headerRowIndex = i;
        break;
      }
    }

    const headers = matrix[headerRowIndex].map(cleanHeader);
    const hasRelevantHeader = headers.some((h) =>
      ['用户故事名称', '名称', '所属项目', '用户故事编码', '计划提测完成时间', '计划提测时间'].includes(h)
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
 * Determine if a story is already submitted for testing / completed.
 */
function isSubmittedStatus(status, actualTestTime) {
  if (actualTestTime) return true;
  const s = String(status || '').trim();
  return ['提测完成', '测试中', '测试完成', '已上线', '已完成', '已验收', '待发布', '已发布'].some((k) =>
    s.includes(k)
  );
}

/**
 * Calculate percentage rounded to 1 decimal place.
 */
function pct(part, total) {
  if (!total) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

/**
 * Diff in days between two YYYY-MM-DD strings (dateA - dateB).
 */
function diffDays(dateA, dateB) {
  if (!dateA || !dateB) return 0;
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  return Math.round((a - b) / (24 * 60 * 60 * 1000));
}

/**
 * Parse multiple uploaded files and compute comprehensive weekly meeting analytics.
 */
function parseAndAnalyze(files, options = {}) {
  const {
    deduplicate = true,
    referenceDate = new Date().toISOString().slice(0, 10),
    reportTitle = 'DMP 迭代周会项目汇报',
  } = options;

  const rawRows = [];
  const fileSummaries = [];

  for (const file of files) {
    const rows = readWorkbookRows(file.buffer, file.originalname);
    fileSummaries.push({
      filename: file.originalname,
      size: file.size || file.buffer.length,
      rowCount: rows.length,
    });
    rawRows.push(...rows);
  }

  // Transform to normalized stories
  const normalized = [];
  const seenCodes = new Set();
  let duplicateCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const name = String(pickField(r, ['用户故事名称', '故事名称', '名称', '标题'])).trim();
    const code = String(pickField(r, ['用户故事编码', '故事编码', '编码', 'ID'])).trim();
    const project = String(pickField(r, ['所属项目', '项目', '项目名称'])).trim() || '未分类项目';

    // Skip summary/blank rows without a story name
    if (!name && !code) continue;

    if (deduplicate && code) {
      if (seenCodes.has(code)) {
        duplicateCount++;
        continue;
      }
      seenCodes.add(code);
    }

    const planTestDate = parseDateOnly(pickField(r, ['计划提测完成时间', '计划提测时间']));
    const actualTestTime = parseDateTimeText(pickField(r, ['提测完成时间', '实际提测时间', '实际提测完成时间']));
    const tags = String(pickField(r, ['用户故事标签', '标签'])).trim();
    const developersRaw = String(pickField(r, ['开发人员名称', '开发人员', '开发'])).trim();
    const developers = splitNames(developersRaw);
    const owner = String(pickField(r, ['负责人'])).trim();
    const status = String(pickField(r, ['状态', '当前状态'])).trim() || '未知状态';
    const type = String(pickField(r, ['类型', '需求类型'])).trim() || '未分类';
    const app = String(pickField(r, ['所属应用', '应用'])).trim();
    const productGroup = String(pickField(r, ['产品组'])).trim();
    const priority = String(pickField(r, ['优先级'])).trim();
    const creator = String(pickField(r, ['创建人'])).trim();
    const pm = String(pickField(r, ['需求人员名称', '需求人员'])).trim();
    const qa = String(pickField(r, ['测试人员名称', '测试人员'])).trim();
    const plannedDaysRaw = pickField(r, ['计划人天']);
    const plannedDays = plannedDaysRaw !== '' && !isNaN(Number(plannedDaysRaw)) ? Number(plannedDaysRaw) : 0;
    const actualDaysRaw = pickField(r, ['实际人天']);
    const actualDays = actualDaysRaw !== '' && !isNaN(Number(actualDaysRaw)) ? Number(actualDaysRaw) : 0;

    const iteration = extractIteration(project);
    const isInternalBuild = name.includes('内建需求');
    const isDevSelfTest = tags.includes('研发自测');
    const hasMissingPlanTestDate = !planTestDate;
    const isSubmitted = isSubmittedStatus(status, actualTestTime);
    const isCancelled = ['已取消', '已关闭', '作废', '挂起'].some((k) => status.includes(k));
    const isOverdue = Boolean(planTestDate && !isSubmitted && !isCancelled && planTestDate < referenceDate);
    const overdueDays = isOverdue ? diffDays(referenceDate, planTestDate) : 0;
    const complexity = extractComplexity(tags);

    normalized.push({
      index: normalized.length + 1,
      code: code || `ROW-${i + 1}`,
      name,
      planTestDate,
      actualTestTime,
      tags,
      project,
      iterationKey: iteration.key,
      iterationLabel: iteration.label,
      iterationVersion: iteration.version,
      developersRaw,
      developers,
      owner,
      status,
      plannedDays,
      actualDays,
      type,
      app,
      productGroup,
      priority,
      creator,
      pm,
      qa,
      complexity,
      isInternalBuild,
      isDevSelfTest,
      hasMissingPlanTestDate,
      isSubmitted,
      isOverdue,
      overdueDays,
      sourceFile: r.__sourceFile,
    });
  }

  // Overall stats
  const totalStories = normalized.length;
  const totalInternalBuild = normalized.filter((s) => s.isInternalBuild).length;
  const totalMissingPlanTest = normalized.filter((s) => s.hasMissingPlanTestDate).length;
  const totalDevSelfTest = normalized.filter((s) => s.isDevSelfTest).length;
  const totalSubmitted = normalized.filter((s) => s.isSubmitted).length;
  const totalOverdue = normalized.filter((s) => s.isOverdue).length;
  const totalPlannedDays = Number(normalized.reduce((acc, s) => acc + s.plannedDays, 0).toFixed(1));

  // Project grouping
  const projectMap = new Map();
  for (const s of normalized) {
    if (!projectMap.has(s.project)) {
      projectMap.set(s.project, {
        project: s.project,
        iterationKey: s.iterationKey,
        iterationLabel: s.iterationLabel,
        total: 0,
        internalBuild: 0,
        missingPlanTest: 0,
        devSelfTest: 0,
        submitted: 0,
        overdue: 0,
        plannedDays: 0,
      });
    }
    const p = projectMap.get(s.project);
    p.total++;
    if (s.isInternalBuild) p.internalBuild++;
    if (s.hasMissingPlanTestDate) p.missingPlanTest++;
    if (s.isDevSelfTest) p.devSelfTest++;
    if (s.isSubmitted) p.submitted++;
    if (s.isOverdue) p.overdue++;
    p.plannedDays = Number((p.plannedDays + s.plannedDays).toFixed(1));
  }

  const projectStats = [...projectMap.values()]
    .map((p) => ({
      ...p,
      shareRate: pct(p.total, totalStories),
      internalBuildRate: pct(p.internalBuild, p.total),
      missingPlanTestRate: pct(p.missingPlanTest, p.total),
      devSelfTestRate: pct(p.devSelfTest, p.total),
      submittedRate: pct(p.submitted, p.total),
    }))
    .sort((a, b) => b.total - a.total || a.project.localeCompare(b.project, 'zh-CN'));

  // Major iteration grouping
  const iterationMap = new Map();
  for (const s of normalized) {
    if (!iterationMap.has(s.iterationKey)) {
      iterationMap.set(s.iterationKey, {
        key: s.iterationKey,
        label: s.iterationLabel,
        version: s.iterationVersion,
        projects: new Set(),
        total: 0,
        internalBuild: 0,
        missingPlanTest: 0,
        devSelfTest: 0,
        submitted: 0,
        overdue: 0,
        plannedDays: 0,
        latestPlanTestDate: '',
        earliestPlanTestDate: '',
      });
    }
    const it = iterationMap.get(s.iterationKey);
    it.projects.add(s.project);
    it.total++;
    if (s.isInternalBuild) it.internalBuild++;
    if (s.hasMissingPlanTestDate) it.missingPlanTest++;
    if (s.isDevSelfTest) it.devSelfTest++;
    if (s.isSubmitted) it.submitted++;
    if (s.isOverdue) it.overdue++;
    it.plannedDays = Number((it.plannedDays + s.plannedDays).toFixed(1));
    if (s.planTestDate) {
      if (!it.latestPlanTestDate || s.planTestDate > it.latestPlanTestDate) {
        it.latestPlanTestDate = s.planTestDate;
      }
      if (!it.earliestPlanTestDate || s.planTestDate < it.earliestPlanTestDate) {
        it.earliestPlanTestDate = s.planTestDate;
      }
    }
  }

  const iterationStats = [...iterationMap.values()]
    .map((it) => ({
      key: it.key,
      label: it.label,
      version: it.version,
      projects: [...it.projects].sort((a, b) => a.localeCompare(b, 'zh-CN')),
      total: it.total,
      internalBuild: it.internalBuild,
      internalBuildRate: pct(it.internalBuild, it.total),
      nonInternalBuild: it.total - it.internalBuild,
      missingPlanTest: it.missingPlanTest,
      missingPlanTestRate: pct(it.missingPlanTest, it.total),
      hasPlanTest: it.total - it.missingPlanTest,
      devSelfTest: it.devSelfTest,
      devSelfTestRate: pct(it.devSelfTest, it.total),
      nonDevSelfTest: it.total - it.devSelfTest,
      submitted: it.submitted,
      submittedRate: pct(it.submitted, it.total),
      overdue: it.overdue,
      overdueRate: pct(it.overdue, it.total),
      plannedDays: it.plannedDays,
      latestPlanTestDate: it.latestPlanTestDate,
      earliestPlanTestDate: it.earliestPlanTestDate,
    }))
    .sort((a, b) => compareVersionsDesc(a.version, b.version) || b.total - a.total);

  // Alerts: Missing planned test dates + developer list
  const missingPlanTestStories = normalized.filter((s) => s.hasMissingPlanTestDate);
  const missingDevMap = new Map();
  let unassignedMissingCount = 0;

  for (const s of missingPlanTestStories) {
    if (s.developers.length === 0) {
      unassignedMissingCount++;
    } else {
      for (const dev of s.developers) {
        if (!missingDevMap.has(dev)) {
          missingDevMap.set(dev, { name: dev, count: 0, stories: [] });
        }
        const entry = missingDevMap.get(dev);
        entry.count++;
        entry.stories.push({ code: s.code, name: s.name, project: s.project });
      }
    }
  }
  const missingPlanTestDevelopers = [...missingDevMap.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN')
  );

  // Alerts: Latest planned test completion date
  const validDates = normalized.map((s) => s.planTestDate).filter(Boolean).sort();
  const earliestPlanTestDate = validDates.length ? validDates[0] : '';
  const latestPlanTestDate = validDates.length ? validDates[validDates.length - 1] : '';
  const latestPlanTestStories = latestPlanTestDate
    ? normalized.filter((s) => s.planTestDate === latestPlanTestDate)
    : [];

  // Alerts: Overdue stories (extra PM value)
  const overdueStories = normalized
    .filter((s) => s.isOverdue)
    .sort((a, b) => b.overdueDays - a.overdueDays || a.planTestDate.localeCompare(b.planTestDate));

  // Schedule distribution by planned test date (timeline peak analysis)
  const dateMap = new Map();
  for (const s of normalized) {
    if (!s.planTestDate) continue;
    if (!dateMap.has(s.planTestDate)) {
      dateMap.set(s.planTestDate, { date: s.planTestDate, total: 0, submitted: 0, pending: 0, overdue: 0 });
    }
    const d = dateMap.get(s.planTestDate);
    d.total++;
    if (s.isSubmitted) d.submitted++;
    else if (s.isOverdue) d.overdue++;
    else d.pending++;
  }
  const scheduleTimeline = [...dateMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  // Status distribution
  const statusMap = new Map();
  for (const s of normalized) {
    statusMap.set(s.status, (statusMap.get(s.status) || 0) + 1);
  }
  const statusStats = [...statusMap.entries()]
    .map(([label, count]) => ({ label, count, rate: pct(count, totalStories) }))
    .sort((a, b) => b.count - a.count);

  // Complexity distribution
  const complexityMap = new Map();
  for (const s of normalized) {
    complexityMap.set(s.complexity, (complexityMap.get(s.complexity) || 0) + 1);
  }
  const complexityStats = [...complexityMap.entries()]
    .map(([label, count]) => ({ label, count, rate: pct(count, totalStories) }))
    .sort((a, b) => b.count - a.count);

  // Type distribution
  const typeMap = new Map();
  for (const s of normalized) {
    typeMap.set(s.type, (typeMap.get(s.type) || 0) + 1);
  }
  const typeStats = [...typeMap.entries()]
    .map(([label, count]) => ({ label, count, rate: pct(count, totalStories) }))
    .sort((a, b) => b.count - a.count);

  // Developer workload stats
  const devMap = new Map();
  for (const s of normalized) {
    const devs = s.developers.length ? s.developers : ['未分配'];
    const splitDays = devs.length > 0 ? s.plannedDays / devs.length : 0;
    for (const dev of devs) {
      if (!devMap.has(dev)) {
        devMap.set(dev, {
          name: dev,
          storyCount: 0,
          submittedCount: 0,
          missingDateCount: 0,
          overdueCount: 0,
          devSelfTestCount: 0,
          sharedPlannedDays: 0,
          involvedPlannedDays: 0,
        });
      }
      const d = devMap.get(dev);
      d.storyCount++;
      if (s.isSubmitted) d.submittedCount++;
      if (s.hasMissingPlanTestDate) d.missingDateCount++;
      if (s.isOverdue) d.overdueCount++;
      if (s.isDevSelfTest) d.devSelfTestCount++;
      d.sharedPlannedDays = Number((d.sharedPlannedDays + splitDays).toFixed(1));
      d.involvedPlannedDays = Number((d.involvedPlannedDays + s.plannedDays).toFixed(1));
    }
  }
  const developerStats = [...devMap.values()].sort(
    (a, b) => b.storyCount - a.storyCount || b.sharedPlannedDays - a.sharedPlannedDays
  );

  return {
    meta: {
      reportTitle,
      generatedAt: new Date().toISOString(),
      referenceDate,
      deduplicate,
      rawRowCount: rawRows.length,
      duplicateCount,
      files: fileSummaries,
    },
    summary: {
      totalStories,
      totalProjects: projectStats.length,
      totalIterations: iterationStats.length,
      totalInternalBuild,
      internalBuildRate: pct(totalInternalBuild, totalStories),
      totalMissingPlanTest,
      missingPlanTestRate: pct(totalMissingPlanTest, totalStories),
      totalDevSelfTest,
      devSelfTestRate: pct(totalDevSelfTest, totalStories),
      totalSubmitted,
      submittedRate: pct(totalSubmitted, totalStories),
      totalOverdue,
      overdueRate: pct(totalOverdue, totalStories),
      totalPlannedDays,
      earliestPlanTestDate,
      latestPlanTestDate,
    },
    projectStats,
    iterationStats,
    alerts: {
      missingPlanTestStories,
      missingPlanTestDevelopers,
      unassignedMissingCount,
      latestPlanTestDate,
      latestPlanTestStories,
      overdueStories,
    },
    charts: {
      scheduleTimeline,
      statusStats,
      complexityStats,
      typeStats,
      developerStats,
    },
    stories: normalized,
  };
}

module.exports = {
  parseAndAnalyze,
  extractIteration,
  parseDateOnly,
};
