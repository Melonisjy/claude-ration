import { loadConfig } from './config.js'
import { loadState } from './state.js'
import { refreshUsage } from './usage.js'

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

function formatReset(seconds: number): string {
  if (!seconds || seconds <= 0) return 'soon'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function render(config: ReturnType<typeof loadConfig>, dailyPct: number, weeklyPct: number, resetSecs: number): string {
  const dailyStr = colorize(
    `daily ${dailyPct.toFixed(0)}% ${bar(dailyPct)} /${config.daily.stop}%`,
    dailyPct, config.daily.warn, config.daily.stop
  )
  const weeklyStr = colorize(
    `weekly ${weeklyPct.toFixed(0)}% ${bar(weeklyPct)} /${config.weekly.stop}%`,
    weeklyPct, config.weekly.warn, config.weekly.stop
  )
  return `${dailyStr}  ${weeklyStr}  reset ${formatReset(resetSecs)}\n`
}

async function main() {
  const config = loadConfig()
  const cached = loadState()

  // 1. render immediately from cache — doesn't wait on the network, so it always renders even if killed
  process.stdout.write(render(config, cached.daily_pct, cached.weekly_pct, cached.reset_in_seconds))

  // 2. fetch in the background and update state for the next render (output is already done)
  // ponytail: only updates while the process is alive. If Claude Code kills it mid-fetch, that round is
  // just skipped and the next invocation catches up — no separate daemon needed
  await refreshUsage()
}

export { main }
