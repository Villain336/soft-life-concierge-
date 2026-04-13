export type FeatureCategory =
  | 'legal'
  | 'testing'
  | 'security'
  | 'observability'
  | 'ux'
  | 'auth'
  | 'billing'
  | 'seo'
  | 'devops'

export type DetectionStatus = 'present' | 'partial' | 'missing'

export interface DetectionResult {
  status: DetectionStatus
  confidence: number // 0-100
  evidence: string[] // e.g. "Found @sentry/nextjs in package.json"
  gaps?: string[] // For 'partial': what exactly is missing
}

export interface EnvVar {
  key: string
  description: string
  example: string
  required: boolean
}

export interface FileChange {
  path: string
  operation: 'create' | 'modify' | 'append'
  content: string
  description: string // Used in PR body
  envVars?: EnvVar[]
}

export interface TestFile {
  path: string
  content: string
}

export interface ImplementationPlan {
  summary: string
  filesToCreate: string[]
  filesToModify: string[]
  dependenciesToAdd: string[]
  envVarsRequired: EnvVar[]
  estimatedComplexity: 'low' | 'medium' | 'high'
}

export type Framework =
  | 'nextjs'
  | 'express'
  | 'fastapi'
  | 'django'
  | 'rails'
  | 'unknown'

export type Language = 'typescript' | 'javascript' | 'python' | 'ruby' | 'unknown'

export type Database =
  | 'supabase'
  | 'prisma'
  | 'drizzle'
  | 'mongoose'
  | 'none'
  | 'unknown'

export type AuthLib =
  | 'next-auth'
  | 'clerk'
  | 'auth0'
  | 'supabase-auth'
  | 'passport'
  | 'none'
  | 'unknown'

export type CssLib = 'tailwind' | 'styled-components' | 'emotion' | 'css-modules' | 'unknown'

export interface DetectedStack {
  framework: Framework
  language: Language
  database: Database
  auth: AuthLib
  css: CssLib
  hasTypeScript: boolean
  hasEslint: boolean
  hasPrettier: boolean
  packageManager: 'npm' | 'yarn' | 'pnpm' | 'bun'
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

export interface RepoFile {
  path: string
  type: 'blob' | 'tree'
  size?: number
}

export interface RepoContext {
  owner: string
  repo: string
  defaultBranch: string
  stack: DetectedStack
  fileTree: RepoFile[]
  // Key files read in full for analysis
  keyFiles: Record<string, string>
}

export interface FeatureModule {
  id: string
  name: string
  category: FeatureCategory
  tier: 1 | 2 | 3 | 4
  investorQuestion: string // "How do you know when things break?"
  whyItMatters: string // Short explanation for the PR body

  detect(ctx: RepoContext): Promise<DetectionResult>
  implement(ctx: RepoContext): Promise<FileChange[]>
  generateTests(ctx: RepoContext): Promise<TestFile[]>
}

// SSE event types for streaming feedback
export type AgentEventType =
  | 'scan_start'
  | 'scan_progress'
  | 'scan_complete'
  | 'detect_start'
  | 'detect_result'
  | 'detect_complete'
  | 'implement_start'
  | 'implement_file'
  | 'implement_complete'
  | 'error'

export interface AgentEvent {
  type: AgentEventType
  message: string
  data?: unknown
}

// Supabase DB row shapes
export interface RepoRow {
  id: string
  user_id: string
  github_owner: string
  github_repo: string
  installation_id: number | null
  last_analyzed_at: string | null
  score: number | null
  created_at: string
}

export interface AnalysisRow {
  id: string
  repo_id: string
  detected_stack: DetectedStack
  feature_results: Record<string, DetectionResult>
  score: number
  created_at: string
}

export interface ImplementationRow {
  id: string
  repo_id: string
  feature_id: string
  status: 'pending' | 'generating' | 'review' | 'committed' | 'merged'
  file_changes: FileChange[] | null
  pr_number: number | null
  pr_url: string | null
  created_at: string
}
