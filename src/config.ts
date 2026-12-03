import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'

export interface GuardianConfig {
  daily: { warn: number; stop: number }
  weekly: { warn: number; stop: number }
  graceful: boolean
}

export const DEFAULT_CONFIG: GuardianConfig = {
  daily:  { warn: 60, stop: 70 },
  weekly: { warn: 70, stop: 80 },
  graceful: true,
}

export function getConfigDir(): string {
  return join(homedir(), '.claude', 'ration')
}

export function getConfigPath(): string {
  return join(getConfigDir(), 'config.json')
}

export function loadConfig(): GuardianConfig {
  const path = getConfigPath()
  if (!existsSync(path)) return DEFAULT_CONFIG
  try {
    const raw = JSON.parse(readFileSync(path, 'utf-8'))
    // merge per section so a hand-edited file with only { "daily": { "stop": 75 } } keeps daily.warn
    return {
      daily:  { ...DEFAULT_CONFIG.daily,  ...raw.daily },
      weekly: { ...DEFAULT_CONFIG.weekly, ...raw.weekly },
      graceful: typeof raw.graceful === 'boolean' ? raw.graceful : DEFAULT_CONFIG.graceful,
    }
  } catch {
    return DEFAULT_CONFIG
  }
}

export function saveConfig(config: GuardianConfig): void {
  const dir = getConfigDir()
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(getConfigPath(), JSON.stringify(config, null, 2))
}

// Applies `config set <key> <value>`. Returns the new config plus warnings, or an error message.
export function applySetting(config: GuardianConfig, key: string, value: string):
  { config: GuardianConfig; warnings: string[] } | { error: string } {
  if (key === 'graceful') {
    if (value !== 'true' && value !== 'false') return { error: 'graceful must be true or false.' }
    return { config: { ...config, graceful: value === 'true' }, warnings: [] }
  }

  const m = /^(daily|weekly)\.(warn|stop)$/.exec(key)
  if (!m) return { error: `Unknown key: ${key}. Use daily.warn, daily.stop, weekly.warn, weekly.stop or graceful.` }
  const n = Number(value)
  if (value.trim() === '' || !Number.isFinite(n) || n < 0 || n > 100) return { error: 'Value must be a number from 0 to 100.' }

  const section = m[1] as 'daily' | 'weekly'
  const next = { ...config, [section]: { ...config[section], [m[2]]: n } }
  const warnings = next[section].warn > next[section].stop
    ? [`${section}.warn (${next[section].warn}) is above ${section}.stop (${next[section].stop}): the yellow warning will never show.`]
    : []
  return { config: next, warnings }
}

// Parses `override [minutes|off]`. null = turn the override off.
export function parseOverride(arg: string | undefined): { minutes: number | null } | { error: string } {
  if (arg === undefined) return { minutes: 60 }
  if (arg === 'off') return { minutes: null }
  const n = Number(arg)
  if (!Number.isInteger(n) || n < 1 || n > 1440) return { error: 'Usage: override [minutes 1-1440 | off]' }
  return { minutes: n }
}
