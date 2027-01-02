import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const UI_DIRS = [
  path.join(ROOT_DIR, 'src/components'),
  path.join(ROOT_DIR, 'src/multiplayer/components'),
];

const FORBIDDEN_PATTERNS = [
  {
    regex: /\bmin-h-\[100dvh\]/g,
    reason:
      'Usa <AppShell> o h-full / h-[100dvh] con flex-1 min-h-0; min-h-[100dvh] se recorta bajo #root { overflow: hidden }.',
  },
  {
    regex: /\bmin-h-screen\b/g,
    reason:
      'Usa <AppShell> o h-full / h-[100dvh] con flex-1 min-h-0; min-h-screen se recorta bajo #root { overflow: hidden }.',
  },
  {
    regex: /\bh-screen\b/g,
    reason:
      'Usa h-[100dvh] o h-full en lugar de h-screen para evitar cortes por barras del navegador móvil.',
  },
];

function collectTsxFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
    .map((entry) => path.join(dir, entry.name));
}

describe('Contrato de viewport sin scroll vertical', () => {
  it('ninguna pantalla usa min-h-[100dvh], min-h-screen ni h-screen', () => {
    const violations: string[] = [];

    for (const dir of UI_DIRS) {
      for (const filePath of collectTsxFiles(dir)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        const rel = path.relative(ROOT_DIR, filePath);

        for (const rule of FORBIDDEN_PATTERNS) {
          if (rule.regex.test(content)) {
            violations.push(`${rel}: ${rule.reason}`);
          }
          rule.regex.lastIndex = 0;
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
