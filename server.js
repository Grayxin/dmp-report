const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { URL } = require('url');
const { parseAndAnalyze } = require('./lib/parser');
const { generateReportHtml } = require('./lib/reportGenerator');
const { parseAndAnalyzeDefects } = require('./lib/defectParser');
const { generateDefectReportHtml } = require('./lib/defectReportGenerator');
const standupStore = require('./lib/standupStore');
const memberStore = require('./lib/memberStore');
const categoryStore = require('./lib/categoryStore');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const REPORTS_DIR = path.join(__dirname, 'reports');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 100 * 1024 * 1024; // 100MB total upload limit

if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}
standupStore.ensureStore();
memberStore.ensureStore();
categoryStore.ensureStore();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  const buf = Buffer.from(text, 'utf8');
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': buf.length,
  });
  res.end(buf);
}

function formatTimestamp(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const H = String(date.getHours()).padStart(2, '0');
  const M = String(date.getMinutes()).padStart(2, '0');
  const S = String(date.getSeconds()).padStart(2, '0');
  return `${y}${m}${d}_${H}${M}${S}`;
}

function sanitizeFilenamePart(str) {
  return (
    String(str || '')
      .trim()
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 40) || '周会迭代报告'
  );
}

function resolveSafeReportPath(filename) {
  let decoded;
  try {
    decoded = decodeURIComponent(filename || '');
  } catch (_) {
    return null;
  }
  const base = path.basename(decoded);
  if (!base || !base.toLowerCase().endsWith('.html') || base !== decoded) {
    return null;
  }
  const fullPath = path.join(REPORTS_DIR, base);
  if (!fullPath.startsWith(REPORTS_DIR)) return null;
  return fullPath;
}

function saveReportFile(prefix, ts, html) {
  let filename = `${prefix}_${ts}.html`;
  let savePath = path.join(REPORTS_DIR, filename);

  let counter = 1;
  while (fs.existsSync(savePath)) {
    filename = `${prefix}_${ts}_${counter}.html`;
    savePath = path.join(REPORTS_DIR, filename);
    counter++;
  }

  fs.writeFileSync(savePath, html, 'utf8');
  const stat = fs.statSync(savePath);
  return {
    filename,
    relativePath: path.join('reports', filename),
    fullPath: savePath,
    size: stat.size,
    createdAt: stat.mtime.toISOString(),
    viewUrl: `/reports/${encodeURIComponent(filename)}`,
    downloadUrl: `/api/reports/${encodeURIComponent(filename)}/download`,
  };
}

function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('上传文件总大小超过 100MB 限制'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipartFormData(bodyBuffer, contentType) {
  const boundaryMatch = String(contentType || '').match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) {
    throw new Error('无效的 multipart/form-data 请求头');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const delimiter = Buffer.from(`--${boundary}`);
  const headerEndMarker = Buffer.from('\r\n\r\n');

  const fields = {};
  const files = [];

  let pos = bodyBuffer.indexOf(delimiter);
  while (pos !== -1) {
    let partStart = pos + delimiter.length;
    if (bodyBuffer[partStart] === 0x2d && bodyBuffer[partStart + 1] === 0x2d) {
      break;
    }
    if (bodyBuffer[partStart] === 0x0d && bodyBuffer[partStart + 1] === 0x0a) {
      partStart += 2;
    }

    const nextPos = bodyBuffer.indexOf(delimiter, partStart);
    if (nextPos === -1) break;

    let partEnd = nextPos;
    if (bodyBuffer[partEnd - 2] === 0x0d && bodyBuffer[partEnd - 1] === 0x0a) {
      partEnd -= 2;
    }

    const headerEnd = bodyBuffer.indexOf(headerEndMarker, partStart);
    if (headerEnd !== -1 && headerEnd < partEnd) {
      const headerStr = bodyBuffer.slice(partStart, headerEnd).toString('utf8');
      const contentBuf = bodyBuffer.slice(headerEnd + 4, partEnd);

      const dispLine =
        headerStr
          .split('\r\n')
          .find((l) => /^content-disposition:/i.test(l)) || '';
      const nameMatch = dispLine.match(/\bname="([^"]*)"/i);
      const filenameStarMatch = dispLine.match(/\bfilename\*=UTF-8''([^;\r\n]+)/i);
      const filenameMatch = dispLine.match(/\bfilename="([^"]*)"/i);

      const fieldName = nameMatch ? nameMatch[1] : '';
      let originalname = '';
      if (filenameStarMatch) {
        try {
          originalname = decodeURIComponent(filenameStarMatch[1]);
        } catch (_) {
          originalname = filenameStarMatch[1];
        }
      } else if (filenameMatch) {
        originalname = filenameMatch[1];
      }

      if (originalname) {
        files.push({
          fieldname: fieldName,
          originalname,
          buffer: contentBuf,
          size: contentBuf.length,
        });
      } else if (fieldName) {
        fields[fieldName] = contentBuf.toString('utf8');
      }
    }

    pos = nextPos;
  }

  return { fields, files };
}

