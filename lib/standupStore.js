const fs = require('fs');
const path = require('path');
const categoryStore = require('./categoryStore');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'standups.json');

/**
 * Short-name alias map matched against the 32 team members.
 */
const OWNER_ALIAS_MAP = {
  建菊: '刘建菊',
  文捷: '许文捷',
  攀文: '丁攀文',
  家兴: '曹家兴',
  立圆: '方立圆',
  文苑: '曾文苑',
  瑞文: '李瑞文',
  惠英: '詹惠英',
};

/**
 * Initial 11 Monday morning meetings imported faithfully from the user's Excel,
 * with all short names normalized to full team member names.
 */
function buildInitialStandups() {
  return [
    {
      id: 'standup-2026-11-23',
      date: '2026-11-23',
      title: '2026-11-23 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1123-1',
          name: '4.9.0',
          schedule: '11月04提测 11月23后端web端 24客户端',
          category: 'release',
          items: [
            { id: 'it-1123-1', content: '版本发布', owners: '全员', status: 'in_progress', priority: 'high', note: '' },
          ],
        },
        {
          id: 'sec-1123-2',
          name: '国际版4.9.1',
          schedule: '12月2日发布',
          category: 'intl',
          items: [
            { id: 'it-1123-2', content: 'WhatsApp接入', owners: '刘建菊 谭义', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1123-3', content: '10封邮件的邮件运营数据获取（开发自测）', owners: '许文捷', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1123-3',
          name: '4.10.0',
          schedule: '预计12月1日提测（部分4号）  12月23日发布后端web端 24客户端',
          category: 'iteration',
          items: [
            { id: 'it-1123-4', content: '周迭代任务开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1123-5', content: '免费版需求完善与开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '相关开发' },
          ],
        },
        {
          id: 'sec-1123-4',
          name: '其它事项',
          schedule: '',
          category: 'other',
          items: [
            { id: 'it-1123-6', content: '分表（剩余库）数据迁移 26日0点停机', owners: '周鑫 丁攀文', status: 'in_progress', priority: 'high', note: '' },
            { id: 'it-1123-7', content: 'MCP 需求跟进（国际版）', owners: '周鑫 王仲欢 罗永宝 丁攀文', status: 'in_progress', priority: 'normal', note: '丁攀文（服务部署）' },
            { id: 'it-1123-8', content: 'P0用例执行', owners: '全员', status: 'in_progress', priority: 'normal', note: '开发全员' },
          ],
        },
      ],
      createdAt: '2026-11-23T09:00:00.000Z',
      updatedAt: '2026-11-23T09:00:00.000Z',
    },
    {
      id: 'standup-2026-11-16',
      date: '2026-11-16',
      title: '2026-11-16 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1116-1',
          name: '4.9.0',
          schedule: '11月04提测 11月23后端web端 24客户端',
          category: 'release',
          items: [
            { id: 'it-1116-1', content: '任务开发与按时提测', owners: '全员', status: 'done', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1116-2',
          name: '国际版4.9.1',
          schedule: '12月2日发布',
          category: 'intl',
          items: [
            { id: 'it-1116-2', content: 'WhatsApp账号跟进', owners: '刘建菊 曹家兴 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1116-3', content: '10封邮件的邮件运营数据获取', owners: '许文捷', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1116-3',
          name: '4.10.0',
          schedule: '预计12月1日提测  12月23日发布后端web端 24客户端',
          category: 'iteration',
          items: [
            { id: 'it-1116-4', content: '周迭代任务开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1116-5', content: '免费版需求完善与开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '相关开发' },
          ],
        },
        {
          id: 'sec-1116-4',
          name: '其它事项',
          schedule: '',
          category: 'other',
          items: [
            { id: 'it-1116-6', content: '分表（剩余库）数据迁移 26日0点停机', owners: '周鑫 丁攀文', status: 'in_progress', priority: 'high', note: '' },
            { id: 'it-1116-7', content: 'MCP 需求跟进（国际版）', owners: '周鑫 王仲欢 罗永宝 丁攀文', status: 'in_progress', priority: 'normal', note: '丁攀文（服务部署）' },
          ],
        },
      ],
      createdAt: '2026-11-16T09:00:00.000Z',
      updatedAt: '2026-11-16T09:00:00.000Z',
    },
    {
      id: 'standup-2026-11-09',
      date: '2026-11-09',
      title: '2026-11-09 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1109-1',
          name: '4.9.0',
          schedule: '11月04提测 11月23后端web端 24客户端',
          category: 'release',
          items: [
            { id: 'it-1109-1', content: 'WhatsApp账号跟进', owners: '刘建菊 曹家兴 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1109-2', content: '任务开发与按时提测', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1109-3', content: '分享小程序跟进', owners: '曾文苑 李刚', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1109-2',
          name: '4.10.0',
          schedule: '',
          category: 'iteration',
          items: [
            { id: 'it-1109-4', content: '周迭代任务开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1109-5', content: '免费版需求与开发对齐', owners: '方立圆', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1109-3',
          name: '其它事项',
          schedule: '',
          category: 'other',
          items: [
            { id: 'it-1109-6', content: '模拟验证分表数据迁移', owners: '赵刚 周鑫 丁攀文', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1109-7', content: 'MCP 需求跟进', owners: '周鑫 王仲欢 罗永宝 丁攀文', status: 'in_progress', priority: 'normal', note: '丁攀文（服务部署）' },
          ],
        },
      ],
      createdAt: '2026-11-09T09:00:00.000Z',
      updatedAt: '2026-11-09T09:00:00.000Z',
    },
    {
      id: 'standup-2026-11-02',
      date: '2026-11-02',
      title: '2026-11-02 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1102-1',
          name: '4.9.0',
          schedule: '11月04提测 11月23后端web端 24客户端',
          category: 'release',
          items: [
            { id: 'it-1102-1', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1102-2', content: '任务开发与按时提测', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-1102-2',
          name: '4.10.0',
          schedule: '',
          category: 'iteration',
          items: [
            { id: 'it-1102-3', content: '周迭代任务分配与开发', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-11-02T09:00:00.000Z',
      updatedAt: '2026-11-02T09:00:00.000Z',
    },
    {
      id: 'standup-2026-10-26',
      date: '2026-10-26',
      title: '2026-10-26 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1026-1',
          name: '4.9.0',
          schedule: '11月04提测 11月23后端web端 24客户端',
          category: 'iteration',
          items: [
            { id: 'it-1026-1', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1026-2', content: '用户体验流程优化需求 UI', owners: '李敏 李瑞文', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-10-26T09:00:00.000Z',
      updatedAt: '2026-10-26T09:00:00.000Z',
    },
    {
      id: 'standup-2026-10-19',
      date: '2026-10-19',
      title: '2026-10-19 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-1019-1',
          name: '4.8.0',
          schedule: '10月19发布',
          category: 'release',
          items: [
            { id: 'it-1019-1', content: '问题跟进', owners: '全员', status: 'in_progress', priority: 'high', note: '目前5项bug' },
          ],
        },
        {
          id: 'sec-1019-2',
          name: '4.9.0',
          schedule: '11月',
          category: 'iteration',
          items: [
            { id: 'it-1019-2', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1019-3', content: '按单对账需求UI', owners: '陈滢 李敏', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1019-4', content: '用户体验流程优化需求 需求数据完善', owners: '李瑞文 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1019-5', content: '用户体验流程优化需求 UI', owners: '李敏 李瑞文', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-1019-6', content: '4.9版本内容 与开发时间  提测时间', owners: '全员', status: 'in_progress', priority: 'normal', note: '流转节点：产品 -> 开发 -> 测试 -> 项目管理' },
          ],
        },
      ],
      createdAt: '2026-10-19T09:00:00.000Z',
      updatedAt: '2026-10-19T09:00:00.000Z',
    },
    {
      id: 'standup-2026-09-28-2',
      date: '2026-09-28',
      title: '2026-09-28 早会（修订版）',
      summaryNote: '原表格中有两份 2026-9-28 早会记录，此份为 4.8.0 调整为 10月19发布 的版本，可按需修改日期。',
      sections: [
        {
          id: 'sec-0928b-1',
          name: '4.8.0',
          schedule: '10月19发布',
          category: 'release',
          items: [
            { id: 'it-0928b-1', content: '问题跟进', owners: '全员', status: 'in_progress', priority: 'high', note: '目前5项bug' },
          ],
        },
        {
          id: 'sec-0928b-2',
          name: '4.9.0',
          schedule: '11月',
          category: 'iteration',
          items: [
            { id: 'it-0928b-2', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928b-3', content: '按单对账需求（需求讲解）', owners: '陈滢', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928b-4', content: '用户体验流程优化需求 需求数据完善', owners: '李瑞文', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928b-5', content: '4.9 UI时间', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-09-28T10:00:00.000Z',
      updatedAt: '2026-09-28T10:00:00.000Z',
    },
    {
      id: 'standup-2026-09-28-1',
      date: '2026-09-28',
      title: '2026-09-28 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-0928a-1',
          name: '4.8.0',
          schedule: 'WhatsApp 10月10日提测 其余最晚10月8日 10月21发布',
          category: 'release',
          items: [
            { id: 'it-0928a-1', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928a-2', content: '群内问题 收集文档', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-0928a-2',
          name: '4.9.0',
          schedule: '11月',
          category: 'iteration',
          items: [
            { id: 'it-0928a-3', content: '按单对账需求（需求讲解）', owners: '陈滢', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928a-4', content: '用户体验流程优化需求 需求数据完善', owners: '李瑞文', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0928a-5', content: '4.9 UI时间', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-09-28T09:00:00.000Z',
      updatedAt: '2026-09-28T09:00:00.000Z',
    },
    {
      id: 'standup-2026-09-21',
      date: '2026-09-21',
      title: '2026-09-21 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-0921-1',
          name: '4.7.0',
          schedule: '21号发后端 web端  22号app',
          category: 'release',
          items: [
            { id: 'it-0921-1', content: 'bug跟进（目前还有2项bug）', owners: '', status: 'in_progress', priority: 'high', note: '跟进角色：产品' },
          ],
        },
        {
          id: 'sec-0921-2',
          name: '4.8.0',
          schedule: '10月发布',
          category: 'iteration',
          items: [
            { id: 'it-0921-2', content: '测试根据提测时间 这两天确定测试完成时间', owners: '赵刚 詹惠英', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0921-3', content: 'WhatsApp账号跟进', owners: '刘建菊 谭义', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0921-4', content: '群内问题 收集文档', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-0921-3',
          name: '4.9.0',
          schedule: '11月',
          category: 'iteration',
          items: [
            { id: 'it-0921-5', content: '按单对账需求（需求讲解）', owners: '陈滢', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0921-6', content: '用户体验流程优化需求（共创1轮 还存在较多问题）', owners: '李瑞文', status: 'risk', priority: 'high', note: '' },
          ],
        },
      ],
      createdAt: '2026-09-21T09:00:00.000Z',
      updatedAt: '2026-09-21T09:00:00.000Z',
    },
    {
      id: 'standup-2026-09-14',
      date: '2026-09-14',
      title: '2026-09-14 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-0914-1',
          name: '4.7.0',
          schedule: '21号发后端 web端  22号app',
          category: 'release',
          items: [
            { id: 'it-0914-1', content: 'bug跟进（目前还有10项bug）', owners: '全员', status: 'in_progress', priority: 'high', note: '' },
            { id: 'it-0914-2', content: '4.7超过3天的bug需要注意', owners: '方立圆', status: 'risk', priority: 'high', note: '' },
            { id: 'it-0914-3', content: 'UI是否开始验收，验收情况', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-0914-2',
          name: '4.8.0',
          schedule: '10月发布',
          category: 'iteration',
          items: [
            { id: 'it-0914-4', content: '国际版分享有礼需求UI', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0914-5', content: 'WhatsApp需求UI', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0914-6', content: 'UI出来后评估开发测时间，确定4.8上线时间', owners: '曾文苑 刘建菊 周鑫', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0914-7', content: '群内问题 收集文档', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
        {
          id: 'sec-0914-3',
          name: '4.9.0',
          schedule: '11月',
          category: 'iteration',
          items: [
            { id: 'it-0914-8', content: '按单对账需求', owners: '陈滢', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0914-9', content: '用户体验流程优化需求', owners: '李瑞文', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-09-14T09:00:00.000Z',
      updatedAt: '2026-09-14T09:00:00.000Z',
    },
    {
      id: 'standup-2026-09-07',
      date: '2026-09-07',
      title: '2026-09-07 早会',
      summaryNote: '',
      sections: [
        {
          id: 'sec-0907-1',
          name: '4.7.0',
          schedule: '21号发后端 web端',
          category: 'release',
          items: [
            { id: 'it-0907-1', content: 'bug跟进（目前还有6项bug）', owners: '全员', status: 'in_progress', priority: 'high', note: '' },
            { id: 'it-0907-2', content: '【谷歌支付】使用谷歌进行订阅产品时，当对应的地区没有配置价格时，建议立即订阅按钮展示为：“不支持购买”', owners: '赵刚 方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-3', content: 'UI验收时间', owners: '', status: 'in_progress', priority: 'normal', note: '提测系统稳定后 测试通知UI外网验收' },
          ],
        },
        {
          id: 'sec-0907-2',
          name: '4.8.0',
          schedule: '10月底发布',
          category: 'iteration',
          items: [
            { id: 'it-0907-4', content: '剔除国际版操作记录', owners: '', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-5', content: '开始4.8.0迭代开发（8项用户故事）', owners: '全员', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-6', content: '开始4.8.0迭代UI（产品）', owners: '李敏', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-7', content: '国际版分享有礼需求UI', owners: '', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-8', content: 'WhatsApp需求讲解', owners: '方立圆', status: 'in_progress', priority: 'normal', note: '' },
            { id: 'it-0907-9', content: '星火需求评审 2个', owners: '', status: 'in_progress', priority: 'normal', note: '' },
          ],
        },
      ],
      createdAt: '2026-09-07T09:00:00.000Z',
      updatedAt: '2026-09-07T09:00:00.000Z',
    },
  ];
}

function normalizeOwnersField(raw) {
  let parts = [];
  if (Array.isArray(raw)) {
    parts = raw.map((s) => String(s || '').trim()).filter(Boolean);
  } else {
    parts = String(raw || '')
      .trim()
      .split(/[\s,，、;；]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const mapped = parts.map((name) => OWNER_ALIAS_MAP[name] || name);
  return [...new Set(mapped)].join(' ');
}

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial = buildInitialStandups();
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function sortStandupsDesc(list) {
  return [...list].sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

function readStandups() {
  ensureStore();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sortStandupsDesc(parsed) : [];
  } catch (err) {
    console.error('Failed to read standups.json:', err);
    return [];
  }
}

function writeStandups(list) {
  ensureStore();
  const sorted = sortStandupsDesc(list);
  fs.writeFileSync(DATA_FILE, JSON.stringify(sorted, null, 2), 'utf8');
  return sorted;
}

function genId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeMeetingPayload(payload, existing = null) {
  const nowIso = new Date().toISOString();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.date || '').trim())
    ? String(payload.date).trim()
    : existing?.date || nowIso.slice(0, 10);
  const title = String(payload.title || '').trim() || `${date} 早会`;
  const summaryNote = String(payload.summaryNote || '').trim();

  const availableCategories = categoryStore.readCategories();
  const validCategoryIds = new Set(availableCategories.map((c) => c.id));
  const defaultCategoryId = availableCategories[0] ? availableCategories[0].id : 'iteration';

  const rawSections = Array.isArray(payload.sections) ? payload.sections : [];
  const sections = rawSections.map((sec) => {
    const category = validCategoryIds.has(sec.category) ? sec.category : defaultCategoryId;
    const rawItems = Array.isArray(sec.items) ? sec.items : [];
    const items = rawItems.map((it) => {
      const validStatuses = ['todo', 'in_progress', 'done', 'risk'];
      const status = validStatuses.includes(it.status) ? it.status : 'in_progress';
      const priority = it.priority === 'high' ? 'high' : 'normal';
      return {
        id: String(it.id || genId('it')),
        content: String(it.content || '').trim(),
        owners: normalizeOwnersField(it.owners),
        status,
        priority,
        note: String(it.note || '').trim(),
      };
    });
    return {
      id: String(sec.id || genId('sec')),
      name: String(sec.name || '').trim() || '未命名分组',
      schedule: String(sec.schedule || '').trim(),
      category,
      items,
    };
  });

  return {
    id: existing ? existing.id : String(payload.id || genId('standup')),
    date,
    title,
    summaryNote,
    sections,
    createdAt: existing ? existing.createdAt : nowIso,
    updatedAt: nowIso,
  };
}

function createStandup(payload) {
  const list = readStandups();
  const created = sanitizeMeetingPayload(payload, null);
  list.unshift(created);
  writeStandups(list);
  return created;
}

function updateStandup(id, payload) {
  const list = readStandups();
  const idx = list.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  const updated = sanitizeMeetingPayload(payload, list[idx]);
  list[idx] = updated;
  writeStandups(list);
  return updated;
}

function deleteStandup(id) {
  const list = readStandups();
  const next = list.filter((m) => m.id !== id);
  if (next.length === list.length) return false;
  writeStandups(next);
  return true;
}

module.exports = {
  DATA_FILE,
  OWNER_ALIAS_MAP,
  buildInitialStandups,
  ensureStore,
  readStandups,
  writeStandups,
  createStandup,
  updateStandup,
  deleteStandup,
};
