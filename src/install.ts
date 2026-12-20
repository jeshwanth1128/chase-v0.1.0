import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";

const SCRIPT = process.argv[1].replace(/\\/g, "/");
const BIN = `node "${SCRIPT}"`;
const TAG = "chase hook";
const settingsPath = join(homedir(), ".claude", "settings.json");
const mcpPath = join(homedir(), ".claude.json");

const HOOKS: Record<string, string> = {
  SessionStart: "session-start", UserPromptSubmit: "user-prompt",
  PostToolUse: "post-tool-use", Stop: "stop",
};

const readJson = (p: string) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8") || "{}") : {});
const writeJson = (p: string, o: unknown) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(o, null, 2)); };

export function install() {
  const s = readJson(settingsPath);
  s.hooks ??= {};
  for (const [ev, name] of Object.entries(HOOKS)) {
    s.hooks[ev] = (s.hooks[ev] ?? []).filter((h: any) => !JSON.stringify(h).includes(TAG));
    s.hooks[ev].push({ hooks: [{ type: "command", command: `${BIN} hook ${name} # ${TAG}` }] });
  }
  writeJson(settingsPath, s);
  const m = readJson(mcpPath);
  m.mcpServers ??= {};
  m.mcpServers.chase = { command: "node", args: [SCRIPT, "mcp"] };
  writeJson(mcpPath, m);
  console.log("chase installed. Restart Claude Code.");
}

export function uninstall() {
  const s = readJson(settingsPath);
  for (const ev of Object.keys(s.hooks ?? {}))
    s.hooks[ev] = s.hooks[ev].filter((h: any) => !JSON.stringify(h).includes(TAG));
  writeJson(settingsPath, s);
  const m = readJson(mcpPath);
  delete m.mcpServers?.chase;
  writeJson(mcpPath, m);
  console.log("chase removed. Data kept in ~/.chase.");
}
