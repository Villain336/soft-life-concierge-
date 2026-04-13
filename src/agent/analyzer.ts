import { getFeatureRegistry } from '@/features/registry'
import type { RepoContext, DetectionResult, AgentEvent } from '@/features/types'

export interface AnalysisResults {
  results: Record<string, DetectionResult>
  score: number
  total: number
}

export async function analyzeRepo(
  ctx: RepoContext,
  onEvent: (event: AgentEvent) => void
): Promise<AnalysisResults> {
  const registry = getFeatureRegistry()

  onEvent({
    type: 'detect_start',
    message: `Analyzing ${registry.length} features...`,
    data: { total: registry.length },
  })

  const results: Record<string, DetectionResult> = {}
  let presentCount = 0

  // Run all detectors in parallel batches to avoid rate limits
  const BATCH_SIZE = 5
  for (let i = 0; i < registry.length; i += BATCH_SIZE) {
    const batch = registry.slice(i, i + BATCH_SIZE)
    const batchResults = await Promise.allSettled(
      batch.map((feature) => feature.detect(ctx))
    )

    for (let j = 0; j < batch.length; j++) {
      const feature = batch[j]
      const result = batchResults[j]

      if (result.status === 'fulfilled') {
        results[feature.id] = result.value
        if (result.value.status === 'present') presentCount++

        onEvent({
          type: 'detect_result',
          message: `${result.value.status === 'present' ? '✓' : result.value.status === 'partial' ? '~' : '✗'} ${feature.name}: ${result.value.status.toUpperCase()}`,
          data: {
            featureId: feature.id,
            featureName: feature.name,
            category: feature.category,
            result: result.value,
          },
        })
      } else {
        // Detection failed — mark as missing with low confidence
        const errorResult: DetectionResult = {
          status: 'missing',
          confidence: 30,
          evidence: [`Detection error: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`],
        }
        results[feature.id] = errorResult

        onEvent({
          type: 'detect_result',
          message: `? ${feature.name}: ERROR (treated as missing)`,
          data: { featureId: feature.id, featureName: feature.name, result: errorResult },
        })
      }
    }
  }

  const score = presentCount
  const total = registry.length

  onEvent({
    type: 'detect_complete',
    message: `Analysis complete. Score: ${score}/${total}`,
    data: { score, total, results },
  })

  return { results, score, total }
}
