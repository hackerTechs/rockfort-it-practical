/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  setupFiles: ['<rootDir>/tests/env.ts'],
  moduleNameMapper: {
    // Run tests against the shared source directly (no build step needed).
    '^@rockfort/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
  testTimeout: 60_000,
  // In-memory replica set starts once; keep workers serial for deterministic
  // concurrency tests.
  maxWorkers: 1,
  clearMocks: true,
};
