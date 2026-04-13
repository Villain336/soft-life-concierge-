import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-6 text-white">
      <div className="max-w-3xl text-center">
        <div className="mb-6 inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-4 py-1.5 text-sm text-blue-300">
          AI-powered production readiness
        </div>

        <h1 className="mb-6 text-5xl font-bold leading-tight tracking-tight md:text-6xl">
          Cursor writes your features.{' '}
          <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
            We ship the 50 things investors actually check.
          </span>
        </h1>

        <p className="mb-10 text-lg text-slate-300 md:text-xl">
          Connect your GitHub repo. ProdReady scans for missing production-essential features —
          error tracking, rate limiting, privacy policy, CI/CD, and 46 more — then opens PRs
          with real, working code.
        </p>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
          <Link
            href="/login"
            className="rounded-lg bg-blue-600 px-8 py-3 text-lg font-semibold text-white shadow-lg transition hover:bg-blue-500"
          >
            Connect GitHub Repo
          </Link>
          <Link
            href="#how-it-works"
            className="rounded-lg border border-slate-600 px-8 py-3 text-lg font-semibold text-slate-300 transition hover:border-slate-400 hover:text-white"
          >
            See How It Works
          </Link>
        </div>

        <div className="mt-16 grid gap-6 text-left sm:grid-cols-3">
          {[
            {
              icon: '🔍',
              title: 'Scan',
              desc: 'AI reads your entire repo and detects 50 production-essential features across security, legal, observability, billing, and more.',
            },
            {
              icon: '⚡',
              title: 'Implement',
              desc: 'One click generates idiomatic code for your exact stack — Next.js, TypeScript, Supabase, whatever you use.',
            },
            {
              icon: '🚀',
              title: 'PR',
              desc: 'Review the diff, edit inline, then open a GitHub PR. Merge it and your score goes up.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-700/50 bg-slate-800/30 p-6 backdrop-blur"
            >
              <div className="mb-3 text-3xl">{item.icon}</div>
              <h3 className="mb-2 text-lg font-semibold">{item.title}</h3>
              <p className="text-sm text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
