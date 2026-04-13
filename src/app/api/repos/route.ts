import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { getUserOctokit } from '@/lib/github/client'
import { getReposByUser, upsertRepo } from '@/lib/supabase/client'

// GET /api/repos — list repos the user has connected
export async function GET() {
  const session = await getServerSession()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = (session.user as { id?: string }).id
  if (!userId) {
    return NextResponse.json({ error: 'User ID not found in session' }, { status: 400 })
  }

  const repos = await getReposByUser(userId)
  return NextResponse.json(repos)
}

// POST /api/repos — connect a new repo
export async function POST(request: Request) {
  const session = await getServerSession()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = (session.user as { id?: string }).id
  if (!userId) {
    return NextResponse.json({ error: 'User ID not found in session' }, { status: 400 })
  }

  const { owner, repo, installationId } = (await request.json()) as {
    owner: string
    repo: string
    installationId?: number
  }

  if (!owner || !repo) {
    return NextResponse.json({ error: 'owner and repo are required' }, { status: 400 })
  }

  // Verify the user has access to this repo via their GitHub token
  const accessToken = (session as { accessToken?: string }).accessToken
  if (accessToken) {
    try {
      const octokit = getUserOctokit(accessToken)
      await octokit.repos.get({ owner, repo })
    } catch {
      return NextResponse.json(
        { error: 'Repo not found or you do not have access' },
        { status: 403 }
      )
    }
  }

  const repoRow = await upsertRepo(userId, owner, repo, installationId ?? null)
  return NextResponse.json(repoRow, { status: 201 })
}
