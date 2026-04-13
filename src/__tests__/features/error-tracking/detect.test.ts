import { errorTrackingFeature } from '@/features/observability/error-tracking'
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
    dependencies: {},
    devDependencies: {},
  },
  fileTree: [],
  keyFiles: {},
}

describe('error-tracking feature', () => {
  describe('detect()', () => {
    it('reports missing when no Sentry package or files', async () => {
      const result = await errorTrackingFeature.detect(baseCtx)
      expect(result.status).toBe('missing')
      expect(result.confidence).toBeGreaterThan(50)
      expect(result.evidence).toBeDefined()
      expect(Array.isArray(result.evidence)).toBe(true)
    })

    it('reports partial when Sentry installed but not configured', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        stack: {
          ...baseCtx.stack,
          dependencies: { '@sentry/nextjs': '^7.0.0' },
        },
      }
      const result = await errorTrackingFeature.detect(ctx)
      expect(result.status).toBe('partial')
    })

    it('reports present with package + config files + integration', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        stack: {
          ...baseCtx.stack,
          dependencies: { '@sentry/nextjs': '^7.0.0' },
        },
        fileTree: [
          { path: 'sentry.client.config.ts', type: 'blob' },
          { path: 'sentry.server.config.ts', type: 'blob' },
        ],
        keyFiles: {
          'next.config.js': 'const { withSentryConfig } = require("@sentry/nextjs"); module.exports = withSentryConfig(config)',
          'sentry.client.config.ts': 'import * as Sentry from "@sentry/nextjs"; Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN })',
        },
      }
      const result = await errorTrackingFeature.detect(ctx)
      expect(result.status).toBe('present')
      expect(result.confidence).toBeGreaterThanOrEqual(70)
    })

    it('returns confidence between 0 and 100', async () => {
      const result = await errorTrackingFeature.detect(baseCtx)
      expect(result.confidence).toBeGreaterThanOrEqual(0)
      expect(result.confidence).toBeLessThanOrEqual(100)
    })
  })

  describe('implement()', () => {
    it('generates sentry config files for nextjs', async () => {
      const result = await errorTrackingFeature.implement(baseCtx)
      expect(result.length).toBeGreaterThan(0)
      expect(result.some((f) => f.path.includes('sentry.client.config'))).toBe(true)
      expect(result.some((f) => f.path.includes('sentry.server.config'))).toBe(true)
    })

    it('all files have required fields', async () => {
      const result = await errorTrackingFeature.implement(baseCtx)
      for (const file of result) {
        expect(file.path).toBeTruthy()
        expect(file.operation).toMatch(/^(create|modify|append)$/)
        expect(file.content).toBeTruthy()
        expect(file.description).toBeTruthy()
      }
    })

    it('includes NEXT_PUBLIC_SENTRY_DSN env var', async () => {
      const result = await errorTrackingFeature.implement(baseCtx)
      const allEnvVars = result.flatMap((f) => f.envVars ?? [])
      expect(allEnvVars.some((v) => v.key === 'NEXT_PUBLIC_SENTRY_DSN')).toBe(true)
    })
  })

  describe('generateTests()', () => {
    it('generates test files', async () => {
      const result = await errorTrackingFeature.generateTests(baseCtx)
      expect(result.length).toBeGreaterThan(0)
      expect(result[0].path).toContain('.test.')
      expect(result[0].content).toBeTruthy()
    })
  })
})
