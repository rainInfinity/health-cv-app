/** 心沐官网静态导出打包与 health-service 管理端发布脚本（官网包与 Android 归档 APK）。 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createAppThemeCss } from '../docs/website-preview/app-theme.mjs';

const execFileAsync = promisify(execFile);

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEBSITE_SRC_DIR = path.join(REPO_ROOT, 'docs', 'website-preview');
const NATIVE_DIR = path.join(REPO_ROOT, 'apps', 'native');
const NATIVE_ASSETS_DIR = path.join(NATIVE_DIR, 'assets');
const NATIVE_APP_JSON_PATH = path.join(NATIVE_DIR, 'app.json');
const WEBSITE_DIST_ROOT = path.join(REPO_ROOT, 'dist', 'website');
const WEBSITE_SITE_DIR = path.join(WEBSITE_DIST_ROOT, 'site');
const WEBSITE_ZIP_PATH = path.join(WEBSITE_DIST_ROOT, 'website.zip');
const DEPLOY_ENV_FILE = path.join(REPO_ROOT, '.env.deploy.local');

/** 与 health-service 后端一致的官网静态白名单扩展名集合。 */
const ALLOWED_STATIC_EXTENSIONS = new Set([
  '.html', '.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp',
  '.ico', '.json', '.txt', '.woff', '.woff2', '.webmanifest', '.xml',
]);

/** 官网导出文件精确白名单（不携带预览服务脚本或无关源码）。 */
const WEBSITE_STATIC_FILES = [
  ['index.html', path.join(WEBSITE_SRC_DIR, 'index.html')],
  ['styles.css', path.join(WEBSITE_SRC_DIR, 'styles.css')],
  ['app.js', path.join(WEBSITE_SRC_DIR, 'app.js')],
  ['assets/demo-home.png', path.join(WEBSITE_SRC_DIR, 'assets', 'demo-home.png')],
  ['assets/demo-history.png', path.join(WEBSITE_SRC_DIR, 'assets', 'demo-history.png')],
  ['brand-assets/xinmu-logo.svg', path.join(NATIVE_ASSETS_DIR, 'xinmu-logo.svg')],
  ['brand-assets/icon.png', path.join(NATIVE_ASSETS_DIR, 'icon.png')],
  ['brand-assets/favicon.png', path.join(NATIVE_ASSETS_DIR, 'favicon.png')],
  ['brand-assets/op1-card.png', path.join(NATIVE_ASSETS_DIR, 'op1-card.png')],
  ['brand-assets/op2-card.png', path.join(NATIVE_ASSETS_DIR, 'op2-card.png')],
  ['brand-assets/op3-card.png', path.join(NATIVE_ASSETS_DIR, 'op3-card.png')],
];

const VERSION_PATTERN = /^[0-9A-Za-z._-]{1,32}$/;
const POSITIVE_INT_PATTERN = /^[1-9][0-9]*$/;
const MAX_VERSION_CODE = 2147483647;
const MAX_NOTES_LENGTH = 10000;

/** 标识可安全向开发者展示的受控命令行错误。 */
class CliError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CliError';
  }
}

/** 解析命令行 `--key value` / `--key=value` 参数，拒绝未知选项。 */
function parseOptions(argv, allowedFlags) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') continue;
    if (!token.startsWith('--')) {
      throw new CliError(`存在未识别的位置参数：${token}`);
    }
    const eqIndex = token.indexOf('=');
    const flag = eqIndex >= 0 ? token.slice(0, eqIndex) : token;
    if (!allowedFlags.has(flag)) {
      throw new CliError(`不支持的命令行参数：${flag}`);
    }
    let value;
    if (eqIndex >= 0) {
      value = token.slice(eqIndex + 1);
    } else {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new CliError(`参数 ${flag} 缺少取值`);
      }
      value = next;
      i += 1;
    }
    if (flag in options) {
      throw new CliError(`参数 ${flag} 不能重复传入`);
    }
    options[flag] = value;
  }
  return options;
}

