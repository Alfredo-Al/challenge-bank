module.exports = {
  ...require('./jest.config.cjs'),
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  testTimeout: 30000,
  setupFiles: ['<rootDir>/jest.e2e.setup.cjs'],
};
