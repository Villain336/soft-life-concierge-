import NextAuth from 'next-auth'
import GithubProvider from 'next-auth/providers/github'

const handler = NextAuth({
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      authorization: {
        params: {
          // Request read access to user's repos list (not write — write comes via GitHub App installation)
          scope: 'read:user user:email repo',
        },
      },
    }),
  ],
  session: { strategy: 'jwt' },
  callbacks: {
    async jwt({ token, account, user }) {
      // Persist GitHub access token in JWT so we can call GitHub API as the user
      if (account?.access_token) {
        token.accessToken = account.access_token
      }
      if (user?.id) {
        token.sub = user.id
      }
      return token
    },
    async session({ session, token }) {
      // Expose access token and user ID to server components via getServerSession()
      ;(session as typeof session & { accessToken?: string }).accessToken =
        token.accessToken as string | undefined
      if (session.user) {
        ;(session.user as typeof session.user & { id?: string }).id = token.sub
      }
      return session
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
})

export { handler as GET, handler as POST }
