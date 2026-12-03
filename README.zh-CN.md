<div align="center">
  <h1>claude-ration</h1>
  <p>
    <strong>在额度上限把 Claude Code 拦腰截断之前，先让它停下来。</strong><br />
    用量达到你设定的阈值时，Claude 会收到收尾并总结的指示，然后停止——工作区保持干净，剩余额度留作备用。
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
    <a href="./README.md">English</a> | <a href="./README.ko.md">한국어</a> | <strong>简体中文</strong>
  </p>
</div>

<!-- TODO: 演示 GIF —— 达到上限 → Claude 收尾总结 → 停止 -->

---

## 为什么需要 `claude-ration`？

长时间运行 Claude Code 很高效——直到你在重构中途撞上 5 小时或每周额度上限，文件改到一半就被强行中断。

`ccusage` 或各种状态栏只是**显示**用量。`claude-ration` 通过 Claude Code hooks 真正**采取行动**：

- **提前停下：** 用量超过 `stop` 阈值后，新的提示词和工具调用都会被拦截。
- **优雅收尾：** 超限后的第一次工具调用仍会执行，同时提示 Claude 完成当前步骤、总结已完成和待完成的工作，然后停止。
- **保留余量：** 在 `70%` 停下，剩余额度留给紧急修复（需要时使用 `/ration-override`）。
- **实时状态栏：** 以彩色进度条显示 5 小时和每周用量。

```
daily 42% ████░░░░░░ /70%  weekly 18% ██░░░░░░░░ /80%  reset 2h 13m
```

---

## 环境要求

- 使用 **Claude 订阅（Pro / Max）** 登录的 **Claude Code**。使用 API key 登录时没有用量数据，因此不会进行任何限制。
- **Node.js 18+**
- Windows、Linux、macOS

---

## 快速开始 (Quick Start)

### 方式 A —— Claude Code 插件（推荐）

在 Claude Code 中：

```
/plugin marketplace add Melonisjy/claude-ration
/plugin install ration@ration-marketplace
```

重启 Claude Code。命令为 `/ration:status`、`/ration:set`、`/ration:override`。不会修改你的配置文件。

> 插件无法设置状态栏，因此方式 A 没有用量进度条，但限制照常生效。如果也想要进度条，可额外执行 `npm install -g claude-ration` 并自行设置 `"statusLine": { "type": "command", "command": "claude-ration statusline" }`——但**不要**运行 `claude-ration install`，否则 hooks 会执行两次。

### 方式 B —— npm

```bash
npm install -g claude-ration
claude-ration install
```

重启 Claude Code。命令为 `/ration-status`、`/ration-set`、`/ration-override`。

> 必须全局安装：hooks 直接调用 `claude-ration` 可执行文件，避免每次工具调用都查询 npm。因此 `npx claude-ration install` 会被拒绝。

