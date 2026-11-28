'use strict';

/** Android Pushy 本地打包与显式远端发布入口；不接受透传 CLI 参数。 */
const { spawnSync } = require('node:child_process');
const { existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');

const projectRoot = path.resolve(__dirname, '..');
process.chdir(projectRoot);
process.env.NODE_ENV = 'production';
delete process.env.CI;
// 禁止继承参数覆盖固定的入口、production 模式或本地打包边界。
delete process.env.PUSHY_ENV_ARGS;
process.env.RNU_AUTO_UPDATE = '0';

const expoCliPath = require.resolve('@expo/cli', {
  paths: [require.resolve('expo/package.json')],
});
const { loadProjectEnv } = require(require.resolve('@expo/env', {
  paths: [expoCliPath],
}));
loadProjectEnv(projectRoot, { mode: 'production' });

/** 读取必填的真实发布配置，不生成虚构应用标识。 */
function required(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`缺少 ${label}；请先配置心沐独立 Android Pushy 应用。`);
  }
  return value.trim();
}

/** 发布前核对本地文件扩展名与存在性。 */
function artifact(value, extension) {
  const filename = path.resolve(required(value, `${extension} 文件路径`));
  if (!filename.endsWith(extension) || !existsSync(filename)) {
    throw new Error(`文件不存在或扩展名不是 ${extension}：${filename}`);
  }
  return filename;
}

/** 按操作构造封闭参数集，发布只能绑定一个明确的 packageId。 */
function main() {
  const [operation, ...args] = process.argv.slice(2);
  const definitions = {
    bundle: { output: { type: 'string' } },
    register: { apk: { type: 'string' } },
    publish: {
      ppk: { type: 'string' },
      'package-id': { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
    },
  };
  if (!Object.hasOwn(definitions, operation)) {
    throw new Error('操作必须为 bundle、register 或 publish。');
  }
  const { values } = parseArgs({ args, options: definitions[operation], strict: true });
  let cliArgs;
  if (operation === 'bundle') {
    const output = path.resolve(values.output || 'dist/pushy/android.ppk');
    if (!output.endsWith('.ppk')) throw new Error('本地产物必须使用 .ppk 扩展名。');
    mkdirSync(path.dirname(output), { recursive: true });
    // name 会使 CLI 自动 publish；这里固定无 name、无交互、无远端 Hermes 基准查询。
    cliArgs = [
      'bundle', '--platform', 'android', '--expo', '--dev', 'false',
      '--entryFile', 'index.ts', '--hermes', '--hermesBase', 'none',
      '--intermediaDir', 'dist/pushy/intermediate', '--output', output,
      '--no-interactive',
    ];
  } else {
    const appId = required(process.env.PUSHY_APP_ID, 'PUSHY_APP_ID');
    const appKey = required(process.env.EXPO_PUBLIC_PUSHY_APP_KEY, 'EXPO_PUBLIC_PUSHY_APP_KEY');
    if (!/^\d+$/.test(appId)) throw new Error('PUSHY_APP_ID 必须为控制台给出的数字 ID。');
    if (operation === 'register') {
      cliArgs = ['uploadApk', artifact(values.apk, '.apk')];
    } else {
      const packageId = required(values['package-id'], '--package-id');
      if (!/^\d+$/.test(packageId)) throw new Error('--package-id 必须为单个基准包的数字 ID，不能使用版本范围。');
      cliArgs = [
        'publish', artifact(values.ppk, '.ppk'), '--platform', 'android',
        '--packageId', packageId, '--name', required(values.name, '--name'),
        '--description', required(values.description, '--description'),
      ];
    }
    cliArgs.push('--appId', appId, '--appKey', appKey, '--no-interactive');
    console.log(operation === 'register'
      ? '将向 Pushy 上传并登记此 APK 基准；仅在已获得远端操作授权后执行。'
      : '将向 Pushy 上传热更新并立即绑定指定 packageId；仅在已获得远端发布授权后执行。');
  }
  const cliRoot = path.dirname(path.dirname(require.resolve('react-native-update-cli')));
  const result = spawnSync(process.execPath, [path.join(cliRoot, 'lib/bin.js'), ...cliArgs], {
    cwd: projectRoot,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
