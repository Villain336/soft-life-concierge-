import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { fileSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const termsOfServiceFeature: FeatureModule = {
  id: 'terms-of-service',
  name: 'Terms of Service',
  category: 'legal',
  tier: 1,
  investorQuestion: '"Do you have a terms of service that limits your liability?"',
  whyItMatters:
    'A ToS establishes the legal relationship between your product and users, limits your liability, defines acceptable use, and is required by Apple/Google app stores.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const file = fileSignal(
      ctx,
      [
        /terms(-of-service|s)?\.(tsx?|jsx?|mdx?|html)$/i,
        /terms\/page\.(tsx?|jsx?)$/i,
        /\(legal\)\/terms/i,
        /tos\.(tsx?|jsx?|mdx?|html)$/i,
      ],
      'terms of service page'
    )

    const combined = combineSignals([file], 1)

    return {
      ...combined,
      gaps:
        combined.status === 'missing'
          ? ['No terms of service page found (expected at /terms or /legal/terms)']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'tsx' : 'jsx'
    const appDir = ctx.fileTree.some((f) => f.path.startsWith('src/app/')) ? 'src/app' : 'app'
    const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

    return [
      {
        path: `${appDir}/(legal)/terms/page.${ext}`,
        operation: 'create',
        description: 'Terms of service page at /terms limiting liability and defining acceptable use',
        content: `export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="mb-2 text-3xl font-bold">Terms of Service</h1>
      <p className="mb-8 text-sm text-gray-500">Last updated: ${today}</p>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">1. Acceptance of Terms</h2>
        <p className="text-gray-700">
          By accessing or using our service, you agree to be bound by these Terms of Service.
          If you do not agree to these terms, please do not use our service.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">2. Description of Service</h2>
        <p className="text-gray-700">
          We provide software-as-a-service tools. We reserve the right to modify, suspend,
          or discontinue any aspect of the service at any time.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">3. User Accounts</h2>
        <p className="text-gray-700">
          You are responsible for maintaining the confidentiality of your account credentials
          and for all activities that occur under your account. You must notify us immediately
          of any unauthorized use.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">4. Acceptable Use</h2>
        <p className="mb-2 text-gray-700">You agree not to:</p>
        <ul className="list-disc space-y-1 pl-6 text-gray-700">
          <li>Use the service for any unlawful purpose</li>
          <li>Attempt to gain unauthorized access to any part of the service</li>
          <li>Interfere with or disrupt the service or servers</li>
          <li>Transmit any viruses, malware, or harmful code</li>
          <li>Scrape or data-mine the service without permission</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">5. Intellectual Property</h2>
        <p className="text-gray-700">
          The service and its original content, features, and functionality are owned by us
          and are protected by international copyright, trademark, and other intellectual
          property laws.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">6. Limitation of Liability</h2>
        <p className="text-gray-700">
          To the maximum extent permitted by law, we shall not be liable for any indirect,
          incidental, special, consequential, or punitive damages resulting from your use
          of the service, even if we have been advised of the possibility of such damages.
          Our total liability shall not exceed the amount paid by you in the past twelve months.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">7. Disclaimer of Warranties</h2>
        <p className="text-gray-700">
          The service is provided on an "AS IS" and "AS AVAILABLE" basis without warranties
          of any kind, either express or implied, including but not limited to implied
          warranties of merchantability, fitness for a particular purpose, or non-infringement.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">8. Termination</h2>
        <p className="text-gray-700">
          We reserve the right to terminate or suspend your account at our sole discretion,
          without notice, for conduct that we believe violates these Terms or is harmful to
          other users, us, or third parties.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">9. Changes to Terms</h2>
        <p className="text-gray-700">
          We reserve the right to modify these terms at any time. We will provide notice of
          significant changes by updating the "Last updated" date. Continued use of the service
          after changes constitutes acceptance of the new terms.
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-xl font-semibold">10. Contact</h2>
        <p className="text-gray-700">
          Questions about these Terms should be sent to{' '}
          <a href="mailto:legal@${ctx.repo}.com" className="text-blue-600 underline">
            legal@${ctx.repo}.com
          </a>
          .
        </p>
      </section>
    </main>
  )
}
`,
        envVars: [],
      },
    ]
  },

  async generateTests(ctx: RepoContext): Promise<TestFile[]> {
    const ext = ctx.stack.hasTypeScript ? 'ts' : 'js'
    return [
      {
        path: `src/__tests__/features/terms-of-service/detect.test.${ext}`,
        content: `import { termsOfServiceFeature } from '@/features/legal/terms-of-service'
import type { RepoContext } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'acme', repo: 'myapp', defaultBranch: 'main',
  stack: { framework: 'nextjs', language: 'typescript', database: 'supabase', auth: 'next-auth', css: 'tailwind', hasTypeScript: true, hasEslint: false, hasPrettier: false, packageManager: 'npm', dependencies: {}, devDependencies: {} },
  fileTree: [], keyFiles: {},
}

describe('terms-of-service detection', () => {
  it('reports missing when no ToS page', async () => {
    const result = await termsOfServiceFeature.detect(baseCtx)
    expect(result.status).toBe('missing')
  })

  it('reports present when ToS page exists', async () => {
    const ctx: RepoContext = {
      ...baseCtx,
      fileTree: [{ path: 'src/app/(legal)/terms/page.tsx', type: 'blob' }],
    }
    const result = await termsOfServiceFeature.detect(ctx)
    expect(result.status).toBe('present')
  })
})
`,
      },
    ]
  },
}
