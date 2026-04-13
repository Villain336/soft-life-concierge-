import { getInstallationOctokit } from './client'
import type {
  RepoContext,
  DetectedStack,
  RepoFile,
  Framework,
  Language,
  Database,
  AuthLib,
  CssLib,
} from '@/features/types'

const KEY_FILES = [
  'package.json',
  'requirements.txt',
  'pyproject.toml',
  'Gemfile',
  'next.config.js',
  'next.config.ts',
  'next.config.mjs',
  'vite.config.ts',
  'vite.config.js',
  '.env.example',
  '.env.sample',
  'tsconfig.json',
  '.eslintrc.json',
  '.eslintrc.js',
  '.prettierrc',
  'prettier.config.js',
  'tailwind.config.ts',
  'tailwind.config.js',
  'sentry.client.config.ts',
  'sentry.server.config.ts',
  'inngest/client.ts',
  'src/middleware.ts',
  'middleware.ts',
  'src/app/api/auth/[...nextauth]/route.ts',
  'pages/api/auth/[...nextauth].ts',
]

export async function readRepoContext(
  installationId: number,
  owner: string,
  repo: string
): Promise<RepoContext> {
  const octokit = await getInstallationOctokit(installationId)

  // Get default branch
  const { data: repoData } = await octokit.repos.get({ owner, repo })
  const defaultBranch = repoData.default_branch

  // Get full file tree recursively
  const { data: treeData } = await octokit.git.getTree({
    owner,
    repo,
    tree_sha: defaultBranch,
    recursive: '1',
  })

  const fileTree: RepoFile[] = treeData.tree.map((item) => ({
    path: item.path ?? '',
    type: item.type === 'tree' ? 'tree' : 'blob',
    size: item.size,
  }))

  // Read key files in parallel
  const keyFilePaths = KEY_FILES.filter((kf) =>
    fileTree.some((f) => f.path === kf && f.type === 'blob')
  )

  const keyFileEntries = await Promise.all(
    keyFilePaths.map(async (path) => {
      try {
        const { data } = await octokit.repos.getContent({ owner, repo, path })
        if ('content' in data && data.encoding === 'base64') {
          const content = Buffer.from(data.content, 'base64').toString('utf-8')
          return [path, content] as [string, string]
        }
        return null
      } catch {
        return null
      }
    })
  )

  const keyFiles: Record<string, string> = {}
  for (const entry of keyFileEntries) {
    if (entry) keyFiles[entry[0]] = entry[1]
  }

  const stack = detectStack(fileTree, keyFiles)

  return {
    owner,
    repo,
    defaultBranch,
    stack,
    fileTree,
    keyFiles,
  }
}

function detectStack(fileTree: RepoFile[], keyFiles: Record<string, string>): DetectedStack {
  const filePaths = fileTree.map((f) => f.path)
  const pkgJson = parsePackageJson(keyFiles['package.json'])

  const allDeps = {
    ...(pkgJson?.dependencies ?? {}),
    ...(pkgJson?.devDependencies ?? {}),
  }

  const framework = detectFramework(filePaths, allDeps)
  const language = detectLanguage(filePaths, keyFiles)
  const database = detectDatabase(allDeps, filePaths)
  const auth = detectAuth(allDeps, filePaths)
  const css = detectCss(allDeps, filePaths)
  const packageManager = detectPackageManager(filePaths)
  const hasTypeScript = Boolean(
    keyFiles['tsconfig.json'] ||
    filePaths.some((p) => p.endsWith('.ts') || p.endsWith('.tsx'))
  )
  const hasEslint = Boolean(
    keyFiles['.eslintrc.json'] ||
    keyFiles['.eslintrc.js'] ||
    filePaths.some((p) => p.includes('.eslintrc'))
  )
  const hasPrettier = Boolean(
    keyFiles['.prettierrc'] ||
    keyFiles['prettier.config.js'] ||
    filePaths.some((p) => p.includes('.prettierrc') || p.includes('prettier.config'))
  )

  return {
    framework,
    language,
    database,
    auth,
    css,
    hasTypeScript,
    hasEslint,
    hasPrettier,
    packageManager,
    dependencies: pkgJson?.dependencies ?? {},
    devDependencies: pkgJson?.devDependencies ?? {},
  }
}

