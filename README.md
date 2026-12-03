<div align="center">
  <h1>claude-ration</h1>
  <p>
    <strong>Stop Claude Code before the rate limit cuts it off mid-edit.</strong><br />
    When usage reaches your threshold, Claude is told to wrap up and summarize, then stops — leaving a clean working tree and quota in reserve.
  </p>
  <p>
    <a href="https://npmjs.com/package/claude-ration">
      <img src="https://img.shields.io/npm/v/claude-ration?color=black&style=flat-square" alt="npm version" />
    </a>
    <a href="https://npmjs.com/package/claude-ration">
      <img src="https://img.shields.io/npm/dm/claude-ration?color=black&style=flat-square" alt="npm downloads" />
    </a>
    <a href="https://github.com/Melonisjy/claude-ration/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/Melonisjy/claude-ration/ci.yml?branch=main&color=black&style=flat-square&label=CI" alt="CI" />
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/npm/l/claude-ration?color=black&style=flat-square" alt="license" />
    </a>
  </p>
  <p>
    <strong>English</strong> | <a href="./README.ko.md">한국어</a> | <a href="./README.zh-CN.md">简体中文</a>
  </p>
</div>

<!-- TODO: demo GIF — Claude hitting the limit, wrapping up and stopping -->

---

## Why `claude-ration`?

Long Claude Code sessions are great — until you hit the 5-hour or weekly rate limit in the middle of a refactor and get cut off with a half-edited file.

Tools like `ccusage` or status lines **show** your usage. `claude-ration` **acts** on it, using Claude Code hooks:

- **Stops before the wall:** once usage crosses your `stop` threshold, new prompts and tool calls are blocked.
- **Graceful wrap-up:** the first tool call over the limit still runs, and Claude is told to finish the current step, summarize what is done and what remains, and stop.
- **Keeps a reserve:** stop at `70%` and the rest of your quota stays available for urgent fixes (`/ration-override` when you need it).
- **Live status line:** 5-hour and weekly usage with color-coded bars.

```
daily 42% ████░░░░░░ /70%  weekly 18% ██░░░░░░░░ /80%  reset 2h 13m
```

---

## Requirements

- **Claude Code** logged in with a **Claude subscription** (Pro / Max). API-key logins have no usage data, so nothing is limited.
- **Node.js 18+**
- Windows, Linux, macOS

---

## Quick Start

### Option A — Claude Code plugin (recommended)

Inside Claude Code:

```
/plugin marketplace add Melonisjy/claude-ration
/plugin install ration@ration-marketplace
```

Restart Claude Code. Commands are `/ration:status`, `/ration:set`, `/ration:override`. Nothing is written to your settings files.

> Plugins can't set a status line, so Option A has no usage bar. Limits work without it. To get the bar too, add `npm install -g claude-ration` and set `"statusLine": { "type": "command", "command": "claude-ration statusline" }` yourself — but **don't** run `claude-ration install`, or the hooks run twice.

### Option B — npm

```bash
npm install -g claude-ration
claude-ration install
```

Restart Claude Code. Commands are `/ration-status`, `/ration-set`, `/ration-override`.

> A global install is required: the hooks call the `claude-ration` binary directly so they stay fast (no npm lookup on every tool call). `npx claude-ration install` is refused for that reason.

`install` adds to `~/.claude/settings.json`:
- `UserPromptSubmit` and `PreToolUse` hooks — appended; your existing hooks are kept
- a `statusLine` — **only if you don't have one yet** (limits work either way, see [Using another status line](#using-another-status-line))
- the slash commands `/ration-status`, `/ration-set`, `/ration-override`

Use Option A **or** B, not both.

### Upgrading

- **Plugin:** `claude plugin update ration@ration-marketplace`, then restart Claude Code.
- **npm:** `npm install -g claude-ration`, then `claude-ration install` (needed when coming from `0.2.0` or earlier — settings moved to `~/.claude/settings.json`).

See the [CHANGELOG](./CHANGELOG.md).

### Uninstall

- **Plugin:** `/plugin uninstall ration@ration-marketplace`
- **npm:**
  ```bash
  claude-ration uninstall        # removes only claude-ration's entries from your settings
  npm uninstall -g claude-ration
  ```

