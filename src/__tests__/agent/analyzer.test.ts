import { analyzeRepo } from '@/agent/analyzer'
import type { RepoContext, AgentEvent } from '@/features/types'

const baseCtx: RepoContext = {
  owner: 'test',
  repo: 'empty-repo',
  defaultBranch: 'main',
  stack: {
    framework: 'nextjs',
    language: 'typescript',
    database: 'supabase',
    auth: 'next-auth',
    css: 'tailwind',
    hasTypeScript: true,
    hasEslint: false,
    hasPrettier: false,
    packageManager: 'npm',
    dependencies: {},
    devDependencies: {},
  },
  fileTree: [],
  keyFiles: {},
}

describe('analyzeRepo()', () => {
  const events: AgentEvent[] = []
  const onEvent = (e: AgentEvent) => events.push(e)

  beforeEach(() => {
    events.length = 0
  })

  it('returns results for all registered features', async () => {
    const { results, score, total } = await analyzeRepo(baseCtx, onEvent)
    expect(total).toBeGreaterThan(0)
    expect(Object.keys(results)).toHaveLength(total)
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(total)
  }, 30000)

  it('emits detect_start event', async () => {
    await analyzeRepo(baseCtx, onEvent)
    const detectStart = events.find((e) => e.type === 'detect_start')
    expect(detectStart).toBeDefined()
  }, 30000)

  it('emits detect_result for each feature', async () => {
    const { total } = await analyzeRepo(baseCtx, onEvent)
    const detectResults = events.filter((e) => e.type === 'detect_result')
    expect(detectResults).toHaveLength(total)
  }, 30000)

  it('emits detect_complete event with score', async () => {
    await analyzeRepo(baseCtx, onEvent)
    const complete = events.find((e) => e.type === 'detect_complete')
    expect(complete).toBeDefined()
    expect((complete?.data as { score: number })?.score).toBeGreaterThanOrEqual(0)
  }, 30000)

  it('all feature results have valid status', async () => {
    const { results } = await analyzeRepo(baseCtx, onEvent)
    for (const result of Object.values(results)) {
      expect(['present', 'partial', 'missing']).toContain(result.status)
      expect(result.confidence).toBeGreaterThanOrEqual(0)
      expect(result.confidence).toBeLessThanOrEqual(100)
    }
  }, 30000)

  it('empty repo scores low', async () => {
    const { score, total } = await analyzeRepo(baseCtx, onEvent)
    expect(score).toBeLessThan(total / 2)
  }, 30000)
})
