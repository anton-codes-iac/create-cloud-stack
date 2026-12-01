import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/e2e/tier0.e2e.test.js', 'tests/e2e/migrations.e2e.test.js', 'tests/e2e/alerts.e2e.test.js'],
        testTimeout: 300000,
        // Same hazard as tier1 (beforeAll binary probes under the
        // 10s default hook budget): room to ride out a stalled
        // spawn without masking a wedged runner.
        hookTimeout: 120000,
    },
});
