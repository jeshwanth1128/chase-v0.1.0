# chase

> **Status: v0.1.0, experimental.** Capture, search and redaction are covered by tests. The Claude Code hook/MCP integration has not been verified in a live client yet. Issues welcome.

Persistent memory for coding agents. Your agent forgets everything between sessions; chase remembers.

Hooks capture what the agent does → stored locally in SQLite (FTS5) → the next session opens with a compact index → the agent pulls details on demand through MCP tools.

## Install

```bash
# requires Node 22.13+
npm i -g chase-mem
chase install      # adds hooks + MCP server to Claude Code
```

Restart Claude Code. Memory injection starts on your second session in a project.

## How it works

| Piece | What it does |
|---|---|
| Hooks (`UserPromptSubmit`, `PostToolUse`, `Stop`) | Capture prompts, edits, commands, failures; write a session summary |
| `~/.chase/chase.db` | SQLite + FTS5 (porter stemming, bm25 ranking) |
| `SessionStart` hook | Prints a compact index of recent observations for the project |
| MCP server | `search` → `timeline` → `get_observations` (index first, details only when needed) |

## Privacy

- Everything stays in `~/.chase` (override with `CHASE_HOME`).
- `<private>…</private>` blocks and common API-key/token patterns are stripped before storage.
- `chase forget <id>` deletes an observation. `chase uninstall` removes hooks.

## CLI

```
chase search <query> | timeline <id> | get <id...> | forget <id> | stats
```

## Config

`CHASE_CONTEXT_LIMIT` — observations in the session-start index (default 25).

## Develop

```bash
npm i && npm test
```

## License

MIT. Inspired by the idea behind [claude-mem](https://github.com/thedotmack/claude-mem); this is an independent implementation.
"# chase-v0.1.0" 
