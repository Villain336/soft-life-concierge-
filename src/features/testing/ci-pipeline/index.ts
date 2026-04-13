import type { FeatureModule, RepoContext, DetectionResult, FileChange, TestFile } from '@/features/types'
import { fileSignal, combineSignals } from '@/lib/detection/pattern-matcher'

export const ciPipelineFeature: FeatureModule = {
  id: 'ci-pipeline',
  name: 'CI/CD Pipeline',
  category: 'testing',
  tier: 1,
  investorQuestion: '"How do you ensure that broken code never reaches production?"',
  whyItMatters:
    'A CI pipeline that runs tests on every PR catches regressions before they reach users. It\'s the engineering discipline gate that separates hobby projects from production-ready products.',

  async detect(ctx: RepoContext): Promise<DetectionResult> {
    const githubActions = fileSignal(
      ctx,
      [/\.github\/workflows\/.*\.(yml|yaml)$/],
      'GitHub Actions workflow'
    )
    const otherCI = fileSignal(
      ctx,
      [/\.circleci\/config\.yml$/, /\.travis\.yml$/, /Jenkinsfile$/, /\.gitlab-ci\.yml$/],
      'CI config file'
    )
    const hasTests = ctx.fileTree.some(
      (f) => f.type === 'blob' && /\.(test|spec)\.(ts|js|tsx|jsx)$/.test(f.path)
    )

    // Check if the workflow runs tests
    const workflowContent = Object.entries(ctx.keyFiles).find(([path]) =>
      /\.github\/workflows\//.test(path)
    )?.[1]

    const runsTests =
      workflowContent !== undefined &&
      /npm.*(test|jest|vitest)|yarn.*(test|jest|vitest)|pnpm.*(test|jest|vitest)/i.test(
        workflowContent
      )

    const ciPresent = githubActions.found || otherCI.found
    const signals = [
      githubActions.found ? githubActions : otherCI,
      { found: hasTests, evidence: hasTests ? 'Test files found in repo' : 'No test files found' },
      { found: runsTests, evidence: runsTests ? 'CI workflow runs tests' : 'CI workflow does not run tests' },
    ]

    const combined = combineSignals(signals, 2)

    return {
      ...combined,
      gaps:
        combined.status === 'partial'
          ? [
              !ciPresent ? 'No CI configuration found (.github/workflows/)' : '',
              !hasTests ? 'No test files to run in CI' : '',
              !runsTests && ciPresent ? 'CI workflow exists but does not run tests' : '',
            ].filter(Boolean)
          : combined.status === 'missing'
          ? ['No CI/CD pipeline configured']
          : undefined,
    }
  },

  async implement(ctx: RepoContext): Promise<FileChange[]> {
    const pm = ctx.stack.packageManager
    const installCmd = pm === 'bun' ? 'bun install' : pm === 'pnpm' ? 'pnpm install --frozen-lockfile' : pm === 'yarn' ? 'yarn install --frozen-lockfile' : 'npm ci'
    const testCmd = pm === 'bun' ? 'bun test' : pm === 'pnpm' ? 'pnpm test' : pm === 'yarn' ? 'yarn test' : 'npm test'
    const buildCmd = pm === 'bun' ? 'bun run build' : pm === 'pnpm' ? 'pnpm build' : pm === 'yarn' ? 'yarn build' : 'npm run build'

    return [
      {
        path: '.github/workflows/ci.yml',
        operation: 'create',
        description: 'GitHub Actions CI pipeline: install, lint, test, build on every PR',
        content: `name: CI

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  ci:
    name: Test & Build
    runs-on: ubuntu-latest
    timeout-minutes: 15

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: '${pm === 'bun' ? 'bun' : pm}'

      - name: Install dependencies
        run: ${installCmd}

      - name: Type check
        run: ${pm === 'bun' ? 'bun run' : pm} tsc --noEmit
        ${ctx.stack.hasTypeScript ? '' : '# TypeScript not detected, skip type check'}

      - name: Lint
        run: ${pm === 'bun' ? 'bun run' : pm} lint
        ${ctx.stack.hasEslint ? '' : '# ESLint not detected, skip lint'}

      - name: Test
        run: ${testCmd} --coverage --ci
        env:
          CI: true

      - name: Build
        run: ${buildCmd}
        env:
          SKIP_ENV_VALIDATION: true
`,
        envVars: [],
      },
    ]
  },

  async generateTests(_ctx: RepoContext): Promise<TestFile[]> {
    return []
  },
}
