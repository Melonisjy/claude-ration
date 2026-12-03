import { loadConfig } from './config.js'
import { saveState, isOverrideActive, blockedBy, describeBlock, OVERRIDE_CMD } from './state.js'
import { loadFreshState } from './usage.js'

// PreToolUse Hook — blocks on every tool call while over the limit
async function main() {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk

  const config = loadConfig()
  const state  = await loadFreshState()

  if (isOverrideActive(state)) process.exit(0)

  const block = blockedBy(config, state)
  if (!block) {
    // back under the limit — reset the grace flag so the next time it's exceeded gets a fresh grace call
    if (state.graceful_grace_used) saveState({ ...state, graceful_grace_used: false })
    process.exit(0)
  }

  const reason = describeBlock(block)

  if (config.graceful && !state.graceful_grace_used) {
    // graceful: let this one call through, and tell Claude (via additionalContext — stderr never reaches it) to wrap up
    saveState({ ...state, graceful_grace_used: true })
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
        additionalContext:
          `[claude-ration] ${reason}. This tool call was allowed, but every further tool call will be blocked. ` +
          `Do not start new work. Leave files in a consistent state, then summarize what is done and what remains, and stop.`,
      },
    }))
    process.exit(0)
  }

  // hard stop, or the graceful grace call was already used: block immediately
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason:
        `[claude-ration] ${reason}. Tool calls are blocked. ` +
        `Summarize what is done and what remains for the user, then stop. The user can run ${OVERRIDE_CMD} to continue.`,
    },
  }))
  process.exit(0)
}

export { main }
