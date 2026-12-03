import { homedir } from 'os'
import { join } from 'path'
import { readFileSync, existsSync } from 'fs'
import { execFileSync } from 'child_process'
import { loadState, saveState, GuardianState } from './state.js'

// usage is refetched (by hooks and the status line) at most this often — more frequent calls get HTTP 429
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

type Usage = Pick<GuardianState, 'daily_pct' | 'weekly_pct' | 'daily_resets_at' | 'weekly_resets_at'>

async function fetchUsage(token: string): Promise<Usage | null> {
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

    // a window is null when the account has no such limit; a missing key means the API changed → treat as failure
    if (!('five_hour' in data) || !('seven_day' in data)) return null
    type Window = { utilization?: number; resets_at?: string } | null | undefined
    const fiveHour = data.five_hour as Window
    const sevenDay = data.seven_day as Window

    return {
      daily_pct: fiveHour?.utilization ?? null,
      weekly_pct: sevenDay?.utilization ?? null,
      daily_resets_at: fiveHour?.resets_at ?? null,
      weekly_resets_at: sevenDay?.resets_at ?? null,
    }
  } catch {
    return null
  }
}

// Fetches usage and saves it. Returns the new state, or null if the fetch failed (no token / network / API change).
export async function refreshUsage(): Promise<GuardianState | null> {
  const token = readOAuthToken()
  const usage = token ? await fetchUsage(token) : null
  const now = new Date().toISOString()
  // re-read right before writing: hooks/override may have changed state during the fetch
  const state = usage
    ? { ...loadState(), ...usage, updated_at: now, checked_at: now }
    : { ...loadState(), checked_at: now }
  saveState(state)
  return usage ? state : null
}

// Cached state, refreshed first if the last fetch attempt is older than MAX_AGE_MS.
// On failure the cache is returned and checked_at backs off, so an offline machine doesn't pay the 3s timeout on every tool call.
export async function loadFreshState(): Promise<GuardianState> {
  const state = loadState()
  if (Date.now() - new Date(state.checked_at).getTime() <= MAX_AGE_MS) return state
  // claim this round first: hooks of parallel tool calls start together, and without the claim each one fetches (→ HTTP 429)
  saveState({ ...state, checked_at: new Date().toISOString() })
  return (await refreshUsage()) ?? loadState()
}