function parsePackageJson(content: string | undefined): {
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
} | null {
  if (!content) return null
  try {
    const pkg = JSON.parse(content)
    return {
      dependencies: pkg.dependencies ?? {},
      devDependencies: pkg.devDependencies ?? {},
    }
  } catch {
    return null
  }
}

function detectFramework(filePaths: string[], allDeps: Record<string, string>): Framework {
  if ('next' in allDeps || filePaths.some((p) => p.startsWith('next.config'))) return 'nextjs'
  if ('express' in allDeps) return 'express'
  if ('fastapi' in allDeps || filePaths.some((p) => p.includes('main.py'))) return 'fastapi'
  if ('django' in allDeps || filePaths.some((p) => p.includes('manage.py'))) return 'django'
  if (filePaths.some((p) => p === 'Gemfile')) return 'rails'
  return 'unknown'
}

function detectLanguage(filePaths: string[], keyFiles: Record<string, string>): Language {
  if (keyFiles['tsconfig.json'] || filePaths.some((p) => p.endsWith('.ts') || p.endsWith('.tsx'))) {
    return 'typescript'
  }
  if (filePaths.some((p) => p.endsWith('.js') || p.endsWith('.jsx'))) return 'javascript'
  if (filePaths.some((p) => p.endsWith('.py'))) return 'python'
  if (filePaths.some((p) => p.endsWith('.rb'))) return 'ruby'
  return 'unknown'
}

function detectDatabase(allDeps: Record<string, string>, filePaths: string[]): Database {
  if ('@supabase/supabase-js' in allDeps) return 'supabase'
  if ('@prisma/client' in allDeps || 'prisma' in allDeps) return 'prisma'
  if ('drizzle-orm' in allDeps) return 'drizzle'
  if ('mongoose' in allDeps) return 'mongoose'
  if (filePaths.some((p) => p.includes('schema.prisma'))) return 'prisma'
  return 'none'
}

function detectAuth(allDeps: Record<string, string>, filePaths: string[]): AuthLib {
  if ('next-auth' in allDeps) return 'next-auth'
  if ('@clerk/nextjs' in allDeps || '@clerk/clerk-react' in allDeps) return 'clerk'
  if ('@auth0/nextjs-auth0' in allDeps) return 'auth0'
  if ('@supabase/auth-helpers-nextjs' in allDeps || '@supabase/ssr' in allDeps) return 'supabase-auth'
  if ('passport' in allDeps) return 'passport'
  if (
    filePaths.some(
      (p) =>
        p.includes('api/auth') ||
        p.includes('[...nextauth]')
    )
  ) {
    return 'next-auth'
  }
  return 'none'
}

function detectCss(allDeps: Record<string, string>, filePaths: string[]): CssLib {
  if ('tailwindcss' in allDeps || filePaths.some((p) => p.includes('tailwind.config'))) {
    return 'tailwind'
  }
  if ('styled-components' in allDeps) return 'styled-components'
  if ('@emotion/react' in allDeps || '@emotion/styled' in allDeps) return 'emotion'
  if (filePaths.some((p) => p.endsWith('.module.css') || p.endsWith('.module.scss'))) {
    return 'css-modules'
  }
  return 'unknown'
}

function detectPackageManager(
  filePaths: string[]
): 'npm' | 'yarn' | 'pnpm' | 'bun' {
  if (filePaths.some((p) => p === 'bun.lockb')) return 'bun'
  if (filePaths.some((p) => p === 'pnpm-lock.yaml')) return 'pnpm'
  if (filePaths.some((p) => p === 'yarn.lock')) return 'yarn'
  return 'npm'
}
