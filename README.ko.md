<div align="center">
  <h1>claude-ration</h1>
  <p>
    <strong>Claude Code가 사용량 한도에 걸려 파일 수정 도중 끊기기 전에 멈추게 합니다.</strong><br />
    설정한 임계값에 도달하면 Claude에게 마무리와 요약을 지시한 뒤 멈춥니다. 작업 트리는 깔끔하게, 남은 사용량은 여유분으로 남습니다.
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
    <a href="./README.md">English</a> | <strong>한국어</strong> | <a href="./README.zh-CN.md">简体中文</a>
  </p>
</div>

<!-- TODO: 데모 GIF — 한도 도달 → Claude가 마무리·요약 → 멈춤 -->

---

## 왜 `claude-ration`이 필요한가요?

Claude Code로 긴 작업을 돌리다 보면, 리팩터링 도중 5시간 한도나 주간 한도에 걸려 파일이 반쯤 수정된 채로 끊기는 일이 생깁니다.

`ccusage`나 상태줄 도구는 사용량을 **보여주기만** 합니다. `claude-ration`은 Claude Code 훅으로 실제로 **멈추게** 합니다:

- **한도 전에 멈춤:** 사용량이 `stop` 임계값을 넘으면 새 프롬프트와 도구 호출을 막습니다.
- **깔끔한 마무리:** 한도를 넘은 뒤 첫 도구 호출은 실행되고, Claude에게 현재 단계를 마무리한 뒤 한 일과 남은 일을 요약하고 멈추라고 지시합니다.
- **여유분 확보:** `70%`에서 멈추면 나머지 사용량은 급한 수정용으로 남습니다 (필요하면 `/ration-override`).
- **실시간 상태줄:** 5시간/주간 사용량을 색깔 막대로 보여줍니다.

```
daily 42% ████░░░░░░ /70%  weekly 18% ██░░░░░░░░ /80%  reset 2h 13m
```

---

## 요구 사항

- **Claude 구독(Pro / Max)** 으로 로그인한 **Claude Code**. API 키로 로그인하면 사용량 데이터가 없어서 아무것도 제한되지 않습니다.
- **Node.js 18 이상**
- Windows, Linux, macOS

---

## 빠른 시작 (Quick Start)

### 방법 A — Claude Code 플러그인 (추천)

Claude Code 안에서:

```
/plugin marketplace add Melonisjy/claude-ration
/plugin install ration@ration-marketplace
```

Claude Code를 재시작하세요. 명령은 `/ration:status`, `/ration:set`, `/ration:override`입니다. 설정 파일은 건드리지 않습니다.

> 플러그인은 상태줄을 설정할 수 없어서 방법 A에는 사용량 막대가 없습니다. 막대가 없어도 제한은 동작합니다. 막대도 보고 싶으면 `npm install -g claude-ration`을 추가로 설치하고 `"statusLine": { "type": "command", "command": "claude-ration statusline" }`을 직접 설정하세요. 단, `claude-ration install`은 **실행하지 마세요**. 훅이 두 번 실행됩니다.

### 방법 B — npm

```bash
npm install -g claude-ration
claude-ration install
```

Claude Code를 재시작하세요. 명령은 `/ration-status`, `/ration-set`, `/ration-override`입니다.

> 전역 설치가 필요합니다. 훅이 `claude-ration` 바이너리를 직접 호출해야 도구 호출마다 npm 조회가 생기지 않기 때문입니다. 그래서 `npx claude-ration install`은 거부됩니다.

