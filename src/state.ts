import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'fs'
import { join } from 'path'
import { getConfigDir, GuardianConfig } from './config.js'

export interface GuardianState {
  daily_pct: number | null          // null = account has no 5-hour limit
  weekly_pct: number | null
  daily_resets_at: string | null
  weekly_resets_at: string | null
  override_until: string | null
  updated_at: string                // last successful usage fetch
  checked_at: string                // last fetch attempt (success or not) — throttles refetching
  graceful_grace_used: boolean
  stale_warned_at: string | null    // last time the prompt hook warned about stale data
}

const EPOCH = new Date(0).toISOString()  // never fetched → stale

const EMPTY_STATE: GuardianState = {
  daily_pct: null,
  weekly_pct: null,
  daily_resets_at: null,
  weekly_resets_at: null,
  override_until: null,
  updated_at: EPOCH,
  checked_at: EPOCH,
  graceful_grace_used: false,
  stale_warned_at: null,
}

// usage older than this is shown as stale and limits may not apply
export const STALE_AFTER_MS = 10 * 60_000

function getStatePath(): string {
  return join(getConfigDir(), 'state.json')
}

export function loadState(): GuardianState {
  const path = getStatePath()
  if (!existsSync(path)) return EMPTY_STATE
  try {
    return { ...EMPTY_STATE, ...JSON.parse(readFileSync(path, 'utf-8')) }
  } catch {
    return EMPTY_STATE
  }
}

// Write-then-rename so a hook running in parallel (parallel tool calls) never reads a half-written file —
// a failed parse falls back to EMPTY_STATE and would drop override_until / graceful_grace_used on the next save.
export function saveState(state: GuardianState): void {
  const dir = getConfigDir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const path = getStatePath()
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(state, null, 2))
  try {
    renameSync(tmp, path)
  } catch {
    // ponytail: Windows can refuse the rename while another process has the file open; plain write is the fallback
    writeFileSync(path, JSON.stringify(state, null, 2))
    rmSync(tmp, { force: true })
  }
}

export function isOverrideActive(state: GuardianState, now = Date.now()): boolean {
  if (!state.override_until) return false
  return new Date(state.override_until).getTime() > now
}

export function isDataStale(state: GuardianState, now = Date.now()): boolean {
  return now - new Date(state.updated_at).getTime() > STALE_AFTER_MS
}

export function secondsUntil(iso: string | null, now = Date.now()): number {
  if (!iso) return 0
  return Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000))
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return 'soon'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${Math.max(1, m)}m`
}

export interface Block {
  window: 'daily' | 'weekly'
  pct: number
  stop: number
  resetsAt: string | null
}

// Which limit is exceeded, if any. When both are, weekly wins: it is the one that resets later.
// A window whose reset time has passed is ignored: its cached percentage is from before the reset
// (matters when fetching keeps failing — otherwise you'd stay blocked forever on old numbers).
export function blockedBy(config: GuardianConfig, state: GuardianState, now = Date.now()): Block | null {
  const over = (pct: number | null, stop: number, resetsAt: string | null) =>
    pct !== null && pct >= stop && !(resetsAt && new Date(resetsAt).getTime() <= now)
  if (over(state.weekly_pct, config.weekly.stop, state.weekly_resets_at)) {
    return { window: 'weekly', pct: state.weekly_pct!, stop: config.weekly.stop, resetsAt: state.weekly_resets_at }
  }
  if (over(state.daily_pct, config.daily.stop, state.daily_resets_at)) {
    return { window: 'daily', pct: state.daily_pct!, stop: config.daily.stop, resetsAt: state.daily_resets_at }
  }
  return null
}

// Claude Code sets CLAUDE_PLUGIN_ROOT for plugin hooks; plugin commands are namespaced (/ration:override)
export const OVERRIDE_CMD = process.env.CLAUDE_PLUGIN_ROOT ? '/ration:override' : '/ration-override'

export function describeBlock(b: Block, now = Date.now()): string {
  const name = b.window === 'daily' ? '5-hour' : 'Weekly'
  return `${name} usage ${b.pct.toFixed(0)}% reached the ${b.stop}% limit (resets in ${formatDuration(secondsUntil(b.resetsAt, now))})`
}