---

## Commands

| Command | Description |
| :--- | :--- |
| `claude-ration install` | Register hooks, status line and slash commands |
| `claude-ration uninstall` | Remove only claude-ration's entries |
| `claude-ration status` | Current usage, thresholds, reset times, and whether you're blocked |
| `claude-ration config` | Print current config |
| `claude-ration config set <key> <value>` | e.g. `config set daily.stop 75`, `config set graceful false` |
| `claude-ration override [minutes]` | Lift limits temporarily (default 60, max 1440) |
| `claude-ration override off` | End an override early |

Inside Claude Code: `/ration-status`, `/ration-set daily.stop 75`, `/ration-override 30` (plugin: `/ration:status`, `/ration:set daily.stop 75`, `/ration:override 30`). These keep working while you are blocked.

---

## Configuration

Stored in `~/.claude/ration/config.json` (created by `config set`):

```json
{
  "daily":  { "warn": 60, "stop": 70 },
  "weekly": { "warn": 70, "stop": 80 },
  "graceful": true
}
```

| Key | Default | Description |
| :--- | :--- | :--- |
| `daily.warn` | `60` | 5-hour usage (%) at which the status line turns yellow |
| `daily.stop` | `70` | 5-hour usage (%) at which prompts and tool calls are blocked |
| `weekly.warn` | `70` | Weekly usage (%) at which the status line turns yellow |
| `weekly.stop` | `80` | Weekly usage (%) at which prompts and tool calls are blocked |
| `graceful` | `true` | Let one more tool call run so Claude can wrap up. `false` = block immediately |

> `daily` means Claude's **5-hour** usage window, not a calendar day.

---

## How It Works

1. **Usage:** the hooks and the status line fetch your 5-hour and weekly utilization (at most once a minute) and cache it in `~/.claude/ration/state.json`.
2. **`UserPromptSubmit` hook:** over a `stop` threshold → your new prompt is blocked, with the reason and when that limit resets.
3. **`PreToolUse` hook:** over a `stop` threshold → in graceful mode one tool call runs and Claude is told to wrap up; after that every tool call is denied and Claude stops with a summary.
4. **Override:** `/ration-override 30` lifts the limits for 30 minutes.

If usage can't be fetched for 10 minutes, the status line shows `ration: usage ? (stale)` and you get a warning (at most once an hour) — claude-ration never silently pretends you're at 0%.

### Using another status line

The hooks fetch usage on their own, so limits work with any status line (claude-hud, ccstatusline, …). If you already have one, `install` leaves it alone — you just won't see the usage bar. To show it, use `"command": "claude-ration statusline"` or call it from your own status line script.

---

## Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| Status line shows `usage ? (not fetched yet)` / `(stale)` | Run `claude-ration status` for the cause. Usually: Claude Code is logged in with an API key instead of a subscription, you're offline, or the usage endpoint is rate-limiting (it recovers on its own). |
| `daily n/a` | Your account currently has no 5-hour limit. Only the weekly limit applies. |
| Nothing gets blocked | Check `claude-ration status`. Re-run `claude-ration install` after upgrading, then restart Claude Code. |
| `claude-ration: command not found` in hooks | Install globally: `npm install -g claude-ration`. |
| Blocked and need to keep going | `/ration-override 30` (or `claude-ration override 30` in a terminal). `override off` ends it. |

---

## Privacy & Security

- claude-ration reads the OAuth token Claude Code stores locally (`~/.claude/.credentials.json`, or the Keychain on macOS) and sends it **only** to `api.anthropic.com` to read your usage.
- No telemetry, no other network calls. Everything else stays in `~/.claude/ration/`.
- The usage endpoint is the one Claude Code uses for `/usage`. It is not a public API and may change without notice — if it does, you'll see the stale warning rather than a silent failure.

---

## Contributing

Contributions, issues, and feature requests are welcome!  
Feel free to check the issues page or submit a Pull Request.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/amazing-feature`)
3. Commit your Changes (`git commit -m 'Add some amazing feature'`)
4. Push to the Branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

Distributed under the MIT License. See `LICENSE` for more information.
