'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { FileChange } from '@/features/types'

interface FeatureDetailProps {
  params: { repoId: string; featureId: string }
}

export default function FeatureDetailPage({ params }: FeatureDetailProps) {
  const [logs, setLogs] = useState<string[]>([])
  const [fileChanges, setFileChanges] = useState<FileChange[]>([])
  const [implementationId, setImplementationId] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [prResult, setPrResult] = useState<{ prUrl: string; prNumber: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<number>(0)
  const logsEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const generateCode = async () => {
    setIsGenerating(true)
    setLogs([])
    setFileChanges([])
    setImplementationId(null)
    setError(null)
    setPrResult(null)

    const es = new EventSource(
      `/api/implement/${params.featureId}?repoId=${params.repoId}`
    )

    es.onmessage = (event) => {
      const data = JSON.parse(event.data)
      setLogs((prev) => [...prev, data.message])

      if (data.type === 'implement_complete' && data.data) {
        setFileChanges(data.data.fileChanges ?? [])
        setImplementationId(data.data.implementationId ?? null)
        setIsGenerating(false)
        es.close()
      }

      if (data.type === 'error') {
        setError(data.message)
        setIsGenerating(false)
        es.close()
      }
    }

    es.onerror = () => {
      setError('Connection lost.')
      setIsGenerating(false)
      es.close()
    }
  }

  const openPR = async () => {
    if (!implementationId) return
    setIsSubmitting(true)
    setError(null)

    try {
      const res = await fetch(`/api/implement/${params.featureId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoId: params.repoId,
          implementationId,
          fileChanges,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error ?? 'PR creation failed')
      }

      const data = await res.json()
      setPrResult({ prUrl: data.prUrl, prNumber: data.prNumber })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  const updateFileContent = (index: number, newContent: string) => {
    setFileChanges((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], content: newContent }
      return next
    })
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-700 px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={`/dashboard/${params.repoId}`}
              className="text-slate-400 hover:text-white"
            >
              ← Analysis
            </Link>
            <span className="text-slate-600">/</span>
            <span className="font-semibold capitalize">{params.featureId.replace(/-/g, ' ')}</span>
          </div>
          {fileChanges.length > 0 && !prResult && (
            <button
              onClick={openPR}
              disabled={isSubmitting}
              className="rounded-lg bg-green-600 px-5 py-2.5 font-semibold text-white transition hover:bg-green-500 disabled:opacity-50"
            >
              {isSubmitting ? 'Creating PR...' : 'Open PR on GitHub'}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {prResult ? (
          <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-8 text-center">
            <div className="mb-4 text-4xl">🎉</div>
            <h2 className="mb-2 text-xl font-bold">PR #{prResult.prNumber} opened!</h2>
            <p className="mb-6 text-slate-400">
              Review the changes and merge when you are ready.
            </p>
            <a
              href={prResult.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-green-600 px-6 py-3 font-semibold text-white transition hover:bg-green-500"
            >
              View PR on GitHub →
            </a>
          </div>
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold capitalize">
                  Implement: {params.featureId.replace(/-/g, ' ')}
                </h1>
                <p className="mt-1 text-slate-400">
                  Generate code tailored to your repo, review the diff, then open a PR
                </p>
              </div>
              {fileChanges.length === 0 && (
                <button
                  onClick={generateCode}
                  disabled={isGenerating}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
                >
                  {isGenerating ? 'Generating...' : 'Generate Code'}
                </button>
              )}
            </div>

            {/* Terminal output */}
            {logs.length > 0 && (
              <div className="mb-6 rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-sm">
                <div className="max-h-48 overflow-y-auto">
                  {logs.map((log, i) => (
                    <div key={i} className="text-green-400">
                      {'> '}{log}
                    </div>
                  ))}
                  {isGenerating && <div className="animate-pulse text-slate-500">_ </div>}
                  <div ref={logsEndRef} />
                </div>
              </div>
            )}

            {error && (
              <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-400">
                {error}
              </div>
            )}

            {/* Diff viewer */}
            {fileChanges.length > 0 && (
              <div className="rounded-xl border border-slate-700 bg-slate-800">
                {/* File tabs */}
                <div className="flex overflow-x-auto border-b border-slate-700">
                  {fileChanges.map((fc, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedFile(i)}
                      className={`flex-shrink-0 px-4 py-3 text-sm font-mono transition ${
                        selectedFile === i
                          ? 'border-b-2 border-blue-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span
                        className={`mr-2 text-xs ${
                          fc.operation === 'create'
                            ? 'text-green-400'
                            : 'text-yellow-400'
                        }`}
                      >
                        {fc.operation === 'create' ? '+' : '~'}
                      </span>
                      {fc.path.split('/').pop()}
                    </button>
                  ))}
                </div>

                {/* File path */}
                <div className="border-b border-slate-700 bg-slate-900 px-4 py-2 font-mono text-xs text-slate-400">
                  {fileChanges[selectedFile]?.path}
                </div>

                {/* Editable content */}
                <textarea
                  value={fileChanges[selectedFile]?.content ?? ''}
                  onChange={(e) => updateFileContent(selectedFile, e.target.value)}
                  className="h-96 w-full resize-none bg-slate-950 p-4 font-mono text-sm text-green-300 focus:outline-none"
                  spellCheck={false}
                />

                {/* Description + env vars */}
                <div className="border-t border-slate-700 p-4">
                  <p className="text-sm text-slate-400">
                    {fileChanges[selectedFile]?.description}
                  </p>
                  {(fileChanges[selectedFile]?.envVars ?? []).length > 0 && (
                    <div className="mt-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Required env vars
                      </p>
                      <div className="space-y-1">
                        {fileChanges[selectedFile].envVars!.map((v) => (
                          <div key={v.key} className="font-mono text-xs">
                            <span className="text-yellow-400">{v.key}</span>
                            <span className="text-slate-500"> — {v.description}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
