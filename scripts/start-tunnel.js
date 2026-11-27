const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const LOCAL_URL = `http://127.0.0.1:${PORT}`;
const ROOT_DIR = path.join(__dirname, '..');

let serverProc = null;
let tunnelProc = null;
let shuttingDown = false;

function checkLocalServer(timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(`${LOCAL_URL}/api/standups`, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForLocalServer(maxWaitMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    if (await checkLocalServer(800)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function cleanup(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n正在关闭隧道与服务...');
  if (tunnelProc && !tunnelProc.killed) {
    try { tunnelProc.kill(); } catch (_) {}
  }
  if (serverProc && !serverProc.killed) {
    try { serverProc.kill(); } catch (_) {}
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));

async function main() {
  console.log('=======================================================');
  console.log('  DMP 迭代周会平台 · Cloudflare Tunnel 启动器');
  console.log('=======================================================');

  const alreadyRunning = await checkLocalServer();
  if (alreadyRunning) {
    console.log(`[1/2] 检测到本地服务已在 ${LOCAL_URL} 运行，直接复用该服务。`);
  } else {
    console.log(`[1/2] 正在启动本地服务 (node server.js, 端口 ${PORT})...`);
    serverProc = spawn(process.execPath, [path.join(ROOT_DIR, 'server.js')], {
      cwd: ROOT_DIR,
      env: { ...process.env, PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    serverProc.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));
    serverProc.on('exit', (code) => {
      if (!shuttingDown) {
        console.error(`\n[错误] 本地服务意外退出 (code=${code})`);
        cleanup(1);
      }
    });

    const ok = await waitForLocalServer();
    if (!ok) {
      console.error(`[错误] 本地服务启动超时，请检查端口 ${PORT} 是否被其他程序占用。`);
      cleanup(1);
      return;
    }
    console.log(`[1/2] 本地服务已就绪: http://localhost:${PORT}/`);
  }

  console.log(`[2/2] 正在启动 cloudflared tunnel，请稍候获取公网地址...`);

  const cfArgs = ['tunnel', '--url', LOCAL_URL, '--no-autoupdate'];
  const protocol = process.env.CLOUDFLARED_PROTOCOL || 'http2';
  if (protocol && protocol !== 'auto') {
    cfArgs.push('--protocol', protocol);
  }

  tunnelProc = spawn('cloudflared', cfArgs, {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let urlPrinted = false;
  const recentLogs = [];
  // Exclude Cloudflare's own api.trycloudflare.com endpoint from matching as a tunnel URL
  const urlRegex = /https:\/\/(?!api\.|www\.)[a-z0-9-]+\.trycloudflare\.com/i;

  function handleTunnelOutput(chunk) {
    const text = chunk.toString('utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      recentLogs.push(trimmed);
      if (recentLogs.length > 20) recentLogs.shift();
    }

    const match = text.match(urlRegex);
    if (match && !urlPrinted) {
      urlPrinted = true;
      const publicUrl = match[0];
      console.log('\n=======================================================');
      console.log('  Cloudflare Tunnel 公网访问地址已生成！');
      console.log('-------------------------------------------------------');
      console.log(`  迭代与缺陷报告: ${publicUrl}/`);
      console.log(`  周一早会看板:   ${publicUrl}/standup`);
      console.log(`  人员管理页面:   ${publicUrl}/members`);
      console.log('-------------------------------------------------------');
      console.log('  提示: 用完后直接关闭本窗口或按 Ctrl+C，临时地址即失效。');
      console.log('=======================================================\n');
    } else if (/\bERR\b|\bFTL\b|failed|error/i.test(text)) {
      process.stderr.write(`[cloudflared] ${text}`);
    }
  }

  tunnelProc.stdout.on('data', handleTunnelOutput);
  tunnelProc.stderr.on('data', handleTunnelOutput);

  tunnelProc.on('error', (err) => {
    console.error(`\n[错误] 无法启动 cloudflared：${err.message}`);
    console.error('请确认已安装 cloudflared 并已加入系统 PATH。');
    cleanup(1);
  });

  tunnelProc.on('exit', (code) => {
    if (!shuttingDown) {
      if (!urlPrinted && recentLogs.length) {
        console.error('\n--- cloudflared 输出日志 ---');
        console.error(recentLogs.join('\n'));
        console.error('----------------------------');
      }
      console.error(`\n[提示] cloudflared 已退出 (code=${code})`);
      cleanup(code || 0);
    }
  });
}

main().catch((err) => {
  console.error(err);
  cleanup(1);
});
