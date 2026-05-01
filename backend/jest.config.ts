import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      tsconfig: {
        target: 'ES2021',
        module: 'commonjs',
        esModuleInterop: true,
        allowSyntheticDefaultImports: true,
        emitDecoratorMetadata: true,
        experimentalDecorators: true,
        strict: false,
        noImplicitAny: false,
        strictNullChecks: false,
        types: ['jest', 'node'],
        baseUrl: './',
        paths: { '@/*': ['src/*'] },
      },
    }],
  },
  testTimeout: 15000,
};

export default config;
