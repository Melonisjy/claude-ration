import { loadConfig, GuardianConfig } from './config.js'
import { loadState, GuardianState, isDataStale, isOverrideActive, secondsUntil, formatDuration } from './state.js'
import { loadFreshState } from './usage.js'

function bar(pct: number, width = 10): string {
  const clamped = Math.max(0, Math.min(100, pct))
  const filled = Math.round((clamped / 100) * width)
  const block = '\u2588'  // █
  const empty = '\u2591'  // ░
  return block.repeat(filled) + empty.repeat(width - filled)
}

function colorize(text: string, pct: number, warnAt: number, stopAt: number): string {
  if (pct >= stopAt)  return `\x1b[31m${text}\x1b[0m`
  if (pct >= warnAt)  return `\x1b[33m${text}\x1b[0m`
  return `\x1b[32m${text}\x1b[0m`
}

function windowStr(name: string, pct: number | null, warn: number, stop: number): string {
  if (pct === null) return `${name} n/a`  // account has no such limit
  return colorize(`${name} ${pct.toFixed(0)}% ${bar(pct)} /${stop}%`, pct, warn, stop)
}

export function render(config: GuardianConfig, state: GuardianState, now = Date.now()): string {
  if (isDataStale(state, now)) {
    // never show old numbers as if they were current: limits may not be applying
    return `\x1b[33mration: usage ? (${state.updated_at === new Date(0).toISOString() ? 'not fetched yet' : 'stale'})\x1b[0m\n`
  }
  // show the reset of the window that matters most right now: the higher-usage one
  const daily = state.daily_pct ?? -1, weekly = state.weekly_pct ?? -1
  const resetsAt = weekly / config.weekly.stop > daily / config.daily.stop ? state.weekly_resets_at : state.daily_resets_at
  const parts = [
    windowStr('daily', state.daily_pct, config.daily.warn, config.daily.stop),
    windowStr('weekly', state.weekly_pct, config.weekly.warn, config.weekly.stop),
    `reset ${formatDuration(secondsUntil(resetsAt, now))}`,
  ]
  if (isOverrideActive(state, now)) parts.push('\x1b[36moverride\x1b[0m')
  return parts.join('  ') + '\n'
}

async function main() {
  const config = loadConfig()
  const cached = loadState()

  // 1. render immediately from cache — doesn't wait on the network, so it always renders even if killed
  process.stdout.write(render(config, cached))

  // 2. refresh the cache for the next render (output is already done). Throttled to once a minute like the hooks:
  // the status line redraws constantly, and fetching on every redraw gets the usage endpoint rate-limited (HTTP 429)
  await loadFreshState()
}

export { main }
