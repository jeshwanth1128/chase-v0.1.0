import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const home = mkdtempSync(join(tmpdir(), "chase-"));
const cli = join(import.meta.dirname, "cli.js");
const run = (args: string[], input = "") =>
  execFileSync("node", [cli, ...args], { input, env: { ...process.env, CHASE_HOME: home } }).toString();
const hook = (ev: string, j: object) => run(["hook", ev], JSON.stringify(j));
const base = { session_id: "s1", cwd: "/tmp/demo" };

hook("user-prompt", { ...base, prompt: "fix the auth bug in login.ts <private>pw=hunter2</private>" });
hook("post-tool-use", { ...base, tool_name: "Edit", tool_input: { file_path: "/tmp/demo/login.ts", new_string: "if (!token) throw new Error('auth')" }, tool_response: {} });
hook("post-tool-use", { ...base, tool_name: "Bash", tool_input: { command: "npm test" }, tool_response: { stdout: "Error: 2 failed key sk-abcdefghijklmnop12345" } });
hook("stop", base);

assert.match(run(["search", "auth bug"]), /login\.ts|auth/);
assert.doesNotMatch(run(["get", "1", "2", "3", "4"]), /hunter2|sk-abcdef/);
assert.match(hook("session-start", base), /recent memory for "demo"/);
assert.match(run(["stats"]), /"total":4/);
console.log("selftest ok");
