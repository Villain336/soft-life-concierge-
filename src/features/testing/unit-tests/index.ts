import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { packageSignal, fileSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const unitTestsFeature: FeatureModule = {
  id: 'unit-tests',
  name: 'Unit Tests',
  category: 'testing',
  tier: 1,
  investorQuestion: '"How do you ensure code quality and prevent regressions?"',
  whyItMatters:
    'Unit tests demonstrate engineering maturity and prevent regressions. Investors and technical due diligence reviewers expect to see a test suite with meaningful coverage.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['jest', 'vitest', 'mocha', '@jest/globals', 'ts-jest'])
    const testFiles = fileSignal(
      ctx,
      [/\.(test|spec)\.(ts|js|tsx|jsx)$/, /__tests__\//],
      'test files'
    )
    const config = fileSignal(
      ctx,
      [/jest\.config\.(ts|js|mjs)$/, /vitest\.config\.(ts|js|mjs)$/],
      'test config file'
    )

    // Count how many test files exist
    const testFileCount = ctx.fileTree.filter(
      (f) => f.type === 'blob' && /\.(test|spec)\.(ts|js|tsx|jsx)$/.test(f.path)
    ).length

    const combined = combineSignals([pkg, testFiles, config], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !pkg.found ? 'No test framework found (jest recommended for Next.js)' : '',
              testFileCount < 5
                ? `Only ${testFileCount} test file(s) found — investors expect meaningful coverage`
                : '',
              !config.found ? 'No jest.config.ts / vitest.config.ts found' : '',
            ].filter(Boolean)
          : combined.status === 'missing'
          ? ['No test framework or test files found']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'
    const isNextJs = ctx.stack.framework === 'nextjs'

    const files: FileChange[] = []

    if (isNextJs) {
      files.push({
        path: `jest.config.${ext}`,
        operation: 'create',
        description: 'Jest config for Next.js with TypeScript and path aliases',
        content: isTs
          ? `import type { Config } from 'jest'
import nextJest from 'next/jest.js'

const createJestConfig = nextJest({ dir: './' })

const config: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/app/**/*.tsx',
  ],
  coverageThreshold: {
    global: { branches: 70, functions: 70, lines: 70, statements: 70 },
  },
}

export default createJestConfig(config)
`
          : `const nextJest = require('next/jest.js')
const createJestConfig = nextJest({ dir: './' })

const config = {
  coverageProvider: 'v8',
  testEnvironment: 'node',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: ['**/__tests__/**/*.test.js'],
  coverageThreshold: { global: { branches: 70, functions: 70, lines: 70, statements: 70 } },
}

module.exports = createJestConfig(config)
`,
        envVars: [],
      })
    }

    // Example test to show the pattern
    files.push({
      path: `src/__tests__/example.test.${ext}`,
      operation: 'create',
      description: 'Example test demonstrating the testing pattern for this project',
      content: `describe('Example tests', () => {
  it('should pass a basic assertion', () => {
    expect(1 + 1).toBe(2)
  })

  it('should handle async operations', async () => {
    const result = await Promise.resolve('hello')
    expect(result).toBe('hello')
  })

  it('should test error cases', () => {
    expect(() => {
      throw new Error('expected error')
    }).toThrow('expected error')
  })
})
`,
      envVars: [],
    })

    return files
  },

  async generateTests(_ctx: RepoContext): Promise<TestFile[]> {
    return []
  },
}
