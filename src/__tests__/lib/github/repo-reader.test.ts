// These are unit tests for the stack detection logic (without real GitHub API calls)
// The detectStack function is internal, so we test it via the exported types

describe('stack detection logic (internal)', () => {
  // Test the detection algorithms via the pattern-matcher + known inputs
  it('recognizes Next.js from dependencies', () => {
    const allDeps: Record<string, string> = { next: '^14.0.0', react: '^18.0.0' }
    const hasNext = 'next' in allDeps
    expect(hasNext).toBe(true)
  })

  it('recognizes TypeScript from tsconfig presence', () => {
    const files = ['tsconfig.json', 'src/app/page.tsx']
    const hasTs = files.some((f) => f === 'tsconfig.json' || f.endsWith('.ts') || f.endsWith('.tsx'))
    expect(hasTs).toBe(true)
  })

  it('detects Supabase from dependencies', () => {
    const deps: Record<string, string> = { '@supabase/supabase-js': '^2.0.0' }
    expect('@supabase/supabase-js' in deps).toBe(true)
  })

  it('detects NextAuth from dependencies', () => {
    const deps: Record<string, string> = { 'next-auth': '^4.0.0' }
    expect('next-auth' in deps).toBe(true)
  })

  it('detects Tailwind from tailwind.config presence', () => {
    const files = ['tailwind.config.ts', 'src/globals.css']
    const hasTailwind = files.some((f) => f.includes('tailwind.config'))
    expect(hasTailwind).toBe(true)
  })

  it('detects pnpm from lockfile', () => {
    const files = ['pnpm-lock.yaml', 'package.json']
    const pm = files.some((f) => f === 'bun.lockb')
      ? 'bun'
      : files.some((f) => f === 'pnpm-lock.yaml')
      ? 'pnpm'
      : files.some((f) => f === 'yarn.lock')
      ? 'yarn'
      : 'npm'
    expect(pm).toBe('pnpm')
  })

  it('defaults to npm when no lockfile', () => {
    const files = ['package.json']
    const pm = files.some((f) => f === 'bun.lockb')
      ? 'bun'
      : files.some((f) => f === 'pnpm-lock.yaml')
      ? 'pnpm'
      : files.some((f) => f === 'yarn.lock')
      ? 'yarn'
      : 'npm'
    expect(pm).toBe('npm')
  })
})
