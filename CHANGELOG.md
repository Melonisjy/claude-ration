# Changelog

## 0.2.2

0.2.1 was published before most of these fixes landed, so they ship here. If you are on 0.2.0 or earlier, also see the 0.2.1 notes below (re-run `claude-ration install`).

### Fixed

- No more silent failures: if usage can't be fetched for 10 minutes (expired login, API change, offline), the status line shows `ration: usage ? (stale)` and the prompt hook warns once an hour. Before, stale or missing data looked like 0% and nothing was blocked.
- Reset times count down correctly and match the limit that blocked you. They were frozen at fetch time, and a weekly block showed the 5-hour reset.
- The status line no longer calls the usage API on every redraw. That got the endpoint rate-limited (HTTP 429); fetches are now shared and capped at once a minute.
- Accounts without a 5-hour limit show `daily n/a` instead of a misleading 0%.
- `override abc`, `config set graceful 0` and other bad input print an error instead of crashing.
- `install` / `uninstall` refuse to touch a settings file that isn't valid JSON (e.g. a trailing comma). Before, it was read as empty and overwritten, wiping your settings.
- A limit whose reset time has passed no longer blocks on its old cached percentage (could keep you blocked indefinitely while fetching was failing).
- Parallel tool calls no longer corrupt the state file or each fire their own usage request.
- The slash commands no longer make Claude re-run the command (and hit a permission prompt) after it already ran.

### Added

- **Claude Code plugin:** `/plugin marketplace add Melonisjy/claude-ration` then `/plugin install ration@ration-marketplace`. No global install and no settings edits; commands are `/ration:status`, `/ration:set`, `/ration:override`.
- CI on Linux, Windows and macOS, and tag-triggered npm releases.
- `claude-ration override off` ends an override early.
- `claude-ration config set graceful true|false`.
- `claude-ration status` shows both reset times, whether you are blocked, an active override, and why usage can't be fetched.
- Warning when a `warn` threshold is set above its `stop` threshold.
- README: requirements, upgrading, uninstall, troubleshooting, privacy & security.

## 0.2.1

### ⚠️ Re-run install

Settings now go to `~/.claude/settings.json`, the documented user-level settings file. Earlier versions wrote to `~/.claude/settings.local.json`, which Claude Code may not read. After upgrading, run:

```bash
npm install -g claude-ration
claude-ration install
```

`install` also removes claude-ration's old entries from `settings.local.json`.

### Fixed

- Graceful mode now actually tells Claude to wrap up. The message is sent as `additionalContext`; before, it went to stderr, which Claude never sees. The final deny message also asks Claude to summarize what is done and what remains.
- Limits now work with any status line. The hooks fetch usage themselves when the cache is older than 1 minute. Before, usage only updated through claude-ration's own status line, so it stayed at 0% for claude-hud and other status line users.
- `/ration-override`, `/ration-status` and `/ration-set` are no longer blocked by the prompt hook while you are over the limit.
- Offline or without an OAuth token, the hooks back off for a minute instead of waiting 3s on every tool call.

### Removed

- The MCP server. It was registered in a settings file that Claude Code does not read MCP servers from. The slash commands cover the same actions. Drops the `@modelcontextprotocol/sdk` and `zod` dependencies.
- Project-level install into `./.claude/settings.local.json`. With the user-level install it made the hooks run twice.

## 0.2.0

### ⚠️ Upgrade required

Hooks now call the globally installed `claude-ration` binary instead of `npx -y claude-ration@latest`. After upgrading, re-run install once:

```bash
npm install -g claude-ration
claude-ration install
```

This replaces the old `npx` hook entries. Running `npx claude-ration install` is now refused.

### Fixed

- `install` no longer overwrites your existing `UserPromptSubmit` / `PreToolUse` hooks, `statusLine`, or MCP servers. Hooks are appended; an existing non-claude-ration status line is left alone (with a warning).
- `uninstall` removes only claude-ration's own entries (previously it deleted all `mcpServers`, the status line, and every `UserPromptSubmit` / `PreToolUse` hook). It also cleans the project settings and slash command files.
- Graceful mode's "one more tool call" grace was reset on every status line refresh. A fresh `override` could also be lost.
- macOS: the OAuth token is now read from the Keychain, so usage is no longer stuck at 0%.

### Changed

- Hooks no longer hit the npm registry on every tool call.
- README rewritten to match actual commands, config file and defaults (all languages).
