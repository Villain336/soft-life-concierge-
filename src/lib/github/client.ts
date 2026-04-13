import { Octokit } from '@octokit/rest'
import { App } from '@octokit/app'

let appInstance: App | null = null

export function getGitHubApp(): App {
  if (!appInstance) {
    const privateKey = process.env.GITHUB_APP_PRIVATE_KEY!
    // Handle escaped newlines in env vars
    const formattedKey = privateKey.includes('\\n')
      ? privateKey.replace(/\\n/g, '\n')
      : privateKey

    appInstance = new App({
      appId: process.env.GITHUB_APP_ID!,
      privateKey: formattedKey,
      webhooks: { secret: process.env.GITHUB_WEBHOOK_SECRET! },
      oauth: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      },
    })
  }
  return appInstance
}

export async function getInstallationOctokit(installationId: number): Promise<Octokit> {
  const app = getGitHubApp()
  return app.getInstallationOctokit(installationId) as unknown as Octokit
}

// For user-token based access (OAuth flow via NextAuth)
export function getUserOctokit(accessToken: string): Octokit {
  return new Octokit({ auth: accessToken })
}
