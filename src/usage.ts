import { homedir } from 'os'
import { join } from 'path'
import { readFileSync, existsSync } from 'fs'
import { execFileSync } from 'child_process'
import { loadState, saveState, GuardianState } from './state.js'

// hooks refetch when the cached usage is older than this, so limits work even without our statusline
const MAX_AGE_MS = 60_000

function readOAuthToken(): string | null {
  try {
    const credPath = join(homedir(), '.claude', '.credentials.json')
    // macOS keeps Claude Code credentials in the Keychain, not on disk
    // ponytail: untested on macOS here — service name is the one Claude Code uses
    const raw = existsSync(credPath)
      ? readFileSync(credPath, 'utf-8')
      : process.platform === 'darwin'
        ? execFileSync('security', ['find-generic-password', '-s', 'Claude Code-credentials', '-w'], { encoding: 'utf-8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] })
        : null
    if (!raw) return null
    return JSON.parse(raw)?.claudeAiOauth?.accessToken ?? null
  } catch {
    return null
  }
}

async function fetchUsage(token: string): Promise<{ dailyPct: number; weeklyPct: number; resetSecs: number } | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 3000) // 3s timeout

    const res = await fetch('https://api.anthropic.com/api/oauth/usage', {
      signal: controller.signal,
      headers: {
        'Authorization': `Bearer ${token}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'User-Agent': 'claude-code/2.1.193',
        'Content-Type': 'application/json',
      },
    })
    clearTimeout(timeout)
    if (!res.ok) return null
    const data = await res.json() as Record<string, unknown>

    const fiveHour = data.five_hour as { utilization?: number; resets_at?: string } | null
    const sevenDay = data.seven_day as { utilization?: number; resets_at?: string } | null

    const dailyPct  = fiveHour?.utilization ?? 0
    const weeklyPct = sevenDay?.utilization ?? 0
    const resetsAt  = fiveHour?.resets_at ?? null
    const resetSecs = resetsAt
      ? Math.max(0, Math.floor((new Date(resetsAt).getTime() - Date.now()) / 1000))
      : 0

    return { dailyPct, weeklyPct, resetSecs }
  } catch {
    return null
  }
}

// Fetches usage and saves it. Returns the new state, or null if the fetch failed (no token / network).
export async function refreshUsage(): Promise<GuardianState | null> {
  const token = readOAuthToken()
  if (!token) return null
  const usage = await fetchUsage(token)
  if (!usage) return null
  // re-read right before writing: hooks/override may have changed state during the fetch
  const state = {
    ...loadState(),
    daily_pct: usage.dailyPct,
    weekly_pct: usage.weeklyPct,
    reset_in_seconds: usage.resetSecs,
    updated_at: new Date().toISOString(),
  }
  saveState(state)
  return state
}

export function isStale(state: GuardianState): boolean {
  return Date.now() - new Date(state.updated_at).getTime() > MAX_AGE_MS
}

// Cached state, refreshed first if older than MAX_AGE_MS. Falls back to the cache on fetch failure.
export async function loadFreshState(): Promise<GuardianState> {
  const state = loadState()
  if (!isStale(state)) return state
  const fresh = await refreshUsage()
  if (fresh) return fresh
  // fetch failed (offline / no OAuth token): back off for MAX_AGE_MS instead of paying the 3s timeout on every tool call
  saveState({ ...loadState(), updated_at: new Date().toISOString() })
  return state
}
