const storyDropzone = document.getElementById('storyDropzone');
const storyFileInput = document.getElementById('storyFileInput');
const chooseStoryBtn = document.getElementById('chooseStoryBtn');
const storyFileListWrap = document.getElementById('storyFileListWrap');
const storyFileListEl = document.getElementById('storyFileList');
const storyFileCountEl = document.getElementById('storyFileCount');
const clearStoryBtn = document.getElementById('clearStoryBtn');

const defectDropzone = document.getElementById('defectDropzone');
const defectFileInput = document.getElementById('defectFileInput');
const chooseDefectBtn = document.getElementById('chooseDefectBtn');
const defectFileListWrap = document.getElementById('defectFileListWrap');
const defectFileListEl = document.getElementById('defectFileList');
const defectFileCountEl = document.getElementById('defectFileCount');
const clearDefectBtn = document.getElementById('clearDefectBtn');

const generateBtn = document.getElementById('generateBtn');
const generateBtnText = document.getElementById('generateBtnText');
const errorBox = document.getElementById('errorBox');
const resultsContainer = document.getElementById('resultsContainer');
const historyList = document.getElementById('historyList');
const historyTabs = document.getElementById('historyTabs');
const reportsDirTip = document.getElementById('reportsDirTip');
const refreshReportsBtn = document.getElementById('refreshReportsBtn');
const referenceDateInput = document.getElementById('referenceDate');

let storyFiles = [];
let defectFiles = [];
let allReportsCache = [];
let currentHistoryFilter = 'all';

function getLocalToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
referenceDateInput.value = getLocalToday();

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function showError(msg) {
  if (!msg) {
    errorBox.classList.add('hidden');
    errorBox.textContent = '';
    return;
  }
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}

function updateGenerateButton() {
  const hasStory = storyFiles.length > 0;
  const hasDefect = defectFiles.length > 0;
  generateBtn.disabled = !hasStory && !hasDefect;

  if (hasStory && hasDefect) {
    generateBtnText.textContent = `同时生成「用户故事」+「缺陷」两份 HTML 报告`;
  } else if (hasStory) {
    generateBtnText.textContent = `解析用户故事文档并生成 HTML 报告`;
  } else if (hasDefect) {
    generateBtnText.textContent = `解析缺陷文档并生成缺陷 HTML 报告`;
  } else {
    generateBtnText.textContent = `请先上传用户故事或缺陷文档`;
  }
}

function addFilesToBucket(bucketName, incomingList) {
  showError('');
  const bucket = bucketName === 'defect' ? defectFiles : storyFiles;
  const incoming = Array.from(incomingList || []);
  let added = 0;
  let skipped = 0;

  for (const file of incoming) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      skipped++;
      continue;
    }
    const exists = bucket.some((f) => f.name === file.name && f.size === file.size);
    if (!exists) {
      bucket.push(file);
      added++;
    }
  }

  if (skipped > 0) {
    showError(`已忽略 ${skipped} 个不支持格式的文件，仅支持 .xlsx / .xls / .csv`);
  }
  if (added > 0) {
    renderFileLists();
  }
}

function renderFileLists() {
  // Stories list
  storyFileCountEl.textContent = storyFiles.length;
  if (storyFiles.length === 0) {
    storyFileListWrap.classList.add('hidden');
    storyFileListEl.innerHTML = '';
  } else {
    storyFileListWrap.classList.remove('hidden');
    storyFileListEl.innerHTML = storyFiles
      .map((f, idx) => {
        const ext = f.name.split('.').pop().toLowerCase();
        return `
        <li class="file-item">
          <div class="file-meta">
            <span class="file-ext">${esc(ext)}</span>
            <span class="file-name" title="${esc(f.name)}">${esc(f.name)}</span>
            <span class="file-size">${formatBytes(f.size)}</span>
          </div>
          <button type="button" class="remove-btn" onclick="removeBucketFile('story', ${idx})" title="移除">×</button>
        </li>`;
      })
      .join('');
  }

  // Defects list
  defectFileCountEl.textContent = defectFiles.length;
  if (defectFiles.length === 0) {
    defectFileListWrap.classList.add('hidden');
    defectFileListEl.innerHTML = '';
  } else {
    defectFileListWrap.classList.remove('hidden');
    defectFileListEl.innerHTML = defectFiles
      .map((f, idx) => {
        const ext = f.name.split('.').pop().toLowerCase();
        return `
        <li class="file-item">
          <div class="file-meta">
            <span class="file-ext file-ext-defect">${esc(ext)}</span>
            <span class="file-name" title="${esc(f.name)}">${esc(f.name)}</span>
            <span class="file-size">${formatBytes(f.size)}</span>
          </div>
          <button type="button" class="remove-btn" onclick="removeBucketFile('defect', ${idx})" title="移除">×</button>
        </li>`;
      })
      .join('');
  }

  updateGenerateButton();
}

