import { readRepoContext } from '@/lib/github/repo-reader'
import type { RepoContext, AgentEvent } from '@/features/types'

export async function scanRepo(
  installationId: number,
  owner: string,
  repo: string,
  onEvent: (event: AgentEvent) => void
): Promise<RepoContext> {
  onEvent({ type: 'scan_start', message: `Scanning ${owner}/${repo}...` })

  onEvent({ type: 'scan_progress', message: 'Reading file tree...' })
  const ctx = await readRepoContext(installationId, owner, repo)

  onEvent({
    type: 'scan_progress',
    message: `Detected: ${ctx.stack.framework}, ${ctx.stack.language}, ${ctx.stack.database} DB, ${ctx.stack.auth} auth`,
  })

  onEvent({
    type: 'scan_progress',
    message: `Found ${ctx.fileTree.filter((f) => f.type === 'blob').length} files, ${Object.keys(ctx.keyFiles).length} key files scanned`,
  })

  onEvent({
    type: 'scan_complete',
    message: 'Repository scan complete.',
    data: {
      framework: ctx.stack.framework,
      language: ctx.stack.language,
      database: ctx.stack.database,
      auth: ctx.stack.auth,
      fileCount: ctx.fileTree.length,
    },
  })

  return ctx
}
