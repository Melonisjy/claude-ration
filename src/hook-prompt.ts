import { loadConfig } from './config.js'
import { isOverrideActive } from './state.js'
import { loadFreshState } from './usage.js'

// UserPromptSubmit Hook — blocks before a new task starts
async function main() {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk

  // our own slash commands (/ration-override, /ration-status, /ration-set) must work while blocked
  try {
    if (/^\s*\/ration-/.test(JSON.parse(raw).prompt ?? '')) process.exit(0)
  } catch {}

  const config = loadConfig()
  const state  = await loadFreshState()

  // pass through while an override is active
  if (isOverrideActive(state)) process.exit(0)

  const dailyBlocked  = state.daily_pct  >= config.daily.stop
  const weeklyBlocked = state.weekly_pct >= config.weekly.stop

  if (!dailyBlocked && !weeklyBlocked) process.exit(0)

  const reason = dailyBlocked
    ? `Daily usage ${state.daily_pct.toFixed(0)}% — over limit (${config.daily.stop}%)`
    : `Weekly usage ${state.weekly_pct.toFixed(0)}% — over limit (${config.weekly.stop}%)`

  const resetMsg = state.reset_in_seconds > 0
    ? `Resets in ${Math.ceil(state.reset_in_seconds / 60)} minutes.`
    : 'Resets soon.'

  // print the block message to Claude Code
  process.stderr.write(
    `\n🛡️  claude-ration: ${reason}\n` +
    `Cannot start a new task. ${resetMsg}\n` +
    `To lift the limit: /ration-override [minutes]\n\n`
  )

  // exit 2 = UserPromptSubmit block signal
  process.exit(2)
}

export { main }