`install`은 `~/.claude/settings.json`에 다음을 추가합니다:
- `UserPromptSubmit`, `PreToolUse` 훅 — 기존 훅 뒤에 추가되며, 기존 훅은 그대로 유지됩니다
- `statusLine` — **다른 상태줄이 없을 때만** (어느 쪽이든 제한은 동작합니다. [다른 상태줄을 쓰는 경우](#다른-상태줄을-쓰는-경우) 참고)
- 슬래시 명령 `/ration-status`, `/ration-set`, `/ration-override`

방법 A와 B 중 **하나만** 쓰세요.

### 업그레이드

- **플러그인:** `claude plugin update ration@ration-marketplace` 후 Claude Code 재시작
- **npm:** `npm install -g claude-ration` 후 `claude-ration install` (`0.2.0` 이하에서 올릴 때 필요 — 설정 위치가 `~/.claude/settings.json`으로 바뀜)

자세한 내용은 [CHANGELOG](./CHANGELOG.md)를 참고하세요.

### 제거

- **플러그인:** `/plugin uninstall ration@ration-marketplace`
- **npm:**
  ```bash
  claude-ration uninstall        # 설정에서 claude-ration 항목만 제거
  npm uninstall -g claude-ration
  ```

---

## 명령어

| 명령 | 설명 |
| :--- | :--- |
| `claude-ration install` | 훅, 상태줄, 슬래시 명령 등록 |
| `claude-ration uninstall` | claude-ration 항목만 제거 |
| `claude-ration status` | 현재 사용량, 임계값, 리셋 시간, 차단 여부 |
| `claude-ration config` | 현재 설정 출력 |
| `claude-ration config set <key> <value>` | 예: `config set daily.stop 75`, `config set graceful false` |
| `claude-ration override [분]` | 일시적으로 제한 해제 (기본 60분, 최대 1440분) |
| `claude-ration override off` | override 조기 종료 |

Claude Code 안에서는 `/ration-status`, `/ration-set daily.stop 75`, `/ration-override 30`을 쓰면 됩니다 (플러그인은 `/ration:status`, `/ration:set daily.stop 75`, `/ration:override 30`). 한도에 걸린 동안에도 이 명령들은 동작합니다.

---

## 설정 (Configuration)

`~/.claude/ration/config.json`에 저장됩니다 (`config set` 시 생성):

```json
{
  "daily":  { "warn": 60, "stop": 70 },
  "weekly": { "warn": 70, "stop": 80 },
  "graceful": true
}
```

| 키 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `daily.warn` | `60` | 5시간 사용량(%)이 이 값을 넘으면 상태줄이 노란색 |
| `daily.stop` | `70` | 5시간 사용량(%)이 이 값을 넘으면 프롬프트와 도구 호출 차단 |
| `weekly.warn` | `70` | 주간 사용량(%)이 이 값을 넘으면 상태줄이 노란색 |
| `weekly.stop` | `80` | 주간 사용량(%)이 이 값을 넘으면 프롬프트와 도구 호출 차단 |
| `graceful` | `true` | 도구 호출 한 번을 더 허용해 마무리. `false`면 즉시 차단 |

> `daily`는 달력상 하루가 아니라 Claude의 **5시간** 사용 창을 뜻합니다.

---

## 작동 원리

1. **사용량:** 훅과 상태줄이 5시간/주간 사용률을 가져와 (최대 1분에 한 번) `~/.claude/ration/state.json`에 캐시합니다.
2. **`UserPromptSubmit` 훅:** `stop` 임계값을 넘으면 새 프롬프트를 막고, 사유와 해당 한도의 리셋 시간을 보여줍니다.
3. **`PreToolUse` 훅:** `stop` 임계값을 넘으면 graceful 모드에서는 도구 호출 한 번을 실행시키면서 Claude에게 마무리를 지시하고, 그 뒤로는 모두 거부해 Claude가 요약과 함께 멈춥니다.
4. **Override:** `/ration-override 30`으로 30분간 제한을 해제합니다.

사용량을 10분 넘게 가져오지 못하면 상태줄에 `ration: usage ? (stale)`가 표시되고 경고가 뜹니다 (최대 1시간에 한 번). 조회에 실패한 채로 0%인 척하지 않습니다.

### 다른 상태줄을 쓰는 경우

훅이 직접 사용량을 가져오므로 어떤 상태줄을 쓰든 (claude-hud, ccstatusline 등) 제한은 동작합니다. 이미 다른 상태줄이 있으면 `install`은 그대로 두며, 사용량 막대만 보이지 않습니다. 막대를 보려면 `"command": "claude-ration statusline"`으로 바꾸거나 기존 상태줄 스크립트에서 함께 호출하세요.

---

## 문제 해결

| 증상 | 해결 방법 |
| :--- | :--- |
| 상태줄에 `usage ? (not fetched yet)` / `(stale)` | `claude-ration status`로 원인을 확인하세요. 보통 Claude Code가 구독 대신 API 키로 로그인했거나, 오프라인이거나, 사용량 API가 일시적으로 요청을 제한하는 경우입니다 (후자는 저절로 풀립니다). |
| `daily n/a` | 현재 계정에 5시간 한도가 없습니다. 주간 한도만 적용됩니다. |
| 아무것도 막히지 않음 | `claude-ration status`를 확인하세요. 업그레이드 후에는 `claude-ration install`을 다시 실행하고 Claude Code를 재시작하세요. |
| 훅에서 `claude-ration: command not found` | 전역 설치하세요: `npm install -g claude-ration` |
| 막혔는데 계속 작업해야 함 | `/ration-override 30` (터미널에서는 `claude-ration override 30`). `override off`로 해제합니다. |

---

## 개인정보와 보안

- claude-ration은 Claude Code가 로컬에 저장한 OAuth 토큰(`~/.claude/.credentials.json`, macOS는 키체인)을 읽어 **오직** `api.anthropic.com`에만 보내 사용량을 조회합니다.
- 텔레메트리나 다른 네트워크 호출은 없습니다. 나머지 데이터는 모두 `~/.claude/ration/`에 남습니다.
- 사용량 엔드포인트는 Claude Code의 `/usage`가 쓰는 것과 같습니다. 공개 API가 아니라서 예고 없이 바뀔 수 있으며, 그 경우 조용히 실패하지 않고 오래된 데이터 경고가 표시됩니다.

---

## 기여하기 (Contributing)

버그 제보, 기능 제안, Pull Request는 언제든 환영합니다!

1. 저장소 Fork
2. 기능 브랜치 생성 (`git checkout -b feature/amazing-feature`)
3. 변경사항 커밋 (`git commit -m 'Add some amazing feature'`)
4. 브랜치에 Push (`git push origin feature/amazing-feature`)
5. Pull Request 생성

---

## 라이선스 (License)

MIT 라이선스에 따라 배포됩니다. 자세한 내용은 `LICENSE` 파일을 참고하세요.