function validateFileExtensions(files) {
  for (const f of files) {
    const ext = path.extname(f.originalname || '').toLowerCase();
    if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
      throw new Error(`不支持的文件格式：${f.originalname}（请上传 .xlsx / .xls / .csv 文件）`);
    }
  }
}

async function handleGenerate(req, res) {
  try {
    const body = await readRequestBody(req);
    const { fields, files } = parseMultipartFormData(body, req.headers['content-type']);

    const storyFiles = files.filter((f) => f.fieldname === 'storyFiles' || f.fieldname === 'files');
    const defectFiles = files.filter((f) => f.fieldname === 'defectFiles');

    if (!storyFiles.length && !defectFiles.length) {
      return sendJson(res, 400, { ok: false, error: '请至少上传一个用户故事文档或缺陷文档（.xlsx / .xls / .csv）' });
    }

    validateFileExtensions([...storyFiles, ...defectFiles]);

    const baseTitle = String(fields.reportTitle || '').trim() || 'DMP迭代周会汇报';
    const deduplicate = fields.deduplicate !== 'false';
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(fields.referenceDate || '').trim())
      ? String(fields.referenceDate).trim()
      : new Date().toISOString().slice(0, 10);

    const ts = formatTimestamp(new Date());
    const prefix = sanitizeFilenamePart(baseTitle);

    let storyResult = null;
    let defectResult = null;

    if (storyFiles.length > 0) {
      const analysis = parseAndAnalyze(storyFiles, {
        deduplicate,
        referenceDate,
        reportTitle: baseTitle,
      });

      if (analysis.summary.totalStories === 0) {
        return sendJson(res, 400, {
          ok: false,
          error: '未能从「用户故事文档」中解析到有效数据，请检查表头是否包含「用户故事名称」「所属项目」等列。',
        });
      }

      const html = generateReportHtml(analysis);
      const report = saveReportFile(prefix, ts, html);
      storyResult = {
        report,
        summary: analysis.summary,
        meta: analysis.meta,
        missingDevelopersCount: analysis.alerts.missingPlanTestDevelopers.length,
        latestPlanTestCount: analysis.alerts.latestPlanTestStories.length,
      };
    }

    if (defectFiles.length > 0) {
      const defectTitle = baseTitle.includes('缺陷') ? baseTitle : `${baseTitle} - 缺陷分析报告`;
      const defectAnalysis = parseAndAnalyzeDefects(defectFiles, {
        deduplicate,
        reportTitle: defectTitle,
      });

      if (defectAnalysis.summary.totalBugs === 0) {
        return sendJson(res, 400, {
          ok: false,
          error: '未能从「缺陷文档」中解析到有效缺陷数据，请检查表头是否包含「缺陷编码」「缺陷标题」「项目名称」等列。',
        });
      }

      const defectHtml = generateDefectReportHtml(defectAnalysis);
      const defectPrefix = prefix.includes('缺陷') ? prefix : `${prefix}_缺陷报告`;
      const report = saveReportFile(defectPrefix, ts, defectHtml);
      defectResult = {
        report,
        summary: defectAnalysis.summary,
        meta: defectAnalysis.meta,
        defectTypeStats: defectAnalysis.defectTypeStats,
        personCount: defectAnalysis.personStats.filter((p) => !p.isUnassigned).length,
      };
    }

    return sendJson(res, 200, {
      ok: true,
      storyResult,
      defectResult,
      // Backward-compatible top-level fields if caller only expects single story report
      report: storyResult ? storyResult.report : defectResult.report,
      summary: storyResult ? storyResult.summary : defectResult.summary,
    });
  } catch (err) {
    console.error('Report generation error:', err);
    return sendJson(res, 400, {
      ok: false,
      error: err.message || '解析文件或生成报告时出错',
    });
  }
}