/** 读取未提交的 .env.deploy.local（若存在），不覆盖进程中已显式传入的变量。 */
async function loadDeployEnv() {
  const fileValues = {};
  try {
    const raw = await readFile(DEPLOY_ENV_FILE, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      fileValues[key] = value;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      throw new CliError(`无法读取 ${DEPLOY_ENV_FILE}：${error.message}`);
    }
  }
  return {
    apiBaseUrl: (process.env.DEPLOY_API_BASE_URL ?? fileValues.DEPLOY_API_BASE_URL ?? '').trim(),
    managerToken: (process.env.DEPLOY_MANAGER_TOKEN ?? fileValues.DEPLOY_MANAGER_TOKEN ?? '').trim(),
  };
}

/** 校验后端基础地址（支持测试期 http://<IP>:<端口> 与正式 HTTPS 域名）及管理令牌。 */
async function resolveDeployConfig() {
  const { apiBaseUrl, managerToken } = await loadDeployEnv();
  if (!apiBaseUrl) {
    throw new CliError('缺少 DEPLOY_API_BASE_URL，请在进程环境或未提交的 .env.deploy.local 中配置后端地址（参考根 .env.template）。');
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(apiBaseUrl);
  } catch {
    throw new CliError(`DEPLOY_API_BASE_URL 不是合法的 URL：${apiBaseUrl}`);
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new CliError('DEPLOY_API_BASE_URL 仅支持 http:// 或 https:// 协议。');
  }
  if (!managerToken) {
    throw new CliError('缺少 DEPLOY_MANAGER_TOKEN，请从管理后台获取 manager Access Token 后配置到进程环境或 .env.deploy.local。');
  }
  return {
    apiBaseUrl: apiBaseUrl.replace(/\/+$/, ''),
    managerToken,
  };
}

/** 计算文件的 64 位小写 SHA-256 摘要。 */
async function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/** 将服务端 HTTP 错误映射为清晰的中文原因，不输出管理令牌。 */
function formatBackendError(status, payload, contextLabel) {
  const code = typeof payload?.code === 'string' ? payload.code : '';
  const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
  const suffix = [code ? `code=${code}` : '', requestId ? `requestId=${requestId}` : ''].filter(Boolean).join(', ');
  const meta = suffix ? `（HTTP ${status}, ${suffix}）` : `（HTTP ${status}）`;

  if (status === 401) {
    return `${contextLabel}失败${meta}：manager Access Token 无效或已过期，请从管理端重新获取后重试。`;
  }
  if (status === 403) {
    return `${contextLabel}失败${meta}：当前令牌不具备 manager 发布权限或渠道不匹配。`;
  }
  if (status === 409) {
    return `${contextLabel}失败${meta}：版本号重复或 versionCode 未严格大于已发布版本，禁止覆盖已有归档。`;
  }
  if (status === 422) {
    const serverMessage = typeof payload?.message === 'string' && payload.message.trim() ? `（${payload.message.trim()}）` : '';
    return `${contextLabel}失败${meta}：请求参数、上传文件格式或摘要校验未通过${serverMessage}。`;
  }
  if (status === 500) {
    return `${contextLabel}失败${meta}：服务端发布目录未配置、不可读写或内部异常，请核对后端配置。`;
  }
  return `${contextLabel}失败${meta}：请结合服务端日志排查。`;
}

