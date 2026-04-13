'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { DetectionResult } from '@/features/types'

interface FeatureResult {
  featureId: string
  featureName: string
  category: string
  result: DetectionResult
}

interface AnalysisPageProps {
  params: { repoId: string }
}

const STATUS_COLORS = {
  present: 'bg-green-500/20 text-green-400 border-green-500/30',
  partial: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  missing: 'bg-red-500/20 text-red-400 border-red-500/30',
}

const STATUS_ICONS = {
  present: '✓',
  partial: '~',
  missing: '✗',
}

export default function RepoAnalysisPage({ params }: AnalysisPageProps) {
  const [logs, setLogs] = useState<string[]>([])
  const [features, setFeatures] = useState<FeatureResult[]>([])
  const [score, setScore] = useState<{ score: number; total: number } | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const logsEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const runAnalysis = async () => {
    setIsRunning(true)
    setLogs([])
    setFeatures([])
    setScore(null)
    setError(null)

    const es = new EventSource(`/api/analyze/${params.repoId}`)

    es.onmessage = (event) => {
      const data = JSON.parse(event.data)
      setLogs((prev) => [...prev, data.message])

      if (data.type === 'detect_result' && data.data) {
        setFeatures((prev) => [
          ...prev,
          {
            featureId: data.data.featureId,
            featureName: data.data.featureName,
            category: data.data.category,
            result: data.data.result,
          },
        ])
      }

      if (data.type === 'scan_complete' && data.data?.score !== undefined) {
        setScore({ score: data.data.score, total: data.data.total })
        setIsRunning(false)
        es.close()
      }

      if (data.type === 'error') {
        setError(data.message)
        setIsRunning(false)
        es.close()
      }
    }

    es.onerror = () => {
      setError('Connection lost. Please try again.')
      setIsRunning(false)
      es.close()
    }
  }

  const categories = [...new Set(features.map((f) => f.category))].sort()

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-700 px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="text-slate-400 hover:text-white">
              ← Dashboard
            </Link>
            <span className="text-slate-600">/</span>
            <span className="font-semibold">Analysis</span>
          </div>
          {score && (
            <div className="rounded-full bg-blue-600/20 px-4 py-1.5 text-sm font-bold text-blue-300">
              Score: {score.score}/{score.total}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Production Readiness Scan</h1>
            <p className="mt-1 text-slate-400">
              Scanning for 50 production-essential features
            </p>
          </div>
          <button
            onClick={runAnalysis}
            disabled={isRunning}
            className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            {isRunning ? 'Scanning...' : score ? 'Re-scan' : 'Run Scan'}
          </button>
        </div>

        {/* Terminal output */}
        {(logs.length > 0 || isRunning) && (
          <div className="mb-8 rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-sm">
            <div className="mb-2 flex items-center gap-2 text-slate-500">
              <span className="h-3 w-3 rounded-full bg-red-500" />
              <span className="h-3 w-3 rounded-full bg-yellow-500" />
              <span className="h-3 w-3 rounded-full bg-green-500" />
              <span className="ml-2">prodready-agent</span>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {logs.map((log, i) => (
                <div key={i} className="text-green-400">
                  {'> '}{log}
                </div>
              ))}
              {isRunning && (
                <div className="mt-1 animate-pulse text-slate-500">_ </div>
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-400">
            {error}
          </div>
        )}

        {/* Feature grid by category */}
        {features.length > 0 && (
          <div className="space-y-8">
            {categories.map((category) => (
              <section key={category}>
                <h2 className="mb-3 text-lg font-semibold capitalize text-slate-300">
                  {category}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {features
                    .filter((f) => f.category === category)
                    .map((f) => (
                      <div
                        key={f.featureId}
                        className={`rounded-lg border p-4 ${STATUS_COLORS[f.result.status]}`}
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-medium text-white">{f.featureName}</span>
                          <span className="text-lg font-bold">
                            {STATUS_ICONS[f.result.status]}
                          </span>
                        </div>
                        <p className="mb-3 text-xs capitalize opacity-80">
                          {f.result.status} · {f.result.confidence}% confidence
                        </p>
                        {f.result.status !== 'present' && (
                          <Link
                            href={`/dashboard/${params.repoId}/features/${f.featureId}`}
                            className="inline-block rounded bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-blue-500"
                          >
                            Implement →
                          </Link>
                        )}
                      </div>
                    ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {!isRunning && features.length === 0 && !error && (
          <div className="rounded-xl border border-slate-700 bg-slate-800 p-12 text-center">
            <div className="mb-4 text-4xl">🔍</div>
            <h3 className="mb-2 text-lg font-semibold">Ready to scan</h3>
            <p className="text-slate-400">
              Click "Run Scan" to analyze your repository for production readiness
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
