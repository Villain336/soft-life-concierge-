import { getFeatureRegistry } from '@/features/registry'
import { claudeImplement, buildRepoContextString } from '@/lib/claude/client'
import { createFeaturePR } from '@/lib/github/pr-creator'
import type { RepoContext, FileChange, AgentEvent } from '@/features/types'

export interface ImplementationResult {
  fileChanges: FileChange[]
  prNumber?: number
  prUrl?: string
  branchName?: string
}

/**
 * Generate code for a feature using the feature module's implement() method.
 * Returns FileChange[] for user review before committing.
 */
export async function generateImplementation(
  featureId: string,
  ctx: RepoContext,
  onEvent: (event: AgentEvent) => void
): Promise<FileChange[]> {
  const registry = getFeatureRegistry()
  const feature = registry.find((f) => f.id === featureId)
  if (!feature) throw new Error(`Unknown feature: ${featureId}`)

  onEvent({
    type: 'implement_start',
    message: `Generating implementation for: ${feature.name}`,
    data: { featureId, featureName: feature.name },
  })

  // Try the feature module's implement() first (uses templates)
  try {
    const fileChanges = await feature.implement(ctx)

    for (const fc of fileChanges) {
      onEvent({
        type: 'implement_file',
        message: `${fc.operation === 'create' ? 'Creating' : 'Modifying'} ${fc.path}`,
        data: { path: fc.path, operation: fc.operation },
      })
    }

    onEvent({
      type: 'implement_complete',
      message: `Done. ${fileChanges.length} file${fileChanges.length === 1 ? '' : 's'} ready to review.`,
      data: { fileCount: fileChanges.length },
    })

    return fileChanges
  } catch {
    // Fallback to Claude for untemplatized features
    onEvent({
      type: 'implement_start',
      message: `Using Claude to generate ${feature.name} for your specific stack...`,
    })

    const repoContextStr = buildRepoContextString(ctx)
    const result = await claudeImplement(
      feature.name,
      feature.whyItMatters,
      repoContextStr,
      onEvent
    )

    return result.files.map((f) => ({
      path: f.path,
      operation: f.operation,
      content: f.content,
      description: f.description,
      envVars: result.envVars,
    }))
  }
}

/**
 * Commit approved file changes and open a GitHub PR.
 */
export async function commitAndCreatePR(
  featureId: string,
  ctx: RepoContext,
  installationId: number,
  fileChanges: FileChange[]
): Promise<{ prNumber: number; prUrl: string; branchName: string }> {
  const registry = getFeatureRegistry()
  const feature = registry.find((f) => f.id === featureId)
  if (!feature) throw new Error(`Unknown feature: ${featureId}`)

  return createFeaturePR(
    installationId,
    ctx.owner,
    ctx.repo,
    ctx.defaultBranch,
    featureId,
    feature.name,
    feature.whyItMatters,
    feature.investorQuestion,
    fileChanges
  )
}
