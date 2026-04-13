import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getReposByUser } from '@/lib/supabase/client'

export default async function DashboardPage() {
  const session = await getServerSession()
  if (!session?.user) redirect('/login')

  const userId = (session.user as { id?: string }).id ?? ''
  const repos = await getReposByUser(userId)

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-700 px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <h1 className="text-xl font-bold">ProdReady Agent</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-400">{session.user.email}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">Your Repositories</h2>
            <p className="mt-1 text-slate-400">
              Connect a repo to scan it for production-readiness
            </p>
          </div>
          <ConnectRepoButton />
        </div>

        {repos.length === 0 ? (
          <div className="rounded-xl border border-slate-700 bg-slate-800 p-12 text-center">
            <div className="mb-4 text-4xl">🚀</div>
            <h3 className="mb-2 text-lg font-semibold">No repos connected yet</h3>
            <p className="mb-6 text-slate-400">
              Connect your first GitHub repo to run your production readiness scan
            </p>
            <ConnectRepoButton />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {repos.map((repo) => (
              <Link
                key={repo.id}
                href={`/dashboard/${repo.id}`}
                className="rounded-xl border border-slate-700 bg-slate-800 p-6 transition hover:border-blue-500/50 hover:bg-slate-750"
              >
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <p className="text-xs text-slate-400">{repo.github_owner}</p>
                    <h3 className="font-semibold">{repo.github_repo}</h3>
                  </div>
                  {repo.score !== null && (
                    <div
                      className={`rounded-full px-3 py-1 text-sm font-bold ${
                        repo.score >= 40
                          ? 'bg-green-500/20 text-green-400'
                          : repo.score >= 20
                          ? 'bg-yellow-500/20 text-yellow-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {repo.score}/10
                    </div>
                  )}
                </div>
                {repo.last_analyzed_at ? (
                  <p className="text-xs text-slate-500">
                    Last analyzed {new Date(repo.last_analyzed_at).toLocaleDateString()}
                  </p>
                ) : (
                  <p className="text-xs text-blue-400">Click to run analysis</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

function ConnectRepoButton() {
  return (
    <Link
      href="/dashboard/connect"
      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
    >
      + Connect Repo
    </Link>
  )
}