/** 调用管理发布接口并解析统一 JSON 响应，不回显凭据。 */
async function postMultipart(url, formData, managerToken, contextLabel) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${managerToken}`,
      },
      body: formData,
    });
  } catch (error) {
    throw new CliError(`${contextLabel}失败：无法连接后端服务（${url}）：${error?.message || '网络请求异常'}`);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.code !== 'OK') {
    throw new CliError(formatBackendError(response.status, payload, contextLabel));
  }
  return payload.data;
}

/** 导出纯静态官网目录并按后端安全约束打包为 dist/website/website.zip。 */
async function buildWebsite() {
  await rm(WEBSITE_DIST_ROOT, { recursive: true, force: true });
  await mkdir(WEBSITE_SITE_DIR, { recursive: true });

  const exportedFiles = [];
  const themeCss = await createAppThemeCss();
  const themeCssPath = path.join(WEBSITE_SITE_DIR, 'app-theme.css');
  await writeFile(themeCssPath, themeCss, 'utf8');
  exportedFiles.push('app-theme.css');

  for (const [relativeDest, absoluteSrc] of WEBSITE_STATIC_FILES) {
    const ext = path.extname(relativeDest).toLowerCase();
    if (!ALLOWED_STATIC_EXTENSIONS.has(ext)) {
      throw new CliError(`白名单文件后缀不受后端支持：${relativeDest}`);
    }
    const srcStat = await stat(absoluteSrc).catch(() => null);
    if (!srcStat || !srcStat.isFile()) {
      throw new CliError(`缺少官网构建所需源文件：${path.relative(REPO_ROOT, absoluteSrc)}`);
    }
    const destPath = path.join(WEBSITE_SITE_DIR, relativeDest);
    await mkdir(path.dirname(destPath), { recursive: true });
    await copyFile(absoluteSrc, destPath);
    exportedFiles.push(relativeDest);
  }

  // 显式指定顶层条目并启用 -X，确保根目录直接含 index.html 且不含 __MACOSX、.DS_Store 或 '.' 路径段。
  const topLevelEntries = ['index.html', 'styles.css', 'app.js', 'app-theme.css', 'assets', 'brand-assets'];
  try {
    await execFileAsync('zip', ['-X', '-r', '-q', WEBSITE_ZIP_PATH, ...topLevelEntries], {
      cwd: WEBSITE_SITE_DIR,
    });
  } catch (error) {
    throw new CliError(`打包 website.zip 失败，请确认系统已安装 zip 命令：${error?.message || error}`);
  }

  const zipStat = await stat(WEBSITE_ZIP_PATH);
  console.log(`官网静态导出完成：${path.relative(REPO_ROOT, WEBSITE_SITE_DIR)}`);
  console.log(`官网归档包已生成：${path.relative(REPO_ROOT, WEBSITE_ZIP_PATH)}（${exportedFiles.length} 个文件，${zipStat.size} 字节）`);
}

/** 上传已构建的 website.zip 至 health-service 管理端官网部署接口。 */
async function deployWebsite(argv) {
  const options = parseOptions(argv, new Set(['--zip']));
  const { apiBaseUrl, managerToken } = await resolveDeployConfig();
  const zipPath = options['--zip'] ? path.resolve(process.cwd(), options['--zip']) : WEBSITE_ZIP_PATH;

  if (path.extname(zipPath).toLowerCase() !== '.zip') {
    throw new CliError(`官网构建包必须使用 .zip 扩展名：${zipPath}`);
  }
  const zipStat = await stat(zipPath).catch(() => null);
  if (!zipStat || !zipStat.isFile() || zipStat.size === 0) {
    throw new CliError(`未找到非空官网构建包：${zipPath}。请先执行 pnpm run website:build。`);
  }

  const zipBuffer = await readFile(zipPath);
  const formData = new FormData();
  formData.append('file', new Blob([zipBuffer], { type: 'application/zip' }), path.basename(zipPath));

  const endpoint = `${apiBaseUrl}/api/v1/manager/website/deploy`;
  const data = await postMultipart(endpoint, formData, managerToken, '官网静态包部署');
  console.log('官网部署成功：');
  console.log(JSON.stringify(data, null, 2));
}

/** 校验与 Pushy 同源的归档 APK 并上传至 health-service Android 发布接口。 */
async function uploadAndroidRelease(argv) {
  const options = parseOptions(
    argv,
    new Set(['--apk', '--package-id', '--notes', '--notes-file', '--version', '--version-code']),
  );

  if (!options['--apk']) {
    throw new CliError('缺少必填参数 --apk（必须指向已归档并完成 pushy:register 的 .apk 文件）。');
  }
  if (!options['--package-id']) {
    throw new CliError('缺少必填参数 --package-id（与 Pushy 登记基准一致的正整数 packageId）。');
  }
  if (options['--notes'] !== undefined && options['--notes-file'] !== undefined) {
    throw new CliError('--notes 与 --notes-file 不能同时传入。');
  }

  const apkPath = path.resolve(process.cwd(), options['--apk']);
  if (path.extname(apkPath).toLowerCase() !== '.apk') {
    throw new CliError(`--apk 文件必须使用 .apk 扩展名：${apkPath}`);
  }
  const apkStat = await stat(apkPath).catch(() => null);
  if (!apkStat || !apkStat.isFile() || apkStat.size === 0) {
    throw new CliError(`未找到非空 APK 文件：${apkPath}`);
  }

  const packageId = options['--package-id'].trim();
  if (!POSITIVE_INT_PATTERN.test(packageId)) {
    throw new CliError(`--package-id 必须为无前导零的正整数：${options['--package-id']}`);
  }

  const appConfigRaw = await readFile(NATIVE_APP_JSON_PATH, 'utf8');
  const appConfig = JSON.parse(appConfigRaw);
  const defaultVersion = String(appConfig?.expo?.version ?? '').trim();
  const defaultVersionCode = String(appConfig?.expo?.android?.versionCode ?? '').trim();

  const version = (options['--version'] ?? defaultVersion).trim();
  const versionCode = (options['--version-code'] ?? defaultVersionCode).trim();

  if (!VERSION_PATTERN.test(version)) {
    throw new CliError(`version 格式无效（仅允许 1–32 位字母、数字及 ._-）：${version}`);
  }
  if (!POSITIVE_INT_PATTERN.test(versionCode) || Number(versionCode) > MAX_VERSION_CODE) {
    throw new CliError(`versionCode 必须为 1–${MAX_VERSION_CODE} 的无前导零正整数：${versionCode}`);
  }

  let notes;
  if (options['--notes-file'] !== undefined) {
    const notesFilePath = path.resolve(process.cwd(), options['--notes-file']);
    notes = await readFile(notesFilePath, 'utf8').catch(() => {
      throw new CliError(`无法读取更新说明文件：${notesFilePath}`);
    });
  } else if (options['--notes'] !== undefined) {
    notes = options['--notes'].replace(/\\n/g, '\n');
  }

  if (notes !== undefined && notes.length > MAX_NOTES_LENGTH) {
    throw new CliError(`更新说明长度超过服务端上限（最多 ${MAX_NOTES_LENGTH} 字符）。`);
  }

  const { apiBaseUrl, managerToken } = await resolveDeployConfig();
  const sha256 = await computeFileSha256(apkPath);
  const apkBuffer = await readFile(apkPath);

  const formData = new FormData();
  formData.append(
    'file',
    new Blob([apkBuffer], { type: 'application/vnd.android.package-archive' }),
    path.basename(apkPath),
  );
  formData.append('version', version);
  formData.append('versionCode', versionCode);
  formData.append('sha256', sha256);
  formData.append('packageId', packageId);
  if (notes !== undefined) {
    formData.append('notes', notes);
  }

  const endpoint = `${apiBaseUrl}/api/v1/manager/releases/android`;
  const data = await postMultipart(endpoint, formData, managerToken, 'Android 归档 APK 发布');
  console.log('Android 归档 APK 发布成功：');
  console.log(JSON.stringify(data, null, 2));
}

/** 命令行入口：按子命令分发构建与上传流程。 */
async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'website:build') {
    await buildWebsite();
    return;
  }
  if (command === 'website:deploy') {
    await deployWebsite(rest);
    return;
  }
  if (command === 'release:android:upload') {
    await uploadAndroidRelease(rest);
    return;
  }
  throw new CliError(
    '用法：node scripts/release-deploy.mjs <website:build | website:deploy | release:android:upload> [参数]',
  );
}

main().catch((error) => {
  if (error instanceof CliError) {
    console.error(`错误：${error.message}`);
  } else {
    console.error(`执行失败：${error?.message || error}`);
  }
  process.exitCode = 1;
});
