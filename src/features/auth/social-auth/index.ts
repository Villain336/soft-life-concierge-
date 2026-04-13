import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { packageSignal, fileSignal, importSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const socialAuthFeature: FeatureModule = {
  id: 'social-auth',
  name: 'Social Auth (OAuth Providers)',
  category: 'auth',
  tier: 1,
  investorQuestion: '"Can users sign up with Google/GitHub? What\'s your activation friction?"',
  whyItMatters:
    'Social auth reduces signup friction by 60-80%. Investors look at activation rates — requiring email/password instead of "Sign in with Google" increases drop-off and hurts conversion metrics.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const pkg = packageSignal(ctx, ['next-auth', '@clerk/nextjs', 'passport-google-oauth20', 'passport-github2'])
    const hasOAuthProviders = importSignal(
      ctx,
      /GoogleProvider|GithubProvider|TwitterProvider|FacebookProvider|Auth0Provider|providers:\s*\[/i,
      'OAuth providers'
    )
    const authConfig = fileSignal(
      ctx,
      [/\[\.\.\.nextauth\]/, /auth\.(ts|js)$/, /lib\/auth\.(ts|js)$/],
      'NextAuth config'
    )

    const combined = combineSignals([pkg, hasOAuthProviders, authConfig], 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !hasOAuthProviders.found
                ? 'Auth package found but no OAuth providers configured'
                : '',
            ].filter(Boolean)
          : combined.status === 'missing'
          ? ['No social auth / OAuth configured']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const isTs = ctx.stack.hasTypeScript
    const ext = isTs ? 'ts' : 'js'
    const appDir = ctx.fileTree.some((f) => f.path.startsWith('src/app/')) ? 'src/app' : 'app'
    const isNextJs = ctx.stack.framework === 'nextjs'

    if (!isNextJs) {
      throw new Error('Template only supports Next.js — Claude fallback handles Express/other')
    }

    const authRouteContent = `import NextAuth from 'next-auth'
import GithubProvider from 'next-auth/providers/github'
import GoogleProvider from 'next-auth/providers/google'
${ctx.stack.database === 'supabase' ? "import { SupabaseAdapter } from '@next-auth/supabase-adapter'" : ''}

const handler = NextAuth({
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  ${ctx.stack.database === 'supabase' ? `adapter: SupabaseAdapter({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    secret: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  }),` : ''}
  session: { strategy: 'jwt' },
  callbacks: {
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub
      }
      return session
    },
    async jwt({ token, user }) {
      if (user) token.sub = user.id
      return token
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
})

export { handler as GET, handler as POST }
`

    return [
      {
        path: `${appDir}/api/auth/[...nextauth]/route.${ext}`,
        operation: ctx.fileTree.some((f) => f.path.includes('[...nextauth]')) ? 'modify' : 'create',
        description: 'NextAuth.js config with GitHub + Google OAuth providers',
        content: authRouteContent,
        envVars: [
          { key: 'NEXTAUTH_URL', description: 'Your app URL', example: 'https://yourapp.com', required: true },
          { key: 'NEXTAUTH_SECRET', description: 'Random secret (run: openssl rand -base64 32)', example: 'your-secret-here', required: true },
          { key: 'GITHUB_CLIENT_ID', description: 'GitHub OAuth App client ID', example: 'Iv1.abc123', required: true },
          { key: 'GITHUB_CLIENT_SECRET', description: 'GitHub OAuth App client secret', example: 'abc123...', required: true },
          { key: 'GOOGLE_CLIENT_ID', description: 'Google OAuth 2.0 client ID', example: '123456.apps.googleusercontent.com', required: true },
          { key: 'GOOGLE_CLIENT_SECRET', description: 'Google OAuth 2.0 client secret', example: 'GOCSPX-...', required: true },
        ],
      },
    ]
  },

  async generateTests(_ctx: RepoContext): Promise<TestFile[]> {
    return []
  },
}