window.removeBucketFile = function (bucketName, index) {
  if (bucketName === 'defect') defectFiles.splice(index, 1);
  else storyFiles.splice(index, 1);
  renderFileLists();
};

function bindDropzone(zone, input, btn, bucketName) {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    input.click();
  });
  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', (e) => {
    addFilesToBucket(bucketName, e.target.files);
    input.value = '';
  });
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    addFilesToBucket(bucketName, e.dataTransfer.files);
  });
}

bindDropzone(storyDropzone, storyFileInput, chooseStoryBtn, 'story');
bindDropzone(defectDropzone, defectFileInput, chooseDefectBtn, 'defect');

clearStoryBtn.addEventListener('click', () => {
  storyFiles = [];
  renderFileLists();
  showError('');
});
clearDefectBtn.addEventListener('click', () => {
  defectFiles = [];
  renderFileLists();
  showError('');
});

generateBtn.addEventListener('click', async () => {
  if (!storyFiles.length && !defectFiles.length) return;
  showError('');
  generateBtn.disabled = true;
  generateBtnText.textContent = '正在解析数据并生成 HTML 报告...';

  try {
    const formData = new FormData();
    for (const file of storyFiles) formData.append('storyFiles', file);
    for (const file of defectFiles) formData.append('defectFiles', file);
    formData.append('reportTitle', document.getElementById('reportTitle').value.trim() || 'DMP迭代周会汇报');
    formData.append('referenceDate', referenceDateInput.value || getLocalToday());
    formData.append('deduplicate', document.getElementById('deduplicate').checked ? 'true' : 'false');

    const res = await fetch('/api/generate', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok || !data.ok) {
      throw new Error(data.error || '生成失败');
    }

    renderResults(data);
    const count = (data.storyResult ? 1 : 0) + (data.defectResult ? 1 : 0);
    showToast(`成功生成 ${count} 份 HTML 报告并保存到 reports 目录！`);
    loadHistoryReports();
  } catch (err) {
    showError(err.message || '请求失败，请检查服务是否正常运行');
  } finally {
    updateGenerateButton();
  }
});

