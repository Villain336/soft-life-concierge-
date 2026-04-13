import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { generateImplementation, commitAndCreatePR } from '@/agent/implementer'
import { scanRepo } from '@/agent/scanner'
import { createSSEStream, SSE_HEADERS } from '@/lib/claude/streaming'
import {
  getRepoById,
  createImplementation,
  updateImplementationStatus,
} from '@/lib/supabase/client'
import type { AgentEvent, FileChange } from '@/features/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// GET /api/implement/[featureId]?repoId=xxx — SSE stream that generates code
export async function GET(
  request: Request,
  { params }: { params: { featureId: string } }
) {
  const session = await getServerSession()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const repoId = searchParams.get('repoId')
  if (!repoId) {
    return NextResponse.json({ error: 'repoId query param required' }, { status: 400 })
  }

  const repo = await getRepoById(repoId)
  if (!repo || !repo.installation_id) {
    return NextResponse.json({ error: 'Repo not found or app not installed' }, { status: 404 })
  }

  const { stream, emit, close } = createSSEStream()

  ;(async () => {
    let implRow: Awaited<ReturnType<typeof createImplementation>> | null = null
    try {
      implRow = await createImplementation(repo.id, params.featureId)
      await updateImplementationStatus(implRow.id, 'generating')

      const ctx = await scanRepo(
        repo.installation_id!,
        repo.github_owner,
        repo.github_repo,
        (event: AgentEvent) => emit(event)
      )

      const fileChanges = await generateImplementation(
        params.featureId,
        ctx,
        (event: AgentEvent) => emit(event)
      )

      // Store the generated file changes for later commit
      await updateImplementationStatus(implRow.id, 'review', { file_changes: fileChanges })

      emit({
        type: 'implement_complete',
        message: 'Code generated. Review the diff and click "Open PR" when ready.',
        data: {
          implementationId: implRow.id,
          fileChanges,
        },
      })
    } catch (err) {
      if (implRow) {
        await updateImplementationStatus(implRow.id, 'pending').catch(() => {})
      }
      emit({
        type: 'error',
        message: `Implementation failed: ${err instanceof Error ? err.message : String(err)}`,
      })
    } finally {
      close()
    }
  })()

  return new Response(stream, { headers: SSE_HEADERS })
}

// POST /api/implement/[featureId] — commit approved changes and open PR
export async function POST(
  request: Request,
  { params }: { params: { featureId: string } }
) {
  const session = await getServerSession()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { repoId, implementationId, fileChanges } = (await request.json()) as {
    repoId: string
    implementationId: string
    fileChanges: FileChange[]
  }

  const repo = await getRepoById(repoId)
  if (!repo || !repo.installation_id) {
    return NextResponse.json({ error: 'Repo not found or app not installed' }, { status: 404 })
  }

  try {
    // Re-scan to get fresh context (just need defaultBranch + stack for PR)
    const ctx = await scanRepo(
      repo.installation_id,
      repo.github_owner,
      repo.github_repo,
      () => {} // no events for this scan
    )

    const { prNumber, prUrl, branchName } = await commitAndCreatePR(
      params.featureId,
      ctx,
      repo.installation_id,
      fileChanges
    )

    await updateImplementationStatus(implementationId, 'committed', {
      pr_number: prNumber,
      pr_url: prUrl,
    })

    return NextResponse.json({ prNumber, prUrl, branchName })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    )
  }
}
