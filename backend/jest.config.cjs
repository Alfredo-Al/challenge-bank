module.exports = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.tsx?$': ['ts-jest', { useESM: true, tsconfig: 'tsconfig.json' }] },
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  // Framework wiring (main, *.module) and persistence declarations (entities, migrations, data source, seed)
  // are excluded: they hold no logic and are exercised by the e2e suite and the deployed app.
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts', '!src/**/*.module.ts', '!src/database/**'],
  coverageThreshold: { global: { lines: 80, functions: 80, statements: 80, branches: 80 } },
};
