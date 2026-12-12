import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        globals: false,
        setupFiles: ['./vitest.setup.ts'],
        include: ['**/for_*/**/*.ts', '**/for_*/**/*.tsx'],
        // A given holds the setup several specs share, not specs of its own.
        exclude: ['node_modules/**', 'dist/**', '**/given/**'],
    },
});
