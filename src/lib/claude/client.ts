import Anthropic from '@anthropic-ai/sdk'
import type { AgentEvent } from '@/features/types'

let client: Anthropic | null = null

export function getAnthropicClient(): Anthropic {
  if (!client) {
    client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY!,
    })
  }
  return client
}

const DETECTION_SYSTEM_PROMPT = `You are an expert code analyzer for the ProdReady Agent system.
Your job is to detect whether specific production-essential features are properly implemented in a GitHub repository.

When analyzing a feature, you must:
1. Look at ALL provided signals (package.json, file presence, imports, integration points)
2. Distinguish between "installed but unused" (PARTIAL) vs "properly integrated" (PRESENT)
3. Return ONLY structured JSON matching the exact tool schema provided
4. Be conservative — if in doubt, report PARTIAL rather than PRESENT

Your analysis should be accurate enough that developers can trust the results when preparing for investor due diligence.`

const IMPLEMENTATION_SYSTEM_PROMPT = `You are an expert software engineer for the ProdReady Agent system.
Your job is to implement production-essential features in existing codebases.

When implementing a feature, you must:
1. Write idiomatic code that matches the project's existing style and stack
2. Generate complete, working files — never truncate or use placeholders
3. Include all necessary imports, exports, and type annotations (TypeScript if applicable)
4. Return ONLY the structured JSON matching the exact tool schema provided
5. Follow security best practices — never hardcode secrets, always validate input

Generated code will be shown in a diff viewer for user review before committing.`

export interface DetectionToolInput {
  status: 'present' | 'partial' | 'missing'
  confidence: number
  evidence: string[]
  gaps?: string[]
}

export interface ImplementationToolInput {
  files: Array<{
    path: string
    operation: 'create' | 'modify' | 'append'
    content: string
    description: string
  }>
  envVars: Array<{
    key: string
    description: string
    example: string
    required: boolean
  }>
  summary: string
}

/**
 * Use Claude to verify/augment detection results with AI analysis.
 * Uses prompt caching on the shared system prompt to reduce cost.
 */
export async function claudeDetect(
  featureName: string,
  featureDescription: string,
  repoContext: string
): Promise<DetectionToolInput> {
  const anthropic = getAnthropicClient()

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    system: [
      {
        type: 'text',
        text: DETECTION_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [
      {
        name: 'report_detection',
        description: 'Report the detection result for a feature',
        input_schema: {
          type: 'object' as const,
          properties: {
            status: {
              type: 'string',
              enum: ['present', 'partial', 'missing'],
              description: 'Whether the feature is present, partially implemented, or missing',
            },
            confidence: {
              type: 'number',
              description: 'Confidence score 0-100',
            },
            evidence: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of evidence strings explaining the detection',
            },
            gaps: {
              type: 'array',
              items: { type: 'string' },
              description: 'For partial: what exactly is missing',
            },
          },
          required: ['status', 'confidence', 'evidence'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: 'report_detection' },
    messages: [
      {
        role: 'user',
        content: `Analyze whether "${featureName}" is properly implemented in this repository.

Feature description: ${featureDescription}

Repository context:
${repoContext}`,
      },
    ],
  })

  const toolUse = response.content.find((b) => b.type === 'tool_use')
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('Claude did not return a tool use block for detection')
  }

  return toolUse.input as DetectionToolInput
}

/**
 * Use Claude to generate implementation code for a feature.
 * Streams the response and emits AgentEvents for real-time feedback.
 */
export async function claudeImplement(
  featureName: string,
  featureDescription: string,
  repoContext: string,
  onEvent: (event: AgentEvent) => void
): Promise<ImplementationToolInput> {
  const anthropic = getAnthropicClient()

  onEvent({ type: 'implement_start', message: `Generating ${featureName} implementation...` })

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8096,
    system: [
      {
        type: 'text',
        text: IMPLEMENTATION_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [
      {
        name: 'implement_feature',
        description: 'Return the complete implementation for a feature',
        input_schema: {
          type: 'object' as const,
          properties: {
            files: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  path: { type: 'string', description: 'File path relative to repo root' },
                  operation: {
                    type: 'string',
                    enum: ['create', 'modify', 'append'],
                    description: 'What to do with the file',
                  },
                  content: { type: 'string', description: 'Complete file content' },
                  description: { type: 'string', description: 'Human-readable description of this change' },
                },
                required: ['path', 'operation', 'content', 'description'],
              },
            },
            envVars: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  description: { type: 'string' },
                  example: { type: 'string' },
                  required: { type: 'boolean' },
                },
                required: ['key', 'description', 'example', 'required'],
              },
            },
            summary: { type: 'string', description: 'Brief summary of what was implemented' },
          },
          required: ['files', 'envVars', 'summary'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: 'implement_feature' },
    messages: [
      {
        role: 'user',
        content: `Implement "${featureName}" for this repository.

Feature description: ${featureDescription}

Repository context (stack, existing files, key file contents):
${repoContext}

Generate complete, working code. Match the existing code style, framework, and TypeScript patterns.`,
      },
    ],
  })

  const toolUse = response.content.find((b) => b.type === 'tool_use')
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('Claude did not return a tool use block for implementation')
  }

  const result = toolUse.input as ImplementationToolInput

  // Emit events for each file generated
  for (const file of result.files) {
    onEvent({
      type: 'implement_file',
      message: `${file.operation === 'create' ? 'Creating' : 'Modifying'} ${file.path}`,
      data: { path: file.path, operation: file.operation },
    })
  }

  onEvent({
    type: 'implement_complete',
    message: `Done. ${result.files.length} file${result.files.length === 1 ? '' : 's'} ready to review.`,
    data: { fileCount: result.files.length, envVarCount: result.envVars.length },
  })

  return result
}

/**
 * Build a compact repo context string for Claude prompts.
 * Includes stack summary + key file contents (truncated to fit context).
 */
export function buildRepoContextString(ctx: {
  owner: string
  repo: string
  stack: {
    framework: string
    language: string
    database: string
    auth: string
    css: string
    hasTypeScript: boolean
    packageManager: string
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
  }
  keyFiles: Record<string, string>
  fileTree: Array<{ path: string; type: string }>
}): string {
  const topDeps = [
    ...Object.keys(ctx.stack.dependencies).slice(0, 30),
    ...Object.keys(ctx.stack.devDependencies).slice(0, 20),
  ].join(', ')

  const fileList = ctx.fileTree
    .filter((f) => f.type === 'blob')
    .map((f) => f.path)
    .slice(0, 150)
    .join('\n')

  const keyFilesStr = Object.entries(ctx.keyFiles)
    .map(([path, content]) => {
      const truncated = content.length > 3000 ? content.slice(0, 3000) + '\n... (truncated)' : content
      return `--- ${path} ---\n${truncated}`
    })
    .join('\n\n')

  return `Repository: ${ctx.owner}/${ctx.repo}
Framework: ${ctx.stack.framework}
Language: ${ctx.stack.language} (TypeScript: ${ctx.stack.hasTypeScript})
Database: ${ctx.stack.database}
Auth: ${ctx.stack.auth}
CSS: ${ctx.stack.css}
Package manager: ${ctx.stack.packageManager}

Dependencies (sample): ${topDeps}

File tree (first 150 files):
${fileList}

Key file contents:
${keyFilesStr}`
}
