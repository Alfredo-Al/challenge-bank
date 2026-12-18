module.exports = {
  preset: 'ts-jest/presets/default-esm',
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.tsx?$': ['ts-jest', { useESM: true, tsconfig: 'tsconfig.json' }] },
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  collectCoverageFrom: ['src/common/origin-verify.ts', 'src/app.controller.ts', 'src/app.service.ts', 'src/sales/dto/create-sale.dto.ts', 'src/payments/infrastructure/mock-payment.adapter.ts', 'src/common/result.ts', 'src/payments/payments.service.ts', 'src/payments/payments.controller.ts', '!src/**/*.spec.ts'],
  coverageThreshold: { global: { lines: 80, functions: 80, statements: 80, branches: 70 } },
};
