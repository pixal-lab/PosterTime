import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'scripts/**/*.{test,spec}.ts',
        'worker/**/*.{test,spec}.ts',
      ],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html'],
        include: ['src/engine/**', 'src/services/**', 'scripts/lib/**'],
      },
    },
  }),
);