function renderResults(data) {
  const cards = [];

  if (data.storyResult) {
    const { report, summary, missingDevelopersCount } = data.storyResult;
    cards.push(`
      <div class="result-card">
        <div class="result-top">
          <div>
            <div class="result-badge">用户故事报告 · 已保存到本地目录</div>
            <h3>${esc(report.filename)}</h3>
            <div class="result-path">保存路径：${esc(report.fullPath)}</div>
          </div>
          <div class="result-actions">
            <a href="${esc(report.viewUrl)}" target="_blank" class="btn btn-primary btn-sm">打开报告</a>
            <a href="${esc(report.downloadUrl)}" class="btn btn-outline btn-sm">下载</a>
          </div>
        </div>
        <div class="result-stats">
          <div class="mini-stat"><div class="mini-stat-label">用户故事总数</div><div class="mini-stat-val">${summary.totalStories}</div></div>
          <div class="mini-stat"><div class="mini-stat-label">大迭代 / 项目</div><div class="mini-stat-val">${summary.totalIterations} / ${summary.totalProjects}</div></div>
          <div class="mini-stat"><div class="mini-stat-label">【内建需求】</div><div class="mini-stat-val">${summary.totalInternalBuild} <small style="font-size:12px;color:#4f46e5;">(${summary.internalBuildRate}%)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">研发自测</div><div class="mini-stat-val">${summary.totalDevSelfTest} <small style="font-size:12px;color:#0d9488;">(${summary.devSelfTestRate}%)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">未填提测时间</div><div class="mini-stat-val" style="color:${summary.totalMissingPlanTest > 0 ? '#dc2626' : '#16a34a'};">${summary.totalMissingPlanTest} <small style="font-size:12px;">(${missingDevelopersCount}人)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">最晚计划提测</div><div class="mini-stat-val" style="font-size:14.5px;color:#7c3aed;">${esc(summary.latestPlanTestDate || '暂无')}</div></div>
        </div>
      </div>
    `);
  }

  if (data.defectResult) {
    const { report, summary } = data.defectResult;
    cards.push(`
      <div class="result-card result-card-defect">
        <div class="result-top">
          <div>
            <div class="result-badge result-badge-defect">缺陷分析报告 · 已保存到本地目录</div>
            <h3>${esc(report.filename)}</h3>
            <div class="result-path">保存路径：${esc(report.fullPath)}</div>
          </div>
          <div class="result-actions">
            <a href="${esc(report.viewUrl)}" target="_blank" class="btn btn-defect btn-sm">打开缺陷报告</a>
            <a href="${esc(report.downloadUrl)}" class="btn btn-outline-defect btn-sm">下载</a>
          </div>
        </div>
        <div class="result-stats">
          <div class="mini-stat"><div class="mini-stat-label">Bug 总数</div><div class="mini-stat-val">${summary.totalBugs}</div></div>
          <div class="mini-stat"><div class="mini-stat-label">Web 端 Bug</div><div class="mini-stat-val" style="color:#4f46e5;">${summary.webBugs} <small style="font-size:12px;">(${summary.webRate}%)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">App 端 Bug</div><div class="mini-stat-val" style="color:#0d9488;">${summary.appBugs} <small style="font-size:12px;">(${summary.appRate}%)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">最高发缺陷类型</div><div class="mini-stat-val" style="font-size:14px;">${esc(summary.topDefectType ? summary.topDefectType.label + ' (' + summary.topDefectType.rate + '%)' : '-')}</div></div>
          <div class="mini-stat"><div class="mini-stat-label">未闭环 Bug</div><div class="mini-stat-val" style="color:${summary.openBugs > 0 ? '#dc2626' : '#16a34a'};">${summary.openBugs} <small style="font-size:12px;">(闭环 ${summary.closeRate}%)</small></div></div>
          <div class="mini-stat"><div class="mini-stat-label">高优先级 Bug</div><div class="mini-stat-val" style="color:#e11d48;">${summary.highPriorityBugs} <small style="font-size:12px;">(${summary.highPriorityRate}%)</small></div></div>
        </div>
      </div>
    `);
  }

  resultsContainer.innerHTML = cards.join('');
  resultsContainer.classList.remove('hidden');
}

function renderHistoryList() {
  const list =
    currentHistoryFilter === 'all'
      ? allReportsCache
      : allReportsCache.filter((r) => r.reportType === currentHistoryFilter);

  if (!list.length) {
    historyList.innerHTML = '<div class="empty-state">暂无对应类型的历史报告。</div>';
    return;
  }

  historyList.innerHTML = list
    .map((r) => {
      const isDefect = r.reportType === 'defect';
      return `
      <div class="history-item">
        <div class="history-head">
          <span class="history-type-pill ${isDefect ? 'pill-defect' : 'pill-story'}">${isDefect ? '缺陷报告' : '用户故事'}</span>
          <span class="history-title">${esc(r.filename)}</span>
        </div>
        <div class="history-meta">${formatDateTime(r.createdAt)} · ${formatBytes(r.size)}</div>
        <div class="history-actions">
          <a href="${esc(r.viewUrl)}" target="_blank" class="btn ${isDefect ? 'btn-defect' : 'btn-primary'} btn-xs">打开查看</a>
          <a href="${esc(r.downloadUrl)}" class="btn btn-outline btn-xs">下载 HTML</a>
          <button type="button" class="btn btn-danger-ghost btn-xs" onclick="deleteReport('${esc(r.filename)}')">删除</button>
        </div>
      </div>`;
    })
    .join('');
}

async function loadHistoryReports() {
  try {
    const res = await fetch('/api/reports');
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);

    reportsDirTip.textContent = `归档目录：${data.reportsDir}`;
    allReportsCache = data.reports || [];
    renderHistoryList();
  } catch (err) {
    historyList.innerHTML = `<div class="empty-state">加载失败：${esc(err.message)}</div>`;
  }
}

historyTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.history-tab');
  if (!btn) return;
  currentHistoryFilter = btn.dataset.type || 'all';
  historyTabs.querySelectorAll('.history-tab').forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  renderHistoryList();
});

window.deleteReport = async function (filename) {
  if (!confirm(`确定要删除报告「${filename}」吗？`)) return;
  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '删除失败');
    showToast('已删除报告');
    loadHistoryReports();
  } catch (err) {
    showToast('删除失败：' + err.message);
  }
};

refreshReportsBtn.addEventListener('click', loadHistoryReports);
loadHistoryReports();
updateGenerateButton();
