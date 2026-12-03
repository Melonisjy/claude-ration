import { test, expect } from 'vitest'
import { DEFAULT_CONFIG, applySetting, parseOverride } from './config.js'
import { blockedBy, describeBlock, formatDuration, isDataStale, secondsUntil, GuardianState } from './state.js'
import { render } from './statusline.js'

const NOW = Date.parse('2026-12-03T10:00:00Z')
const iso = (offsetSec: number) => new Date(NOW + offsetSec * 1000).toISOString()

const state = (over: Partial<GuardianState> = {}): GuardianState => ({
  daily_pct: 10, weekly_pct: 10,
  daily_resets_at: iso(2 * 3600), weekly_resets_at: iso(3 * 86400),
  override_until: null, updated_at: iso(-30), checked_at: iso(-30),
  graceful_grace_used: false, stale_warned_at: null,
  ...over,
})

test('reset time counts down from the stored timestamp', () => {
  expect(secondsUntil(iso(90), NOW)).toBe(90)
  expect(secondsUntil(iso(-5), NOW)).toBe(0)
  expect(secondsUntil(null, NOW)).toBe(0)
  expect(formatDuration(2 * 3600 + 13 * 60)).toBe('2h 13m')
  expect(formatDuration(3 * 86400 + 4 * 3600)).toBe('3d 4h')
  expect(formatDuration(20)).toBe('1m')
  expect(formatDuration(0)).toBe('soon')
})

test('blockedBy reports the window that is over, with its own reset; weekly wins when both are', () => {
  expect(blockedBy(DEFAULT_CONFIG, state(), NOW)).toBeNull()

  const daily = blockedBy(DEFAULT_CONFIG, state({ daily_pct: 75 }), NOW)!
  expect(daily.window).toBe('daily')
  expect(describeBlock(daily, NOW)).toContain('resets in 2h 0m')

  const weekly = blockedBy(DEFAULT_CONFIG, state({ daily_pct: 75, weekly_pct: 85 }), NOW)!
  expect(weekly.window).toBe('weekly')
  expect(describeBlock(weekly, NOW)).toContain('resets in 3d 0h')

  // reset time already passed → cached % is from before the reset, don't block on it
  expect(blockedBy(DEFAULT_CONFIG, state({ daily_pct: 75, daily_resets_at: iso(-60) }), NOW)).toBeNull()

  // no 5-hour limit on the account → never blocks on it
  expect(blockedBy(DEFAULT_CONFIG, state({ daily_pct: null }), NOW)).toBeNull()
})

test('stale data is flagged instead of shown as current', () => {
  expect(isDataStale(state(), NOW)).toBe(false)
  expect(isDataStale(state({ updated_at: iso(-11 * 60) }), NOW)).toBe(true)
  expect(render(DEFAULT_CONFIG, state({ updated_at: iso(-11 * 60) }), NOW)).toContain('usage ? (stale)')
  expect(render(DEFAULT_CONFIG, state({ updated_at: new Date(0).toISOString() }), NOW)).toContain('not fetched yet')
  expect(render(DEFAULT_CONFIG, state({ daily_pct: null }), NOW)).toContain('daily n/a')
})

test('config set validates keys and values', () => {
  expect(applySetting(DEFAULT_CONFIG, 'graceful', '0')).toHaveProperty('error')
  expect(applySetting(DEFAULT_CONFIG, 'graceful', 'false')).toMatchObject({ config: { graceful: false } })
  expect(applySetting(DEFAULT_CONFIG, 'daily.stop', 'abc')).toHaveProperty('error')
  expect(applySetting(DEFAULT_CONFIG, 'daily.stop', '101')).toHaveProperty('error')
  expect(applySetting(DEFAULT_CONFIG, 'daily', '50')).toHaveProperty('error')
  expect(applySetting(DEFAULT_CONFIG, 'daily.stop', '75')).toMatchObject({ config: { daily: { warn: 60, stop: 75 } }, warnings: [] })
  const r = applySetting(DEFAULT_CONFIG, 'daily.warn', '90')
  expect('warnings' in r && r.warnings.length).toBe(1)
})

test('override parsing', () => {
  expect(parseOverride(undefined)).toEqual({ minutes: 60 })
  expect(parseOverride('30')).toEqual({ minutes: 30 })
  expect(parseOverride('off')).toEqual({ minutes: null })
  expect(parseOverride('abc')).toHaveProperty('error')
  expect(parseOverride('-5')).toHaveProperty('error')
  expect(parseOverride('1.5')).toHaveProperty('error')
})
