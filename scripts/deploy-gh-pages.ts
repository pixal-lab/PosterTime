import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

function run(command: string, cwd = ROOT_DIR): void {
  execSync(command, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      POSTERTIME_SKIP_PREPUSH: '1',
    },
  });
}

function getGitOutput(args: string[], cwd = ROOT_DIR): string {
  return execFileSync('git', args, { cwd, encoding: 'utf-8' }).trim();
}

function verifyDistArtifacts(): void {
  const requiredFiles = ['index.html', 'CNAME', '.nojekyll'];
  for (const file of requiredFiles) {
    const targetPath = path.join(DIST_DIR, file);
    if (!fs.existsSync(targetPath)) {
      throw new Error(
        `Falta el archivo obligatorio en el build estático: dist/${file}`,
      );
    }
  }
}

export function buildProject(): void {
  console.log('\n[PosterTime] Ejecutando suite de tests (vitest run)...');
  run('npm run test:run', ROOT_DIR);
  console.log('[PosterTime] Compilando proyecto localmente (tsc + vite build)...');
  run('npm run build', ROOT_DIR);
  verifyDistArtifacts();
  console.log('[PosterTime] Tests y compilación verificados correctamente (dist/ listo).');
}

export function publishDistToGhPages(remoteName = 'origin'): void {
  let remoteUrl: string;
  try {
    remoteUrl = getGitOutput(['remote', 'get-url', remoteName]);
  } catch {
    throw new Error(
      `No se encontró el remoto "${remoteName}". Configúralo antes de desplegar a gh-pages.`,
    );
  }

  let shortSha = 'local';
  try {
    shortSha = getGitOutput(['rev-parse', '--short', 'HEAD']);
  } catch {
    // Ignorar si aún no hubiera commit
  }

  const tempGitDir = path.join(DIST_DIR, '.git');
  if (fs.existsSync(tempGitDir)) {
    fs.rmSync(tempGitDir, { recursive: true, force: true });
  }

  console.log(
    `\n[PosterTime] Publicando dist/ hacia la rama gh-pages en ${remoteName}...`,
  );

  try {
    execFileSync('git', ['init'], { cwd: DIST_DIR, stdio: 'ignore' });
    execFileSync('git', ['checkout', '-B', 'gh-pages'], {
      cwd: DIST_DIR,
      stdio: 'ignore',
    });

    // Heredar identidad local de Git si existe para el commit del artefacto
    try {
      const userName = getGitOutput(['config', 'user.name']);
      const userEmail = getGitOutput(['config', 'user.email']);
      if (userName) {
        execFileSync('git', ['config', 'user.name', userName], { cwd: DIST_DIR });
      }
      if (userEmail) {
        execFileSync('git', ['config', 'user.email', userEmail], {
          cwd: DIST_DIR,
        });
      }
    } catch {
      execFileSync('git', ['config', 'user.name', 'PosterTime Deploy'], {
        cwd: DIST_DIR,
      });
      execFileSync(
        'git',
        ['config', 'user.email', 'deploy@postertime.local'],
        { cwd: DIST_DIR },
      );
    }

    execFileSync('git', ['add', '-A'], { cwd: DIST_DIR, stdio: 'inherit' });
    execFileSync(
      'git',
      ['commit', '-m', `deploy: build estatico desde ${shortSha}`],
      { cwd: DIST_DIR, stdio: 'inherit' },
    );

    execFileSync(
      'git',
      ['push', '--force', '--no-verify', remoteUrl, 'gh-pages:gh-pages'],
      {
        cwd: DIST_DIR,
        stdio: 'inherit',
        env: {
          ...process.env,
          POSTERTIME_SKIP_PREPUSH: '1',
        },
      },
    );

    console.log(
      '[PosterTime] Despliegue completado en gh-pages -> http://postertime.pahumada.cl/\n',
    );
  } finally {
    if (fs.existsSync(tempGitDir)) {
      fs.rmSync(tempGitDir, { recursive: true, force: true });
    }
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const buildOnly = args.includes('--build-only');
  const remoteArgIndex = args.indexOf('--remote');
  const remoteName =
    remoteArgIndex !== -1 && args[remoteArgIndex + 1]
      ? args[remoteArgIndex + 1]
      : 'origin';

  buildProject();

  if (!buildOnly) {
    publishDistToGhPages(remoteName);
  }
}

main();
