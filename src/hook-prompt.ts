import { loadConfig } from './config.js'
import { saveState, isOverrideActive, isDataStale, blockedBy, describeBlock, formatDuration, OVERRIDE_CMD } from './state.js'
import { loadFreshState } from './usage.js'

const STALE_WARN_EVERY_MS = 60 * 60_000

// UserPromptSubmit Hook — blocks before a new task starts
async function main() {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk

  // our own slash commands (/ration-override etc., or /ration:override etc. from the plugin) must work while blocked
  try {
    if (/^\s*\/ration[-:]/.test(JSON.parse(raw).prompt ?? '')) process.exit(0)
  } catch {}

  const config = loadConfig()
  const state  = await loadFreshState()

  // pass through while an override is active
  if (isOverrideActive(state)) process.exit(0)

  const block = blockedBy(config, state)
  if (block) {
    // exit 2 = UserPromptSubmit block signal; stderr is shown to the user
    process.stderr.write(
      `\n🛡️  claude-ration: ${describeBlock(block)}.\n` +
      `New prompts are blocked. To continue anyway: ${OVERRIDE_CMD} [minutes]\n\n`
    )
    process.exit(2)
  }

  // usage could not be fetched for a while: limits silently stop working, so say so (at most once an hour)
  const now = Date.now()
  if (isDataStale(state, now) && now - new Date(state.stale_warned_at ?? 0).getTime() > STALE_WARN_EVERY_MS) {
    saveState({ ...state, stale_warned_at: new Date(now).toISOString() })
    const age = state.updated_at === new Date(0).toISOString()
      ? 'has never been fetched'
      : `is ${formatDuration(Math.floor((now - new Date(state.updated_at).getTime()) / 1000))} old`
    process.stdout.write(JSON.stringify({
      systemMessage: `⚠️ claude-ration: usage data ${age}, so limits may not apply. Run \`claude-ration status\` for details.`,
    }))
  }
  process.exit(0)
}

export { main }
