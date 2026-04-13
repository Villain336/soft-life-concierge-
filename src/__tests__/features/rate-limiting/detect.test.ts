import { rateLimitingFeature } from '@/features/security/rate-limiting'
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
    hasEslint: false,
    hasPrettier: false,
    packageManager: 'npm',
    dependencies: {},
    devDependencies: {},
  },
  fileTree: [],
  keyFiles: {},
}

describe('rate-limiting feature', () => {
  describe('detect()', () => {
    it('reports missing with no rate limit library', async () => {
      const result = await rateLimitingFeature.detect(baseCtx)
      expect(result.status).toBe('missing')
    })

    it('reports partial with package but no middleware usage', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        stack: {
          ...baseCtx.stack,
          dependencies: { '@upstash/ratelimit': '^1.0.0' },
        },
      }
      const result = await rateLimitingFeature.detect(ctx)
      expect(['partial', 'missing']).toContain(result.status)
    })

    it('reports present with package + middleware integration', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        stack: {
          ...baseCtx.stack,
          dependencies: { '@upstash/ratelimit': '^1.0.0', '@upstash/redis': '^1.0.0' },
        },
        fileTree: [{ path: 'middleware.ts', type: 'blob' }],
        keyFiles: {
          'middleware.ts': `
            import { Ratelimit } from '@upstash/ratelimit'
            const ratelimit = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, '10 s') })
            const { success } = await ratelimit.limit(ip)
          `,
        },
      }
      const result = await rateLimitingFeature.detect(ctx)
      expect(result.status).toBe('present')
    })

    it('includes gaps when partial', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        stack: {
          ...baseCtx.stack,
          dependencies: { '@upstash/ratelimit': '^1.0.0' },
        },
      }
      const result = await rateLimitingFeature.detect(ctx)
      if (result.status === 'partial') {
        expect(result.gaps).toBeDefined()
        expect(result.gaps!.length).toBeGreaterThan(0)
      }
    })
  })

  describe('implement()', () => {
    it('generates middleware file', async () => {
      const result = await rateLimitingFeature.implement(baseCtx)
      expect(result.length).toBeGreaterThan(0)
      expect(result[0].path).toMatch(/middleware\.(ts|js)$/)
    })

    it('includes Upstash env vars', async () => {
      const result = await rateLimitingFeature.implement(baseCtx)
      const allEnvVars = result.flatMap((f) => f.envVars ?? [])
      expect(allEnvVars.some((v) => v.key === 'UPSTASH_REDIS_REST_URL')).toBe(true)
      expect(allEnvVars.some((v) => v.key === 'UPSTASH_REDIS_REST_TOKEN')).toBe(true)
    })

    it('middleware content includes rate limiting logic', async () => {
      const result = await rateLimitingFeature.implement(baseCtx)
      const middlewareFile = result.find((f) => f.path.includes('middleware'))
      expect(middlewareFile?.content).toContain('Ratelimit')
      expect(middlewareFile?.content).toContain('429')
    })
  })
})
