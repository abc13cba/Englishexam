import { supabase } from './supabase'

export type ModuleType = 'anki' | 'arrange' | 'title' | 'vocab'

type ProgressUpdate = {
  userId: string
  passageId: string
  moduleType: ModuleType
  stateData: Record<string, unknown>
}

const pending = new Map<string, ProgressUpdate>()
let debounceTimer: number | undefined

function keyOf(update: ProgressUpdate) {
  return `${update.userId}:${update.passageId}:${update.moduleType}`
}

function localKey(userId: string) {
  return `readon-study-progress:${userId}`
}

function writeLocal(update: ProgressUpdate) {
  const stored = JSON.parse(localStorage.getItem(localKey(update.userId)) ?? '{}') as Record<string, ProgressUpdate['stateData']>
  stored[`${update.passageId}:${update.moduleType}`] = update.stateData
  localStorage.setItem(localKey(update.userId), JSON.stringify(stored))
}

export function queueStudyProgress(update: ProgressUpdate) {
  writeLocal(update)
  pending.set(keyOf(update), update)
  if (debounceTimer) window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => { void flushStudyProgress() }, 45_000)
}

export async function flushStudyProgress() {
  if (!supabase || !pending.size) return
  const batch = [...pending.values()]
  const { error } = await supabase.from('study_progress').upsert(
    batch.map((item) => ({ user_id: item.userId, passage_id: item.passageId, module_type: item.moduleType, state_data: item.stateData })),
    { onConflict: 'user_id,passage_id,module_type' },
  )
  if (error) return
  batch.forEach((item) => pending.delete(keyOf(item)))
}

export async function fetchStudyProgress(userId: string, passageId: string, moduleType: ModuleType) {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('study_progress')
    .select('state_data, updated_at')
    .eq('user_id', userId)
    .eq('passage_id', passageId)
    .eq('module_type', moduleType)
    .maybeSingle()
  if (error || !data) return null
  return { stateData: data.state_data as Record<string, unknown>, updatedAt: data.updated_at as string }
}
