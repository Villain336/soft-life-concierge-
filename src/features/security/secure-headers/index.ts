import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { packageSignal, fileSignal, importSignal, integrationSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const secureHeadersFeature: FeatureModule = {
  id: 'secure-headers',
  name: 'Security Headers',
  category: 'security',
  tier: 1,
  investorQuestion: '"Does your app pass an OWASP security headers audit?"',
  whyItMatters:
    'Security headers (CSP, HSTS, X-Frame-Options, etc.) prevent XSS, clickjacking, and data injection attacks at zero cost. A-grade security headers are visible to technical investors in seconds.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['helmet', 'next-secure-headers'])
    const configFile = fileSignal(
      ctx,
      [/next\.config\.(js|ts|mjs)$/],
      'next.config file with security headers'
    )
    const headersInConfig = integrationSignal(
      ctx,
      /headers\(\)|X-Frame-Options|Content-Security-Policy|Strict-Transport-Security|X-Content-Type/i,
      'Security headers'
    )
    const helmetUsage = importSignal(ctx, /helmet/i, 'helmet')

    const combined = combineSignals([pkg, configFile, headersInConfig, helmetUsage], 2)

    return {
      ...combined,
      gaps:
        combined.status !== 'present'
          ? [
              !headersInConfig.found
                ? 'No security headers found in next.config.js (headers() function)'
                : '',
              !pkg.found ? 'Consider next-secure-headers or helmet package' : '',
            ].filter(Boolean)
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isNextJs = ctx.stack.framework === 'nextjs'

    if (!isNextJs) {
      throw new Error('Template only supports Next.js — Claude fallback handles Express/other')
    }

    const existingConfig = ctx.keyFiles['next.config.js'] || ctx.keyFiles['next.config.ts'] || ctx.keyFiles['next.config.mjs']
    const configPath = ctx.fileTree.find((f) => /next\.config\.(js|ts|mjs)$/.test(f.path))?.path ?? 'next.config.js'

    const headersConfig = `
const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'", // unsafe-eval needed for Next.js dev
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' blob: data: https:",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "block-all-mixed-content",
      "upgrade-insecure-requests",
    ].join('; '),
  },
]
`

    if (existingConfig) {
      // Append headers to existing config
      return [
        {
          path: configPath,
          operation: 'modify',
          description: 'Add security headers (CSP, HSTS, X-Frame-Options, etc.) to next.config.js',
          content: existingConfig.includes('headers()')
            ? existingConfig // Already has headers — don't overwrite
            : existingConfig.replace(
                /module\.exports\s*=\s*({|nextConfig)/,
                `${headersConfig}\n// Add headers() to your existing config:\n// headers: async () => [{ source: '/(.*)', headers: securityHeaders }],\nmodule.exports = $1`
              ),
          envVars: [],
        },
      ]
    }

    return [
      {
        path: 'next.config.js',
        operation: 'create',
        description: 'Next.js config with comprehensive security headers',
        content: `/** @type {import('next').NextConfig} */
${headersConfig}

const nextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ]
  },
}

module.exports = nextConfig
`,
        envVars: [],
      },
    ]
  },

  async generateTests(_ctx: RepoContext): Promise<TestFile[]> {
    return []
  },
}
