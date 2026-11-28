/** 从原生主题导出官网 CSS，沿用主题总览的 Web 适配方式，不启动 React Native。 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../apps/native/package.json', import.meta.url));
const ts = require('typescript');

/** 读取唯一主题来源，并生成官网品牌色与插画颜色变量。 */
export async function createAppThemeCss() {
  const source = await readFile(new URL('../../apps/native/src/shared/theme/theme.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source.replace(/^import .* from 'react-native'\r?\n/gm, ''), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  const webAdapter = 'const Platform = { select: (entries) => entries.web ?? entries.default };\n';
  const { lightTheme } = await import(`data:text/javascript;base64,${Buffer.from(webAdapter + outputText).toString('base64')}`);
  const { colors } = lightTheme;
  const values = {
    brand: colors.brand.primary,
    mint: colors.brand.gradient.end,
    action: colors.brand.action,
    pressed: colors.brand.pressed,
    ink: colors.text.primary,
    secondary: colors.text.secondary,
    muted: colors.text.muted,
    line: colors.border.default,
    wash: colors.brand.subtle,
    canvas: colors.surface.canvas,
    white: colors.surface.default,
    rose: colors.accent.rose,
    blue: colors.accent.blue,
    ...Object.fromEntries(Object.entries(colors.illustration).map(([key, value]) => [`art-${key}`, value])),
  };
  return `:root{${Object.entries(values).map(([key, value]) => `--${key}:${value}`).join(';')}}`;
}
