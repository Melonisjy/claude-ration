import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs'
import { homedir } from 'os'
import { join, dirname } from 'path'
import { addOurs, removeOurs } from './settings.js'
import { loadConfig, saveConfig, applySetting, parseOverride } from './config.js'
import { loadState, saveState, isDataStale, isOverrideActive, secondsUntil, formatDuration, blockedBy, describeBlock } from './state.js'
import { loadFreshState } from './usage.js'
import { main as statuslineMain } from './statusline.js'
import { main as hookPromptMain } from './hook-prompt.js'
import { main as hookToolMain } from './hook-tool.js'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const pkg = require('../package.json')

// ~/.claude/settings.json is the documented user-level settings file
const HOME_SETTINGS_PATH = join(homedir(), '.claude', 'settings.json')
// where versions <= 0.2.0 installed; install/uninstall clean them so hooks don't run twice
const LEGACY_PATHS = [join(homedir(), '.claude', 'settings.local.json'), join(process.cwd(), '.claude', 'settings.local.json')]

// ponytail: calls the globally installed binary — `npx -y claude-ration@latest` hit the npm registry on every tool call
const BIN = 'claude-ration'

const OURS = {
  statusLine: { type: 'command', command: BIN + ' statusline' },
  hooks: {
    UserPromptSubmit: [{ hooks: [{ type: 'command', command: BIN + ' hook-prompt' }] }],
    PreToolUse: [{ hooks: [{ type: 'command', command: BIN + ' hook-tool' }] }],
  },
}

// Never treat an unreadable settings file as empty: writing it back would wipe the user's settings
function readJson(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {}
  const text = readFileSync(path, 'utf-8')
  if (!text.trim()) return {}
  try {
    const data = JSON.parse(text)
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  console.error(`Cannot parse ${path} (invalid JSON). Fix it and run this again — nothing was changed.`)
  process.exit(1)
}

function writeJson(path: string, data: Record<string, unknown>): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(data, null, 2))
}

function install(path: string, ours: Parameters<typeof addOurs>[1]): void {
  const { settings, statusLineSkipped } = addOurs(readJson(path), ours)
  writeJson(path, settings)
  console.log('Installed to: ' + path)
  if (statusLineSkipped) {
    console.log('  ! statusLine already set by another tool — left untouched.')
    console.log('    Limits still work (hooks fetch usage themselves); only the usage bar is not shown.')
  }
}

function cmdInstall() {
  // hooks call `claude-ration` directly, so it must be on PATH (npx runs from a throwaway cache)
  if (/[\\/]_npx[\\/]/.test(process.argv[1] ?? '')) {
    console.error('Install globally first:  npm install -g claude-ration  &&  claude-ration install')
    process.exit(1)
  }

  // validate every file before writing any, so a parse error really leaves nothing changed
  for (const path of [HOME_SETTINGS_PATH, ...LEGACY_PATHS]) readJson(path)

  // 1. user settings (first drop entries older versions left in settings.local.json)
  for (const path of LEGACY_PATHS) if (existsSync(path)) writeJson(path, removeOurs(readJson(path)))
  install(HOME_SETTINGS_PATH, OURS)

  // 2. register slash commands
  const commandsDir = join(homedir(), '.claude', 'commands')
  mkdirSync(commandsDir, { recursive: true })

  writeFileSync(join(commandsDir, 'ration-status.md'), `---
description: Show claude-ration usage and current limits
allowed-tools: Bash(claude-ration *)
---
Output of the command below. Show it to the user as-is, then stop. Do not run anything yourself.
!\`claude-ration status\`
`)

  writeFileSync(join(commandsDir, 'ration-set.md'), `---
description: Set claude-ration limit (e.g. /ration-set daily.stop 75)
argument-hint: <daily.stop|daily.warn|weekly.stop|weekly.warn|graceful> <value>
allowed-tools: Bash(claude-ration *)
---
Output of the command below. Show it to the user as-is, then stop. Do not run anything yourself.
!\`claude-ration config set $ARGUMENTS\`
`)

  writeFileSync(join(commandsDir, 'ration-override.md'), `---
description: Temporarily disable claude-ration limits (e.g. /ration-override 30)
argument-hint: [minutes|off]
allowed-tools: Bash(claude-ration *)
---
Output of the command below. Show it to the user as-is, then stop. Do not run anything yourself.
!\`claude-ration override $ARGUMENTS\`
`)

  const config = loadConfig()
  console.log('\nclaude-ration installed!')
  console.log('Restart Claude Code to apply.\n')
  console.log('Current config:')
  console.log('  Daily  - warn: ' + config.daily.warn + '% / stop: ' + config.daily.stop + '%')
  console.log('  Weekly - warn: ' + config.weekly.warn + '% / stop: ' + config.weekly.stop + '%')
  console.log('  Mode: ' + (config.graceful ? 'graceful' : 'hard stop'))
  console.log('\nSlash commands registered: /ration-status, /ration-set, /ration-override')
}

