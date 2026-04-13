import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { scanRepo } from '@/agent/scanner'
import { analyzeRepo } from '@/agent/analyzer'
import { createSSEStream, SSE_HEADERS } from '@/lib/claude/streaming'
import { getRepoById, createAnalysis, updateRepoScore } from '@/lib/supabase/client'
import type { AgentEvent } from '@/features/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  { params }: { params: { repoId: string } }
) {
  const session = await getServerSession()
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const repo = await getRepoById(params.repoId)
  if (!repo) {
    return NextResponse.json({ error: 'Repo not found' }, { status: 404 })
  }

  if (!repo.installation_id) {
    return NextResponse.json(
      { error: 'GitHub App not installed on this repo' },
      { status: 400 }
    )
  }

  const { stream, emit, close } = createSSEStream()

  // Run analysis in background — don't await
  ;(async () => {
    try {
      const ctx = await scanRepo(
        repo.installation_id!,
        repo.github_owner,
        repo.github_repo,
        (event: AgentEvent) => emit(event)
      )

      const { results, score, total } = await analyzeRepo(ctx, (event: AgentEvent) =>
        emit(event)
      )

      // Persist results
      await createAnalysis(repo.id, ctx.stack, results, score)
      await updateRepoScore(repo.id, score)

      emit({
        type: 'scan_complete',
        message: `Analysis saved. Score: ${score}/${total}`,
        data: { score, total, repoId: repo.id },
      })
    } catch (err) {
      emit({
        type: 'error',
        message: `Analysis failed: ${err instanceof Error ? err.message : String(err)}`,
      })
    } finally {
      close()
    }
  })()

  return new Response(stream, { headers: SSE_HEADERS })
}
