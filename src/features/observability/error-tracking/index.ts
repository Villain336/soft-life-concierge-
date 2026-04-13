import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import {
  packageSignal,
  fileSignal,
  importSignal,
  integrationSignal,
  combineSignals,
} from '@/lib/detection/pattern-matcher'

export const errorTrackingFeature: FeatureModule = {
  id: 'error-tracking',
  name: 'Error Tracking (Sentry)',
  category: 'observability',
  tier: 1,
  investorQuestion: '"How do you know when things break in production?"',
  whyItMatters:
    'Without error tracking, production bugs are invisible until users complain. Sentry captures stack traces, user context, and deployment tags — investors expect this from day 1.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['@sentry/nextjs', '@sentry/node', '@sentry/react', '@sentry/browser'])
    const file = fileSignal(
      ctx,
      [/sentry\.(client|server|edge)\.config\.(ts|js)$/, /sentry\.config\.(ts|js)$/],
      'Sentry config file'
    )
    const imp = importSignal(ctx, /@sentry\//i, 'Sentry', ['next.config'])
    const integration = integrationSignal(ctx, /withSentryConfig|Sentry\.init/i, 'Sentry.init')

    const combined = combineSignals([pkg, file, imp, integration], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !pkg.found ? 'Missing @sentry/nextjs in package.json' : '',
              !file.found ? 'Missing sentry.client.config.ts / sentry.server.config.ts' : '',
              !integration.found ? 'Sentry not wired into next.config.js via withSentryConfig' : '',
            ].filter(Boolean)
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isNextJs = ctx.stack.framework === 'nextjs'
    const isTs = ctx.stack.hasTypeScript

    if (!isNextJs) {
      throw new Error('Template only supports Next.js — Claude fallback will handle other frameworks')
    }

    const ext = isTs ? 'ts' : 'js'

    return [
      {
        path: `sentry.client.config.${ext}`,
        operation: 'create',
        description: 'Sentry client-side configuration with session replay',
        content: `import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    Sentry.replayIntegration(),
  ],
  environment: process.env.NODE_ENV,
})
`,
        envVars: [
          {
            key: 'NEXT_PUBLIC_SENTRY_DSN',
            description: 'Sentry Data Source Name — find in Sentry project settings',
            example: 'https://abc123@o123456.ingest.sentry.io/789',
            required: true,
          },
        ],
      },
      {
        path: `sentry.server.config.${ext}`,
        operation: 'create',
        description: 'Sentry server-side configuration',
        content: `import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  environment: process.env.NODE_ENV,
})
`,
        envVars: [],
      },
      {
        path: `sentry.edge.config.${ext}`,
        operation: 'create',
        description: 'Sentry edge runtime configuration',
        content: `import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  environment: process.env.NODE_ENV,
})
`,
        envVars: [],
      },
    ]
  },

  async generateTests(ctx: RepoContext): Promise<TestFile[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'

    return [
      {
        path: `src/__tests__/features/error-tracking/detect.test.${ext}`,
        content: `import { errorTrackingFeature } from '@/features/observability/error-tracking'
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

describe('error-tracking detection', () => {
  it('detects missing Sentry', async () => {
    const result = await errorTrackingFeature.detect(baseCtx)
    expect(result.status).toBe('missing')
    expect(result.confidence).toBeGreaterThan(50)
  })

  it('detects present Sentry with all signals', async () => {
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
        'next.config.js': 'const { withSentryConfig } = require("@sentry/nextjs"); module.exports = withSentryConfig(nextConfig)',
        'sentry.client.config.ts': 'import * as Sentry from "@sentry/nextjs"; Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN })',
      },
    }
    const result = await errorTrackingFeature.detect(ctx)
    expect(result.status).toBe('present')
    expect(result.confidence).toBeGreaterThanOrEqual(70)
  })

  it('detects partial Sentry (installed but not configured)', async () => {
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
})
`,
      },
    ]
  },
}
