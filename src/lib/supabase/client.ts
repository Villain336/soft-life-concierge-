import { createClient } from '@supabase/supabase-js'
import type { RepoRow, AnalysisRow, ImplementationRow } from '@/features/types'

// Server-side client with service role key (full access, no RLS)
export function getServiceSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// Client-side / user-scoped client (respects RLS)
export function getSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

// ─── Repo operations ──────────────────────────────────────────────────────────

export async function upsertRepo(
  userId: string,
  owner: string,
  repo: string,
  installationId: number | null
): Promise<RepoRow> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('repos')
    .upsert(
      { user_id: userId, github_owner: owner, github_repo: repo, installation_id: installationId },
      { onConflict: 'user_id,github_owner,github_repo' }
    )
    .select()
    .single()

  if (error) throw error
  return data
}

export async function getReposByUser(userId: string): Promise<RepoRow[]> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('repos')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data ?? []
}

export async function getRepoById(repoId: string): Promise<RepoRow | null> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase.from('repos').select('*').eq('id', repoId).single()
  if (error && error.code !== 'PGRST116') throw error
  return data
}

export async function updateRepoScore(repoId: string, score: number): Promise<void> {
  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('repos')
    .update({ score, last_analyzed_at: new Date().toISOString() })
    .eq('id', repoId)
  if (error) throw error
}

// ─── Analysis operations ──────────────────────────────────────────────────────

export async function createAnalysis(
  repoId: string,
  detectedStack: object,
  featureResults: object,
  score: number
): Promise<AnalysisRow> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('analyses')
    .insert({ repo_id: repoId, detected_stack: detectedStack, feature_results: featureResults, score })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function getLatestAnalysis(repoId: string): Promise<AnalysisRow | null> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('analyses')
    .select('*')
    .eq('repo_id', repoId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (error && error.code !== 'PGRST116') throw error
  return data
}

// ─── Implementation operations ────────────────────────────────────────────────

export async function createImplementation(
  repoId: string,
  featureId: string
): Promise<ImplementationRow> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('implementations')
    .insert({ repo_id: repoId, feature_id: featureId, status: 'pending' })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateImplementationStatus(
  id: string,
  status: ImplementationRow['status'],
  updates?: Partial<Pick<ImplementationRow, 'file_changes' | 'pr_number' | 'pr_url'>>
): Promise<void> {
  const supabase = getServiceSupabase()
  const { error } = await supabase
    .from('implementations')
    .update({ status, ...updates })
    .eq('id', id)
  if (error) throw error
}

export async function getImplementation(id: string): Promise<ImplementationRow | null> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('implementations')
    .select('*')
    .eq('id', id)
    .single()
  if (error && error.code !== 'PGRST116') throw error
  return data
}

export async function getImplementationsByRepo(repoId: string): Promise<ImplementationRow[]> {
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('implementations')
    .select('*')
    .eq('repo_id', repoId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}
