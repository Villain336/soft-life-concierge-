import {
  packageSignal,
  fileSignal,
  importSignal,
  integrationSignal,
  combineSignals,
  hasFile,
  hasProductionDep,
  getKeyFileContent,
} from '@/lib/detection/pattern-matcher'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'test',
  repo: 'repo',
  defaultBranch: 'main',
  stack: {
    framework: 'nextjs',
    language: 'typescript',
    database: 'supabase',
    auth: 'next-auth',
    css: 'tailwind',
    hasTypeScript: true,
    hasEslint: true,
    hasPrettier: true,
    packageManager: 'npm',
    dependencies: { next: '^14.0.0', react: '^18.0.0' },
    devDependencies: { typescript: '^5.0.0' },
  },
  fileTree: [
    { path: 'src/app/page.tsx', type: 'blob' },
    { path: 'src/lib/utils.ts', type: 'blob' },
    { path: 'middleware.ts', type: 'blob' },
    { path: 'next.config.js', type: 'blob' },
  ],
  keyFiles: {
    'next.config.js': 'const nextConfig = {}; module.exports = nextConfig',
    'middleware.ts': 'export function middleware() { return NextResponse.next() }',
  },
}

describe('packageSignal', () => {
  it('finds a present package', () => {
    const result = packageSignal(baseCtx, ['next'])
    expect(result.found).toBe(true)
    expect(result.evidence).toContain('next@')
  })

  it('finds a package in devDependencies', () => {
    const result = packageSignal(baseCtx, ['typescript'])
    expect(result.found).toBe(true)
  })

  it('returns not found for missing package', () => {
    const result = packageSignal(baseCtx, ['@sentry/nextjs', '@sentry/node'])
    expect(result.found).toBe(false)
    expect(result.evidence).toContain('@sentry/nextjs')
  })
})

describe('fileSignal', () => {
  it('finds a file by regex pattern', () => {
    const result = fileSignal(baseCtx, [/middleware\.ts$/], 'middleware')
    expect(result.found).toBe(true)
    expect(result.evidence).toContain('middleware.ts')
  })

  it('returns not found when no file matches', () => {
    const result = fileSignal(baseCtx, [/sentry\.config\.ts$/], 'sentry config')
    expect(result.found).toBe(false)
  })
})

describe('importSignal', () => {
  it('finds a pattern in key files', () => {
    const result = importSignal(baseCtx, /nextConfig/, 'nextConfig')
    expect(result.found).toBe(true)
  })

  it('returns not found when pattern absent', () => {
    const result = importSignal(baseCtx, /Sentry\.init/i, 'Sentry.init')
    expect(result.found).toBe(false)
  })
})

describe('integrationSignal', () => {
  it('finds pattern in middleware.ts', () => {
    const ctxWithRatelimit: RepoContext = {
      ...baseCtx,
      keyFiles: {
        ...baseCtx.keyFiles,
        'middleware.ts': 'import { Ratelimit } from "@upstash/ratelimit"; const ratelimit = new Ratelimit()',
      },
    }
    const result = integrationSignal(ctxWithRatelimit, /ratelimit/i, 'Ratelimit')
    expect(result.found).toBe(true)
  })

  it('returns not found when pattern absent from integration files', () => {
    const result = integrationSignal(baseCtx, /withSentryConfig/i, 'withSentryConfig')
    expect(result.found).toBe(false)
  })
})

describe('combineSignals', () => {
  it('returns present when all signals found', () => {
    const signals = [
      { found: true, evidence: 'a' },
      { found: true, evidence: 'b' },
    ]
    const result = combineSignals(signals, 2)
    expect(result.status).toBe('present')
    expect(result.confidence).toBeGreaterThanOrEqual(70)
  })

  it('returns partial when some signals found', () => {
    const signals = [
      { found: true, evidence: 'a' },
      { found: false, evidence: 'b' },
    ]
    const result = combineSignals(signals, 2)
    expect(result.status).toBe('partial')
    expect(result.confidence).toBeLessThan(70)
  })

  it('returns missing when no signals found', () => {
    const signals = [
      { found: false, evidence: 'a' },
      { found: false, evidence: 'b' },
    ]
    const result = combineSignals(signals, 2)
    expect(result.status).toBe('missing')
    expect(result.confidence).toBeGreaterThan(50)
  })

  it('returns present when requiredCount met but not all found', () => {
    const signals = [
      { found: true, evidence: 'a' },
      { found: true, evidence: 'b' },
      { found: false, evidence: 'c' },
    ]
    const result = combineSignals(signals, 2) // only need 2 of 3
    expect(result.status).toBe('present')
  })
})

describe('hasFile', () => {
  it('returns true when file exists', () => {
    expect(hasFile(baseCtx, 'middleware.ts')).toBe(true)
  })

  it('returns false when file does not exist', () => {
    expect(hasFile(baseCtx, 'sentry.config.ts')).toBe(false)
  })
})

describe('hasProductionDep', () => {
  it('returns true for production dep', () => {
    expect(hasProductionDep(baseCtx, 'next')).toBe(true)
  })

  it('returns false for dev dep', () => {
    expect(hasProductionDep(baseCtx, 'typescript')).toBe(false)
  })
})

describe('getKeyFileContent', () => {
  it('returns content for first matched path', () => {
    const content = getKeyFileContent(baseCtx, 'next.config.js')
    expect(content).toContain('nextConfig')
  })

  it('falls back to second path', () => {
    const content = getKeyFileContent(baseCtx, 'next.config.ts', 'next.config.js')
    expect(content).toContain('nextConfig')
  })

  it('returns undefined when no path found', () => {
    const content = getKeyFileContent(baseCtx, 'missing.ts')
    expect(content).toBeUndefined()
  })
})