function cmdUninstall() {
  // removes only claude-ration's own entries; other hooks / statusLine / MCP servers are kept
  for (const path of [HOME_SETTINGS_PATH, ...LEGACY_PATHS]) readJson(path)  // validate all first
  for (const path of [HOME_SETTINGS_PATH, ...LEGACY_PATHS]) {
    if (!existsSync(path)) continue
    writeJson(path, removeOurs(readJson(path)))
    console.log('Cleaned: ' + path)
  }
  for (const f of ['ration-status.md', 'ration-set.md', 'ration-override.md']) {
    rmSync(join(homedir(), '.claude', 'commands', f), { force: true })
  }
  console.log('claude-ration uninstalled.')
}

async function cmdStatus() {
  const state = await loadFreshState()
  const config = loadConfig()
  const now = Date.now()
  const line = (name: string, pct: number | null, resetsAt: string | null, c: { warn: number; stop: number }) =>
    pct === null
      ? `  ${name} n/a (no such limit on this account)`
      : `  ${name} ${pct.toFixed(1)}%  (warn ${c.warn}% / stop ${c.stop}%)  resets in ${formatDuration(secondsUntil(resetsAt, now))}`

  console.log('\nclaude-ration status\n')
  console.log(line('5-hour:', state.daily_pct, state.daily_resets_at, config.daily))
  console.log(line('Weekly:', state.weekly_pct, state.weekly_resets_at, config.weekly))
  console.log('  Mode:   ' + (config.graceful ? 'graceful' : 'hard stop'))

  const block = blockedBy(config, state)
  if (isOverrideActive(state, now)) console.log('  Override active for ' + formatDuration(secondsUntil(state.override_until, now)) + ' (claude-ration override off to end it)')
  else if (block) console.log('  BLOCKED: ' + describeBlock(block, now))

  if (isDataStale(state, now)) {
    const never = state.updated_at === new Date(0).toISOString()
    console.log('\n  ! Usage data is ' + (never ? 'missing' : 'from ' + new Date(state.updated_at).toLocaleString()) + ' — limits may not apply.')
    console.log('    Possible causes: not logged in to Claude Code with a Claude subscription (API-key logins have')
    console.log('    no usage data), offline, or the usage endpoint is rate-limiting / has changed.')
  } else {
    const ago = Math.floor((now - new Date(state.updated_at).getTime()) / 1000)
    console.log('  Updated: ' + (ago < 60 ? 'just now' : formatDuration(ago) + ' ago'))
  }
  console.log()
}

function cmdConfig(args: string[]) {
  const config = loadConfig()
  if (args.length === 0) { console.log(JSON.stringify(config, null, 2)); return }
  if (args[0] !== 'set' || args.length !== 3) {
    console.error('Usage: claude-ration config set <daily.warn|daily.stop|weekly.warn|weekly.stop|graceful> <value>')
    process.exit(1)
  }
  const r = applySetting(config, args[1], args[2])
  if ('error' in r) { console.error(r.error); process.exit(1) }
  saveConfig(r.config)
  console.log(args[1] + ' = ' + args[2])
  for (const w of r.warnings) console.log('! ' + w)
}

function cmdOverride(args: string[]) {
  const r = parseOverride(args[0])
  if ('error' in r) { console.error(r.error); process.exit(1) }
  const state = loadState()
  if (r.minutes === null) {
    saveState({ ...state, override_until: null })
    console.log('Override off. Limits apply again.')
    return
  }
  saveState({ ...state, override_until: new Date(Date.now() + r.minutes * 60 * 1000).toISOString() })
  console.log('Limits disabled for ' + r.minutes + ' minutes. (claude-ration override off to end early)')
}

function printHelp() {
  console.log('\nclaude-ration v' + pkg.version + '\n')
  console.log('Usage:')
  console.log('  claude-ration install                Install')
  console.log('  claude-ration uninstall              Remove')
  console.log('  claude-ration status                 Show current usage')
  console.log('  claude-ration config                 Show config')
  console.log('  claude-ration config set <key> <val> Update config')
  console.log('  claude-ration override [min|off]     Disable limits temporarily (default 60), or end early\n')
  console.log('Config keys:')
  console.log('  daily.warn    Daily warning threshold  (default: 60)')
  console.log('  daily.stop    Daily stop threshold     (default: 70)')
  console.log('  weekly.warn   Weekly warning threshold (default: 70)')
  console.log('  weekly.stop   Weekly stop threshold    (default: 80)')
  console.log('  graceful      true | false             (default: true)')
}

const [,, cmd, ...args] = process.argv
switch (cmd) {
  case 'install':    cmdInstall(); break
  case 'uninstall':  cmdUninstall(); break
  case 'status':     await cmdStatus(); break
  case 'config':     cmdConfig(args); break
  case 'override':   cmdOverride(args); break
  case 'statusline': statuslineMain(); break
  case 'hook-prompt': hookPromptMain(); break
  case 'hook-tool':  hookToolMain(); break
  default:           printHelp()
}