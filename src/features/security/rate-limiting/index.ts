import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import {
  packageSignal,
  fileSignal,
  integrationSignal,
  combineSignals,
} from '@/lib/detection/pattern-matcher'

export const rateLimitingFeature: FeatureModule = {
  id: 'rate-limiting',
  name: 'Rate Limiting',
  category: 'security',
  tier: 1,
  investorQuestion: '"What prevents someone from hammering your auth endpoints?"',
  whyItMatters:
    'Unprotected auth routes enable credential stuffing, brute-force attacks, and DDoS. Rate limiting is table stakes for any production API.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, [
      '@upstash/ratelimit',
      'express-rate-limit',
      'rate-limiter-flexible',
      'bottleneck',
      '@vercel/edge',
    ])
    const file = fileSignal(
      ctx,
      [/rate.?limit/i, /ratelimit/i],
      'rate limit config/middleware file'
    )
    const integration = integrationSignal(
      ctx,
      /ratelimit|rateLimiter|rate_limit|RateLimit/i,
      'Rate limiter'
    )
    const middlewareUsage = integrationSignal(
      ctx,
      /ratelimit|rateLimiter/i,
      'Rate limit in middleware'
    )

    const combined = combineSignals([pkg, file, integration, middlewareUsage], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !pkg.found ? 'No rate limiting library found (@upstash/ratelimit recommended)' : '',
              !integration.found
                ? 'Rate limiter not found in middleware.ts / next.config.js'
                : '',
            ].filter(Boolean)
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'
    const hasUpstash = '@upstash/ratelimit' in ctx.stack.dependencies
    const hasSupabase = ctx.stack.database === 'supabase'

    // Generate middleware with Upstash rate limiting (Redis-backed, edge-compatible)
    const middlewarePath = ctx.fileTree.some((f) => f.path === 'src/middleware.ts')
      ? `src/middleware.${ext}`
      : `middleware.${ext}`

    const rateLimitContent = `import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

// 10 requests per 10 seconds per IP on auth routes
const authLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '10 s'),
  analytics: true,
  prefix: 'prodready:auth',
})

// 100 requests per minute per IP on API routes
const apiLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(100, '1 m'),
  analytics: true,
  prefix: 'prodready:api',
})

export async function middleware(request: NextRequest) {
  const ip = request.ip ?? request.headers.get('x-forwarded-for') ?? '127.0.0.1'
  const pathname = request.nextUrl.pathname

  // Strict rate limiting on auth routes
  if (pathname.startsWith('/api/auth')) {
    const { success, limit, reset, remaining } = await authLimiter.limit(ip)
    if (!success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': String(limit),
            'X-RateLimit-Remaining': String(remaining),
            'X-RateLimit-Reset': String(reset),
            'Retry-After': String(Math.ceil((reset - Date.now()) / 1000)),
          },
        }
      )
    }
  }

  // General rate limiting on all API routes
  if (pathname.startsWith('/api/')) {
    const { success, limit, reset, remaining } = await apiLimiter.limit(ip)
    if (!success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429, headers: { 'X-RateLimit-Limit': String(limit), 'X-RateLimit-Remaining': String(remaining), 'X-RateLimit-Reset': String(reset) } }
      )
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/api/:path*'],
}
`

    return [
      {
        path: middlewarePath,
        operation: ctx.fileTree.some((f) => f.path === middlewarePath) ? 'modify' : 'create',
        description: 'Edge middleware with IP-based rate limiting on auth + API routes',
        content: rateLimitContent,
        envVars: [
          {
            key: 'UPSTASH_REDIS_REST_URL',
            description: 'Upstash Redis REST URL — create a free database at upstash.com',
            example: 'https://your-redis.upstash.io',
            required: true,
          },
          {
            key: 'UPSTASH_REDIS_REST_TOKEN',
            description: 'Upstash Redis REST token',
            example: 'AXXXxxxxxxxxxx',
            required: true,
          },
        ],
      },
    ]
  },

  async generateTests(ctx: RepoContext): Promise<TestFile[]> {
    const ext = ctx.stack.hasTypeScript ? 'ts' : 'js'
    return [
      {
        path: `src/__tests__/features/rate-limiting/detect.test.${ext}`,
        content: `import { rateLimitingFeature } from '@/features/security/rate-limiting'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'test', repo: 'repo', defaultBranch: 'main',
  stack: { framework: 'nextjs', language: 'typescript', database: 'supabase', auth: 'next-auth', css: 'tailwind', hasTypeScript: true, hasEslint: false, hasPrettier: false, packageManager: 'npm', dependencies: {}, devDependencies: {} },
  fileTree: [], keyFiles: {},
}

describe('rate-limiting detection', () => {
  it('reports missing when no rate limit package or middleware', async () => {
    const result = await rateLimitingFeature.detect(baseCtx)
    expect(result.status).toBe('missing')
  })

  it('reports present with @upstash/ratelimit + middleware usage', async () => {
    const ctx: RepoContext = {
      ...baseCtx,
      stack: { ...baseCtx.stack, dependencies: { '@upstash/ratelimit': '^1.0.0' } },
      keyFiles: { 'middleware.ts': 'import { Ratelimit } from "@upstash/ratelimit"; const ratelimit = new Ratelimit(...)' },
    }
    const result = await rateLimitingFeature.detect(ctx)
    expect(['present', 'partial']).toContain(result.status)
  })
})
`,
      },
    ]
  },
}
