// 一键启动：确保障碍最少——dist 过期就重建、本地服务没起就起、然后打开浏览器。
// 由仓库根目录的「启动游戏.cmd」调用；也可以直接 node web-preview/tools/launch.mjs
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);            // web-preview/
const PORT = Number(process.env.PORT) || 5199;
const URL_ = 'http://127.0.0.1:' + PORT + '/';
const say = (m) => console.log('[启动] ' + m);

async function serverUp() {
  try {
    const r = await fetch(URL_, { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch { return false; }
}

/** 目录里最新的 mtime（递归，跳过 node_modules/dist） */
function newestMtime(dir) {
  let t = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else t = Math.max(t, statSync(p).mtimeMs);
    }
  };
  walk(dir);
  return t;
}

// Windows 上 npm 是 npm.cmd，直接 spawnSync 会 EINVAL；走 cmd /c 也不会有 shell:true 的转义告警
const npm = (args) => process.platform === 'win32'
  ? spawnSync('cmd', ['/c', 'npm', ...args], { cwd: root, stdio: 'inherit' })
  : spawnSync('npm', args, { cwd: root, stdio: 'inherit' });

// 1) 构建：dist 不存在，或 src / index.html 比 dist 新
//    只有真要重建时才需要 node_modules——只带 dist 的发布包可以零安装启动
const distIndex = path.join(root, 'dist', 'index.html');
const srcNewest = Math.max(newestMtime(path.join(root, 'src')), statSync(path.join(root, 'index.html')).mtimeMs);
const needBuild = !existsSync(distIndex) || statSync(distIndex).mtimeMs < srcNewest;
if (needBuild) {
  if (!existsSync(path.join(root, 'node_modules'))) {
    say('需要重新构建，先安装依赖（约 30 秒）…');
    if (npm(['install']).status !== 0) { say('npm install 失败，请检查 Node 是否装好'); process.exit(1); }
  }
  say('构建前端…');
  if (npm(['run', 'build']).status !== 0) { say('构建失败，见上面的报错'); process.exit(1); }
} else {
  say('dist 已是最新，跳过构建');
}

// 3) 本地服务
if (await serverUp()) {
  say('服务已在 ' + URL_ + ' 运行');
} else {
  say('拉起本地服务（端口 ' + PORT + '）…');
  const child = spawn(process.execPath, [path.join('tools', 'serve.mjs')], {
    cwd: root, detached: true, stdio: 'ignore', windowsHide: true,
    env: { ...process.env, PORT: String(PORT) },
  });
  child.unref();
  let ok = false;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (await serverUp()) { ok = true; break; }
  }
  if (!ok) { say('服务没起来：端口可能被别的程序占用，试试 set PORT=5200 后重跑'); process.exit(1); }
  say('服务就绪');
}

// 4) 打开浏览器
if (argv.includes('--no-open') || process.env.PREVIEW_NOOPEN) { say('已就绪：' + URL_); }
else {
say('打开 ' + URL_);
const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', URL_]]
  : process.platform === 'darwin' ? ['open', [URL_]] : ['xdg-open', [URL_]];
try { spawn(opener[0], opener[1], { detached: true, stdio: 'ignore' }).unref(); }
catch { say('没能自动打开浏览器，请手动访问 ' + URL_); }
}
