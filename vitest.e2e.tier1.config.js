import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/e2e/tier1.live.e2e.test.js'],
        testTimeout: 1200000,
        // beforeAll probes the terraform/docker/aws binaries: the 10s
        // default hook budget killed a healthy scheduled run
        // (2026-12-01) when a probe stalled, so hooks get room while
        // staying bounded enough to fail a truly wedged runner.
        hookTimeout: 120000,
    },
});
