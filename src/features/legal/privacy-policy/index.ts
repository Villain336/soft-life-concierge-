import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { fileSignal, importSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const privacyPolicyFeature: FeatureModule = {
  id: 'privacy-policy',
  name: 'Privacy Policy',
  category: 'legal',
  tier: 1,
  investorQuestion: '"Are you GDPR/CCPA compliant? Do you have a privacy policy?"',
  whyItMatters:
    'A privacy policy is legally required in most jurisdictions the moment you collect any user data. Missing it exposes you to regulatory risk and is an immediate red flag in due diligence.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const file = fileSignal(
      ctx,
      [
        /privacy(-policy)?\.(tsx?|jsx?|mdx?|html)$/i,
        /privacy\/page\.(tsx?|jsx?)$/i,
        /\(legal\)\/privacy/i,
      ],
      'privacy policy page'
    )
    const link = importSignal(
      ctx,
      /privacy.policy|privacy-policy|\/privacy/i,
      'Privacy policy link'
    )

    const combined = combineSignals([file, link], 1)

    return {
      ...combined,
      gaps:
        combined.status === 'missing'
          ? ['No privacy policy page found in the app (expected at /privacy or /legal/privacy)']
          : combined.status === 'partial'
          ? ['Privacy policy page exists but may not be linked from footer/signup flow']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'tsx' : 'jsx'
    const appDir = ctx.fileTree.some((f) => f.path.startsWith('src/app/'))
      ? 'src/app'
      : 'app'

    const companyName = `${ctx.owner.charAt(0).toUpperCase()}${ctx.owner.slice(1)}`
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

    const pageContent = `export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="mb-2 text-3xl font-bold">Privacy Policy</h1>
      <p className="mb-8 text-sm text-gray-500">Last updated: ${today}</p>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">1. Information We Collect</h2>
        <p className="text-gray-700">
          We collect information you provide directly to us, such as when you create an account,
          use our services, or contact us for support. This may include your name, email address,
          and usage data.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">2. How We Use Your Information</h2>
        <ul className="list-disc space-y-1 pl-6 text-gray-700">
          <li>To provide, maintain, and improve our services</li>
          <li>To send you technical notices and support messages</li>
          <li>To respond to your comments and questions</li>
          <li>To monitor and analyze usage patterns to improve the product</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">3. Information Sharing</h2>
        <p className="text-gray-700">
          We do not sell, trade, or rent your personal information to third parties.
          We may share your information only as described in this policy or with your consent.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">4. Data Retention</h2>
        <p className="text-gray-700">
          We retain your personal information for as long as your account is active or as needed
          to provide you services. You may request deletion of your account and data at any time.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">5. Security</h2>
        <p className="text-gray-700">
          We implement industry-standard security measures to protect your personal information.
          However, no method of transmission over the Internet is 100% secure.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">6. Your Rights (GDPR / CCPA)</h2>
        <p className="mb-2 text-gray-700">Depending on your location, you may have the right to:</p>
        <ul className="list-disc space-y-1 pl-6 text-gray-700">
          <li>Access the personal data we hold about you</li>
          <li>Request correction of inaccurate data</li>
          <li>Request deletion of your data</li>
          <li>Object to or restrict processing of your data</li>
          <li>Data portability</li>
        </ul>
        <p className="mt-2 text-gray-700">
          To exercise these rights, contact us at privacy@${ctx.repo}.com
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">7. Cookies</h2>
        <p className="text-gray-700">
          We use cookies and similar tracking technologies to track activity on our service
          and hold certain information. You can instruct your browser to refuse all cookies.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">8. Contact Us</h2>
        <p className="text-gray-700">
          If you have questions about this Privacy Policy, please contact us at{' '}
          <a href="mailto:privacy@${ctx.repo}.com" className="text-blue-600 underline">
            privacy@${ctx.repo}.com
          </a>
          .
        </p>
      </section>
    </main>
  )
}
`

    return [
      {
        path: `${appDir}/(legal)/privacy/page.${ext}`,
        operation: 'create',
        description: 'GDPR/CCPA-compliant privacy policy page at /privacy',
        content: pageContent,
        envVars: [],
      },
    ]
  },

  async generateTests(ctx: RepoContext): Promise<TestFile[]> {
    const ext = ctx.stack.hasTypeScript ? 'ts' : 'js'
    return [
      {
        path: `src/__tests__/features/privacy-policy/detect.test.${ext}`,
        content: `import { privacyPolicyFeature } from '@/features/legal/privacy-policy'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'acme', repo: 'myapp', defaultBranch: 'main',
  stack: { framework: 'nextjs', language: 'typescript', database: 'supabase', auth: 'next-auth', css: 'tailwind', hasTypeScript: true, hasEslint: false, hasPrettier: false, packageManager: 'npm', dependencies: {}, devDependencies: {} },
  fileTree: [], keyFiles: {},
}

describe('privacy-policy detection', () => {
  it('reports missing when no privacy page', async () => {
    const result = await privacyPolicyFeature.detect(baseCtx)
    expect(result.status).toBe('missing')
  })

  it('reports present when privacy page file exists', async () => {
    const ctx: RepoContext = {
      ...baseCtx,
      fileTree: [{ path: 'src/app/(legal)/privacy/page.tsx', type: 'blob' }],
      keyFiles: { 'src/app/(legal)/privacy/page.tsx': 'export default function PrivacyPolicyPage() { return <main>Privacy Policy</main> }' },
    }
    const result = await privacyPolicyFeature.detect(ctx)
    expect(result.status).toBe('present')
  })
})
`,
      },
    ]
  },
}
