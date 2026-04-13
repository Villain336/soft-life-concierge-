import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import {
  packageSignal,
  fileSignal,
  importSignal,
  combineSignals,
} from '@/lib/detection/pattern-matcher'

export const envValidationFeature: FeatureModule = {
  id: 'env-validation',
  name: 'Environment Variable Validation',
  category: 'devops',
  tier: 1,
  investorQuestion: '"What happens when someone deploys without setting required env vars?"',
  whyItMatters:
    'Missing env vars cause cryptic runtime errors in production. Schema validation at startup gives developers immediate, actionable errors — reducing deploy failures.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['zod', '@t3-oss/env-nextjs', '@t3-oss/env-core', 'envalid'])
    const file = fileSignal(
      ctx,
      [/env\.(ts|js|mjs)$/, /env\/schema\.(ts|js)$/, /lib\/env\.(ts|js)$/],
      'env validation schema file'
    )
    const imp = importSignal(ctx, /from ['"]@t3-oss\/env|createEnv|z\.object.*NEXTAUTH|z\.string.*url/i, 'env schema validation')

    const combined = combineSignals([pkg, file, imp], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !pkg.found ? 'No env validation library (recommend @t3-oss/env-nextjs + zod)' : '',
              !file.found ? 'No env schema file found (e.g., src/env.ts)' : '',
            ].filter(Boolean)
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'
    const envPath = `src/env.${ext}`

    // Detect which env vars are likely needed based on detected stack
    const dbEnvs =
      ctx.stack.database === 'supabase'
        ? `
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),`
        : ctx.stack.database === 'prisma'
        ? `
    DATABASE_URL: z.string().url(),`
        : ''

    const authEnvs =
      ctx.stack.auth === 'next-auth'
        ? `
    NEXTAUTH_URL: z.string().url(),
    NEXTAUTH_SECRET: z.string().min(32),
    GITHUB_CLIENT_ID: z.string().min(1),
    GITHUB_CLIENT_SECRET: z.string().min(1),`
        : ctx.stack.auth === 'clerk'
        ? `
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
    CLERK_SECRET_KEY: z.string().min(1),`
        : ''

    const content = `import { createEnv } from '@t3-oss/env-nextjs'
import { z } from 'zod'

export const env = createEnv({
  server: {${dbEnvs}${authEnvs}
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  },
  client: {
    // Add NEXT_PUBLIC_ vars here
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,${
      ctx.stack.database === 'supabase'
        ? `
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,`
        : ctx.stack.database === 'prisma'
        ? `
    DATABASE_URL: process.env.DATABASE_URL,`
        : ''
    }${
      ctx.stack.auth === 'next-auth'
        ? `
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,`
        : ctx.stack.auth === 'clerk'
        ? `
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,`
        : ''
    }
  },
  skipValidation: process.env.SKIP_ENV_VALIDATION === 'true',
})
`

    return [
      {
        path: envPath,
        operation: 'create',
        description: 'Type-safe environment variable validation with @t3-oss/env-nextjs + zod',
        content,
        envVars: [],
      },
    ]
  },

  async generateTests(ctx: RepoContext): Promise<TestFile[]> {
    const ext = ctx.stack.hasTypeScript ? 'ts' : 'js'
    return [
      {
        path: `src/__tests__/features/env-validation/detect.test.${ext}`,
        content: `import { envValidationFeature } from '@/features/devops/env-validation'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'test', repo: 'repo', defaultBranch: 'main',
  stack: { framework: 'nextjs', language: 'typescript', database: 'supabase', auth: 'next-auth', css: 'tailwind', hasTypeScript: true, hasEslint: false, hasPrettier: false, packageManager: 'npm', dependencies: {}, devDependencies: {} },
  fileTree: [], keyFiles: {},
}

describe('env-validation detection', () => {
  it('reports missing when no zod/env schema', async () => {
    const result = await envValidationFeature.detect(baseCtx)
    expect(result.status).toBe('missing')
  })

  it('reports present with @t3-oss/env-nextjs and schema file', async () => {
    const ctx: RepoContext = {
      ...baseCtx,
      stack: { ...baseCtx.stack, dependencies: { '@t3-oss/env-nextjs': '^0.7.0', zod: '^3.22.0' } },
      fileTree: [{ path: 'src/env.ts', type: 'blob' }],
      keyFiles: { 'src/env.ts': 'import { createEnv } from "@t3-oss/env-nextjs"; export const env = createEnv({...})' },
    }
    const result = await envValidationFeature.detect(ctx)
    expect(result.status).toBe('present')
  })
})
`,
      },
    ]
  },
}
