import { privacyPolicyFeature } from '@/features/legal/privacy-policy'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'acme',
  repo: 'myapp',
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

describe('privacy-policy feature', () => {
  describe('detect()', () => {
    it('reports missing when no privacy page', async () => {
      const result = await privacyPolicyFeature.detect(baseCtx)
      expect(result.status).toBe('missing')
      expect(result.gaps).toBeDefined()
    })

    it('reports present when privacy page file exists', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        fileTree: [{ path: 'src/app/(legal)/privacy/page.tsx', type: 'blob' }],
        keyFiles: {
          'src/app/(legal)/privacy/page.tsx': 'export default function PrivacyPolicyPage() { return <main>Privacy Policy</main> }',
        },
      }
      const result = await privacyPolicyFeature.detect(ctx)
      expect(result.status).toBe('present')
    })

    it('detects privacy.tsx at root pages', async () => {
      const ctx: RepoContext = {
        ...baseCtx,
        fileTree: [{ path: 'pages/privacy.tsx', type: 'blob' }],
      }
      const result = await privacyPolicyFeature.detect(ctx)
      expect(result.status).toBe('present')
    })
  })

  describe('implement()', () => {
    it('creates a privacy page file', async () => {
      const result = await privacyPolicyFeature.implement(baseCtx)
      expect(result.length).toBe(1)
      expect(result[0].path).toMatch(/privacy/)
      expect(result[0].operation).toBe('create')
    })

    it('privacy page contains required legal sections', async () => {
      const result = await privacyPolicyFeature.implement(baseCtx)
      const content = result[0].content
      expect(content).toContain('Privacy Policy')
      expect(content).toContain('GDPR')
      expect(content).toMatch(/cookie|Cookie/i)
      expect(content).toMatch(/contact|Contact/i)
    })

    it('generates tsx for TypeScript repos', async () => {
      const result = await privacyPolicyFeature.implement(baseCtx)
      expect(result[0].path).toMatch(/\.tsx$/)
    })
  })
})
