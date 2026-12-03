import { test, expect } from 'vitest'
import { addOurs, removeOurs } from './settings.js'

const other = { hooks: [{ type: 'command', command: 'my-linter' }] }
const oldOurs = { hooks: [{ type: 'command', command: 'npx -y claude-ration@latest hook-tool' }] }
const newOurs = { hooks: [{ type: 'command', command: 'claude-ration hook-tool' }] }

test('install keeps foreign hooks/statusLine and replaces old claude-ration entries', () => {
  const before = {
    statusLine: { type: 'command', command: 'claude-hud' },
    hooks: { PreToolUse: [other, oldOurs], Stop: [other] },
    mcpServers: { github: { command: 'gh-mcp' } },
  }
  const { settings, statusLineSkipped } = addOurs(before, {
    statusLine: { type: 'command', command: 'claude-ration statusline' },
    hooks: { PreToolUse: [newOurs] },
  })
  expect(statusLineSkipped).toBe(true)
  expect(settings.statusLine.command).toBe('claude-hud')
  expect(settings.hooks.PreToolUse).toEqual([other, newOurs])
  expect(settings.hooks.Stop).toEqual([other])

  const after = removeOurs({ ...settings, mcpServers: { ...settings.mcpServers, 'claude-ration': {} } })  // legacy MCP entry
  expect(after).toEqual({ ...before, hooks: { PreToolUse: [other], Stop: [other] } })
})

test('uninstall drops empty containers', () => {
  const { settings } = addOurs({}, {
    statusLine: { type: 'command', command: 'claude-ration statusline' },
    hooks: { PreToolUse: [newOurs] },
  })
  expect(removeOurs({ ...settings, mcpServers: { 'claude-ration': {} } })).toEqual({})
})

test('malformed hook entries are kept, not crashed on', () => {
  const weird = { hooks: { PreToolUse: [{ hooks: 'oops' }, null, { matcher: 'x' }], Stop: 'not-an-array' }, statusLine: 'x' }
  const { settings } = addOurs(weird, { hooks: { PreToolUse: [newOurs] } })
  expect(settings.hooks.PreToolUse).toEqual([{ hooks: 'oops' }, null, { matcher: 'x' }, newOurs])
  expect(removeOurs(settings)).toEqual(weird)
})