`install` 会写入 `~/.claude/settings.json`：
- `UserPromptSubmit` 和 `PreToolUse` hooks —— 追加在已有 hooks 之后，原有 hooks 保持不变
- `statusLine` —— **仅在你尚未配置状态栏时**（无论哪种情况限制都会生效，见[使用其他状态栏](#使用其他状态栏)）
- 斜杠命令 `/ration-status`、`/ration-set`、`/ration-override`

方式 A 和 B **二选一**，不要同时使用。

### 升级

- **插件：** `claude plugin update ration@ration-marketplace`，然后重启 Claude Code。
- **npm：** `npm install -g claude-ration`，然后运行 `claude-ration install`（从 `0.2.0` 及更早版本升级时需要——配置位置已改为 `~/.claude/settings.json`）。

详见 [CHANGELOG](./CHANGELOG.md)。

### 卸载

- **插件：** `/plugin uninstall ration@ration-marketplace`
- **npm：**
  ```bash
  claude-ration uninstall        # 仅从配置中删除 claude-ration 的条目
  npm uninstall -g claude-ration
  ```

---

## 命令

| 命令 | 说明 |
| :--- | :--- |
| `claude-ration install` | 注册 hooks、状态栏和斜杠命令 |
| `claude-ration uninstall` | 仅删除 claude-ration 的条目 |
| `claude-ration status` | 当前用量、阈值、重置时间以及是否被拦截 |
| `claude-ration config` | 输出当前配置 |
| `claude-ration config set <key> <value>` | 例如 `config set daily.stop 75`、`config set graceful false` |
| `claude-ration override [分钟]` | 临时解除限制（默认 60 分钟，最多 1440 分钟） |
| `claude-ration override off` | 提前结束 override |

在 Claude Code 中：`/ration-status`、`/ration-set daily.stop 75`、`/ration-override 30`（插件为 `/ration:status`、`/ration:set daily.stop 75`、`/ration:override 30`）。被拦截期间这些命令仍然可用。

---

## 配置 (Configuration)

保存在 `~/.claude/ration/config.json`（执行 `config set` 时创建）：

```json
{
  "daily":  { "warn": 60, "stop": 70 },
  "weekly": { "warn": 70, "stop": 80 },
  "graceful": true
}
```

| 键 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `daily.warn` | `60` | 5 小时用量（%）超过此值时状态栏变黄 |
| `daily.stop` | `70` | 5 小时用量（%）超过此值时拦截提示词和工具调用 |
| `weekly.warn` | `70` | 每周用量（%）超过此值时状态栏变黄 |
| `weekly.stop` | `80` | 每周用量（%）超过此值时拦截提示词和工具调用 |
| `graceful` | `true` | 再放行一次工具调用以便收尾。`false` 表示立即拦截 |

> `daily` 指的是 Claude 的 **5 小时**用量窗口，而不是自然日。

---

## 工作原理

1. **用量：** hooks 和状态栏获取 5 小时/每周用量（最多每分钟一次），并缓存到 `~/.claude/ration/state.json`。
2. **`UserPromptSubmit` hook：** 超过 `stop` 阈值时拦截新提示词，并显示原因以及该限制的重置时间。
3. **`PreToolUse` hook：** 超过 `stop` 阈值时，graceful 模式下执行一次工具调用并提示 Claude 收尾；之后全部拒绝，Claude 给出总结后停止。
4. **Override：** `/ration-override 30` 临时解除限制 30 分钟。

如果 10 分钟内都无法获取用量，状态栏会显示 `ration: usage ? (stale)` 并发出警告（最多每小时一次）——claude-ration 不会在失败时假装用量为 0%。

### 使用其他状态栏

hooks 会自行获取用量，因此无论使用哪种状态栏（claude-hud、ccstatusline 等），限制都会生效。如果你已有状态栏，`install` 不会覆盖它，只是看不到用量进度条。如需显示，请使用 `"command": "claude-ration statusline"`，或在你自己的状态栏脚本中一并调用。

---

## 故障排查

| 现象 | 解决方法 |
| :--- | :--- |
| 状态栏显示 `usage ? (not fetched yet)` / `(stale)` | 运行 `claude-ration status` 查看原因。通常是 Claude Code 使用 API key 而非订阅登录、处于离线状态，或用量接口暂时限流（会自动恢复）。 |
| `daily n/a` | 你的账户当前没有 5 小时限制，只适用每周限制。 |
| 什么都没有被拦截 | 检查 `claude-ration status`。升级后请重新运行 `claude-ration install` 并重启 Claude Code。 |
| hooks 报 `claude-ration: command not found` | 请全局安装：`npm install -g claude-ration` |
| 被拦截但需要继续工作 | `/ration-override 30`（终端中为 `claude-ration override 30`），`override off` 结束。 |

---

## 隐私与安全

- claude-ration 读取 Claude Code 保存在本地的 OAuth 令牌（`~/.claude/.credentials.json`，macOS 上为钥匙串），并**只**发送到 `api.anthropic.com` 以查询用量。
- 没有遥测，也没有其他网络请求。其余数据都保存在 `~/.claude/ration/`。
- 用量接口与 Claude Code `/usage` 使用的相同。它不是公开 API，可能随时变更；一旦变更，你会看到数据过期警告，而不是静默失效。

---

## 参与贡献 (Contributing)

欢迎提交 Issue、功能建议或 Pull Request！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add some amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 提交 Pull Request

---

## 开源协议 (License)

基于 MIT 协议分发。详情请参阅 `LICENSE` 文件。