function handleListReports(res) {
  try {
    const entries = fs.existsSync(REPORTS_DIR)
      ? fs
          .readdirSync(REPORTS_DIR)
          .filter((name) => name.toLowerCase().endsWith('.html'))
          .map((filename) => {
            const fullPath = path.join(REPORTS_DIR, filename);
            const stat = fs.statSync(fullPath);
            const reportType = filename.includes('缺陷') ? 'defect' : 'story';
            return {
              filename,
              reportType,
              relativePath: path.join('reports', filename),
              size: stat.size,
              createdAt: stat.mtime.toISOString(),
              viewUrl: `/reports/${encodeURIComponent(filename)}`,
              downloadUrl: `/api/reports/${encodeURIComponent(filename)}/download`,
            };
          })
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      : [];

    return sendJson(res, 200, { ok: true, reportsDir: REPORTS_DIR, reports: entries });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message });
  }
}

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return sendText(res, 404, 'Not Found');
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const buf = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': buf.length,
  });
  res.end(buf);
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'POST' && pathname === '/api/generate') {
    return handleGenerate(req, res);
  }

  if (req.method === 'GET' && pathname === '/api/reports') {
    return handleListReports(res);
  }

  // Standup APIs
  if (req.method === 'GET' && pathname === '/api/standups') {
    return sendJson(res, 200, {
      ok: true,
      dataFile: standupStore.DATA_FILE,
      standups: standupStore.readStandups(),
    });
  }

  if (req.method === 'GET' && pathname === '/api/standups/export') {
    const data = JSON.stringify(standupStore.readStandups(), null, 2);
    const buf = Buffer.from(data, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': buf.length,
      'Content-Disposition': `attachment; filename="standups_backup_${formatTimestamp()}.json"`,
    });
    return res.end(buf);
  }

  if (req.method === 'POST' && pathname === '/api/standups') {
    return readRequestBody(req, 5 * 1024 * 1024)
      .then((buf) => {
        const payload = JSON.parse(buf.toString('utf8') || '{}');
        const created = standupStore.createStandup(payload);
        return sendJson(res, 201, { ok: true, standup: created });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '创建早会失败' }));
  }

  const standupIdMatch = pathname.match(/^\/api\/standups\/([^/]+)$/);
  if (standupIdMatch) {
    let targetId;
    try {
      targetId = decodeURIComponent(standupIdMatch[1]);
    } catch (_) {
      return sendJson(res, 400, { ok: false, error: '无效的早会 ID' });
    }
    if (req.method === 'PUT') {
      return readRequestBody(req, 5 * 1024 * 1024)
        .then((buf) => {
          const payload = JSON.parse(buf.toString('utf8') || '{}');
          const updated = standupStore.updateStandup(targetId, payload);
          if (!updated) return sendJson(res, 404, { ok: false, error: '早会记录不存在' });
          return sendJson(res, 200, { ok: true, standup: updated });
        })
        .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '更新早会失败' }));
    }
    if (req.method === 'DELETE') {
      const removed = standupStore.deleteStandup(targetId);
      if (!removed) return sendJson(res, 404, { ok: false, error: '早会记录不存在' });
      return sendJson(res, 200, { ok: true });
    }
  }

  // Member Management APIs
  if (req.method === 'GET' && pathname === '/api/members') {
    return sendJson(res, 200, {
      ok: true,
      dataFile: memberStore.MEMBERS_FILE,
      rolesFile: memberStore.ROLES_FILE,
      roles: memberStore.readRoles(),
      members: memberStore.readMembers(),
    });
  }

  // Role Management APIs
  if (req.method === 'POST' && pathname === '/api/roles') {
    return readRequestBody(req, 1024 * 1024)
      .then((buf) => {
        const payload = JSON.parse(buf.toString('utf8') || '{}');
        const roles = memberStore.addRole(payload.name);
        return sendJson(res, 201, { ok: true, roles });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '新增职位失败' }));
  }

  if (req.method === 'PUT' && pathname === '/api/roles') {
    return readRequestBody(req, 1024 * 1024)
      .then((buf) => {
        const payload = JSON.parse(buf.toString('utf8') || '{}');
        const result = memberStore.renameRole(payload.oldName, payload.newName);
        return sendJson(res, 200, { ok: true, roles: result.roles, members: result.members });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '重命名职位失败' }));
  }

  const roleNameMatch = pathname.match(/^\/api\/roles\/([^/]+)$/);
  if (req.method === 'DELETE' && roleNameMatch) {
    let targetRole;
    try {
      targetRole = decodeURIComponent(roleNameMatch[1]);
    } catch (_) {
      return sendJson(res, 400, { ok: false, error: '无效的职位名称' });
    }
    const result = memberStore.deleteRole(targetRole);
    if (!result) return sendJson(res, 404, { ok: false, error: '职位不存在' });
    return sendJson(res, 200, { ok: true, roles: result.roles, members: result.members });
  }

  if (req.method === 'POST' && pathname === '/api/members') {
    return readRequestBody(req, 1024 * 1024)
      .then((buf) => {
        const payload = JSON.parse(buf.toString('utf8') || '{}');
        const created = memberStore.createMember(payload);
        return sendJson(res, 201, { ok: true, member: created });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '添加人员失败' }));
  }

  const memberIdMatch = pathname.match(/^\/api\/members\/([^/]+)$/);
  if (memberIdMatch) {
    let targetId;
    try {
      targetId = decodeURIComponent(memberIdMatch[1]);
    } catch (_) {
      return sendJson(res, 400, { ok: false, error: '无效的人员 ID' });
    }
    if (req.method === 'PUT') {
      return readRequestBody(req, 1024 * 1024)
        .then((buf) => {
          const payload = JSON.parse(buf.toString('utf8') || '{}');
          const updated = memberStore.updateMember(targetId, payload);
          if (!updated) return sendJson(res, 404, { ok: false, error: '人员不存在' });
          return sendJson(res, 200, { ok: true, member: updated });
        })
        .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '更新人员失败' }));
    }
    if (req.method === 'DELETE') {
      const removed = memberStore.deleteMember(targetId);
      if (!removed) return sendJson(res, 404, { ok: false, error: '人员不存在' });
      return sendJson(res, 200, { ok: true });
    }
  }

  // Category (板块) Management APIs
  if (req.method === 'GET' && pathname === '/api/categories') {
    const standups = standupStore.readStandups();
    return sendJson(res, 200, {
      ok: true,
      dataFile: categoryStore.CATEGORIES_FILE,
      colorPresets: categoryStore.COLOR_PRESETS,
      iconPresets: categoryStore.ICON_PRESETS,
      categories: categoryStore.listCategoriesWithUsage(standups),
    });
  }

  if (req.method === 'POST' && pathname === '/api/categories') {
    return readRequestBody(req, 1024 * 1024)
      .then((buf) => {
        const payload = JSON.parse(buf.toString('utf8') || '{}');
        const created = categoryStore.createCategory(payload);
        const standups = standupStore.readStandups();
        return sendJson(res, 201, {
          ok: true,
          category: created,
          categories: categoryStore.listCategoriesWithUsage(standups),
        });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '新增板块失败' }));
  }

  const categoryIdMatch = pathname.match(/^\/api\/categories\/([^/]+)$/);
  if (categoryIdMatch) {
    let targetId;
    try {
      targetId = decodeURIComponent(categoryIdMatch[1]);
    } catch (_) {
      return sendJson(res, 400, { ok: false, error: '无效的板块 ID' });
    }
    if (req.method === 'PUT') {
      return readRequestBody(req, 1024 * 1024)
        .then((buf) => {
          const payload = JSON.parse(buf.toString('utf8') || '{}');
          const updated = categoryStore.updateCategory(targetId, payload);
          if (!updated) return sendJson(res, 404, { ok: false, error: '板块不存在' });
          const standups = standupStore.readStandups();
          return sendJson(res, 200, {
            ok: true,
            category: updated,
            categories: categoryStore.listCategoriesWithUsage(standups),
          });
        })
        .catch((err) => sendJson(res, 400, { ok: false, error: err.message || '修改板块失败' }));
    }
    if (req.method === 'DELETE') {
      try {
        const standups = standupStore.readStandups();
        const result = categoryStore.deleteCategory(targetId, standups);
        if (!result.found) return sendJson(res, 404, { ok: false, error: '板块不存在' });
        return sendJson(res, 200, {
          ok: true,
          categories: categoryStore.listCategoriesWithUsage(standups),
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message || '删除板块失败' });
      }
    }
  }

  const downloadMatch = pathname.match(/^\/api\/reports\/([^/]+)\/download$/);
  if (req.method === 'GET' && downloadMatch) {
    const fullPath = resolveSafeReportPath(downloadMatch[1]);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return sendJson(res, 404, { ok: false, error: '报告文件不存在' });
    }
    const filename = path.basename(fullPath);
    const buf = fs.readFileSync(fullPath);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': buf.length,
      'Content-Disposition': `attachment; filename="report.html"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    });
    return res.end(buf);
  }

  const deleteMatch = pathname.match(/^\/api\/reports\/([^/]+)$/);
  if (req.method === 'DELETE' && deleteMatch) {
    const fullPath = resolveSafeReportPath(deleteMatch[1]);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return sendJson(res, 404, { ok: false, error: '报告文件不存在' });
    }
    try {
      fs.unlinkSync(fullPath);
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  const viewMatch = pathname.match(/^\/reports\/([^/]+)$/);
  if (req.method === 'GET' && viewMatch) {
    const fullPath = resolveSafeReportPath(viewMatch[1]);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return sendText(res, 404, '报告文件不存在');
    }
    return serveStaticFile(res, fullPath);
  }

  if (req.method === 'GET' && (pathname === '/standup' || pathname === '/standup/')) {
    return serveStaticFile(res, path.join(PUBLIC_DIR, 'standup.html'));
  }

  if (req.method === 'GET' && (pathname === '/settings' || pathname === '/settings/' || pathname === '/members' || pathname === '/members/')) {
    return serveStaticFile(res, path.join(PUBLIC_DIR, 'settings.html'));
  }

  if (req.method === 'GET') {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const safeStatic = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!safeStatic.startsWith(PUBLIC_DIR)) {
      return sendText(res, 403, 'Forbidden');
    }
    return serveStaticFile(res, safeStatic);
  }

  return sendText(res, 405, 'Method Not Allowed');
});

function isPrivateLanIpv4(ip) {
  if (/^192\.168\./.test(ip) || /^10\./.test(ip)) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const second = Number(m[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function getLanAddresses() {
  const ifaces = os.networkInterfaces();
  const privateIps = [];
  const otherIps = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (isPrivateLanIpv4(info.address)) {
        privateIps.push({ name, address: info.address });
      } else if (!/^198\.18\./.test(info.address) && !/^169\.254\./.test(info.address)) {
        otherIps.push({ name, address: info.address });
      }
    }
  }
  return privateIps.length ? privateIps : otherIps;
}

server.listen(PORT, HOST, () => {
  const lanList = getLanAddresses();
  console.log(`\n=======================================================`);
  console.log(`  DMP 迭代周会项目汇报网站已启动！（零依赖纯 Node.js）`);
  console.log(`  本机访问:     http://localhost:${PORT}/`);
  if (lanList.length) {
    for (const item of lanList) {
      console.log(`  内网访问(${item.name}):`);
      console.log(`    - 迭代与缺陷报告: http://${item.address}:${PORT}/`);
      console.log(`    - 周一早会看板:   http://${item.address}:${PORT}/standup`);
      console.log(`    - 系统设置:       http://${item.address}:${PORT}/settings`);
    }
  } else {
    console.log(`  内网监听已开启 (0.0.0.0:${PORT})，请用本机局域网 IP 访问`);
  }
  console.log(`  报告输出目录: ${REPORTS_DIR}`);
  console.log(`  早会本地数据: ${standupStore.DATA_FILE}`);
  console.log(`  人员本地数据: ${memberStore.MEMBERS_FILE}`);
  console.log(`=======================================================\n`);
});
