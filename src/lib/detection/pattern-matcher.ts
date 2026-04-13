import type { RepoContext, DetectionResult } from '@/features/types'

export interface SignalResult {
  found: boolean
  evidence: string
}

/**
 * Check if any of the given package names exist in dependencies or devDependencies
 */
export function packageSignal(
  ctx: RepoContext,
  packages: string[]
): SignalResult {
  const allDeps = {
    ...ctx.stack.dependencies,
    ...ctx.stack.devDependencies,
  }
  for (const pkg of packages) {
    if (pkg in allDeps) {
      return { found: true, evidence: `Found ${pkg}@${allDeps[pkg]} in package.json` }
    }
  }
  return { found: false, evidence: `None of [${packages.join(', ')}] found in package.json` }
}

/**
 * Check if any file paths match the given globs/patterns
 */
export function fileSignal(
  ctx: RepoContext,
  patterns: RegExp[],
  description: string
): SignalResult {
  for (const pattern of patterns) {
    const match = ctx.fileTree.find((f) => f.type === 'blob' && pattern.test(f.path))
    if (match) {
      return { found: true, evidence: `Found file: ${match.path}` }
    }
  }
  return { found: false, evidence: `No ${description} file found` }
}

/**
 * Check if any key file content matches a pattern (import/usage signal)
 */
export function importSignal(
  ctx: RepoContext,
  pattern: RegExp,
  description: string,
  filePaths?: string[]
): SignalResult {
  const filesToCheck = filePaths
    ? Object.entries(ctx.keyFiles).filter(([p]) => filePaths.some((fp) => p.includes(fp)))
    : Object.entries(ctx.keyFiles)

  for (const [path, content] of filesToCheck) {
    if (pattern.test(content)) {
      return { found: true, evidence: `Found ${description} imported/used in ${path}` }
    }
  }
  return { found: false, evidence: `${description} not imported in key files` }
}

/**
 * Check if a feature is wired into middleware, root layout, or entry point
 */
export function integrationSignal(
  ctx: RepoContext,
  pattern: RegExp,
  description: string
): SignalResult {
  const integrationFiles = [
    'middleware.ts',
    'src/middleware.ts',
    'next.config.js',
    'next.config.ts',
    'next.config.mjs',
    'src/app/layout.tsx',
    'app/layout.tsx',
    'pages/_app.tsx',
    'pages/_app.js',
  ]

  for (const filePath of integrationFiles) {
    const content = ctx.keyFiles[filePath]
    if (content && pattern.test(content)) {
      return { found: true, evidence: `${description} integrated in ${filePath}` }
    }
  }
  return { found: false, evidence: `${description} not found in middleware/config/layout` }
}

/**
 * Search all files in the file tree by path pattern and content pattern.
 * More expensive than keyFiles checks — use when the feature could be in any file.
 */
export function searchAllFiles(
  ctx: RepoContext,
  contentPattern: RegExp,
  description: string
): SignalResult {
  for (const [path, content] of Object.entries(ctx.keyFiles)) {
    if (contentPattern.test(content)) {
      return { found: true, evidence: `Found ${description} in ${path}` }
    }
  }
  return { found: false, evidence: `${description} not found in any scanned file` }
}

/**
 * Combine multiple signals into a DetectionResult.
 * Strategy:
 *   - All required signals present → 'present' (high confidence)
 *   - Some signals present → 'partial' (medium confidence)
 *   - No signals present → 'missing' (high confidence)
 */
export function combineSignals(
  signals: SignalResult[],
  requiredCount: number = signals.length
): Pick<DetectionResult, 'status' | 'confidence' | 'evidence'> {
  const presentSignals = signals.filter((s) => s.found)
  const presentCount = presentSignals.length
  const evidence = signals.map((s) => s.evidence)

  if (presentCount >= requiredCount) {
    return {
      status: 'present',
      confidence: Math.round(70 + (presentCount / signals.length) * 30),
      evidence,
    }
  }

  if (presentCount > 0) {
    return {
      status: 'partial',
      confidence: Math.round((presentCount / signals.length) * 70),
      evidence,
    }
  }

  return {
    status: 'missing',
    confidence: 85,
    evidence,
  }
}

/**
 * Check if a specific file path exists in the repo
 */
export function hasFile(ctx: RepoContext, path: string): boolean {
  return ctx.fileTree.some((f) => f.path === path && f.type === 'blob')
}

/**
 * Check if a package exists in dependencies only (not devDependencies)
 */
export function hasProductionDep(ctx: RepoContext, pkg: string): boolean {
  return pkg in ctx.stack.dependencies
}

/**
 * Get file content from keyFiles, with optional fallback paths
 */
export function getKeyFileContent(
  ctx: RepoContext,
  ...paths: string[]
): string | undefined {
  for (const path of paths) {
    if (ctx.keyFiles[path]) return ctx.keyFiles[path]
  }
  return undefined
}
