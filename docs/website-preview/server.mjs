/** 官网原型只读预览服务，复用应用品牌资源，不开放项目目录或安装包。 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createAppThemeCss } from './app-theme.mjs';

const appThemeCss = await createAppThemeCss();

const port = Number(process.argv[2] || 4178);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('端口参数必须是 1–65535 的整数');
}

const resources = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ...['demo-home.png', 'demo-history.png'].map((name) => [`/assets/${name}`, [`assets/${name}`, 'image/png']]),
  ...[
    ['xinmu-logo.svg', 'image/svg+xml'],
    ...['icon.png', 'favicon.png', 'op1-card.png', 'op2-card.png', 'op3-card.png'].map((name) => [name, 'image/png']),
  ].map(([name, type]) => [`/brand-assets/${name}`, [`../../apps/native/assets/${name}`, type]]),
]);

/** 按精确白名单返回资源，不执行用户路径或接受写入。 */
async function respond(request, response) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'");
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' });
    response.end('只读预览服务');
    return;
  }
  const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  if (pathname === '/app-theme.css') {
    response.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : appThemeCss);
    return;
  }
  const resource = resources.get(pathname);
  if (!resource) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('资源不存在');
    return;
  }
  const content = await readFile(fileURLToPath(new URL(resource[0], import.meta.url)));
  response.writeHead(200, { 'Content-Type': resource[1] });
  response.end(request.method === 'HEAD' ? undefined : content);
}

const server = createServer((request, response) => {
  respond(request, response).catch((error) => {
    console.error('官网资源读取失败：', error.message);
    if (!response.headersSent) response.writeHead(500);
    response.end('预览资源读取失败');
  });
});
server.on('error', (error) => {
  console.error(`官网预览启动失败：${error.message}`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`心沐官网预览：http://127.0.0.1:${port}/`);
});
