import { basename } from "node:path";

const PRIVATE = /<private>[\s\S]*?<\/private>/gi;
const SECRET = /\b(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g;

export function scrub(s: string): string {
  return s.replace(PRIVATE, "[private]").replace(SECRET, "[redacted]");
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : JSON.stringify(v));

// Tools that don't change anything and rarely matter later.
const SKIP = new Set(["TodoWrite", "Glob", "LS", "ExitPlanMode"]);

export type Captured = { kind: string; title: string; body: string; files: string };

export function project(cwd: string): string {
  return basename(cwd || "unknown") || "unknown";
}

export function capture(tool: string, input: any, output: unknown): Captured | null {
  if (SKIP.has(tool)) return null;
  input = input ?? {};
  const out = scrub(str((output as any)?.stdout ?? (output as any)?.content ?? output));
  const file: string = input.file_path ?? input.path ?? input.notebook_path ?? "";

  switch (tool) {
    case "Edit": case "MultiEdit": case "Write": case "NotebookEdit": {
      const what = tool === "Write" ? "wrote" : "edited";
      const detail = tool === "Write" ? clip(scrub(str(input.content)), 400)
        : clip(scrub(str(input.new_string ?? input.edits?.[0]?.new_string ?? "")), 400);
      return { kind: "change", title: `${what} ${basename(file)}`, body: `${what} ${file}\n${detail}`, files: file };
    }
    case "Bash": {
      const cmd = scrub(str(input.command));
      const failed = /error|failed|traceback|exception|not found|ENOENT/i.test(out);
      return {
        kind: failed ? "failure" : "command",
        title: clip(cmd.split("\n")[0], 80),
        body: `$ ${clip(cmd, 400)}\n${clip(out, 500)}`, files: "",
      };
    }
    case "Read":
      return { kind: "read", title: `read ${basename(file)}`, body: `read ${file}`, files: file };
    case "Grep":
      return { kind: "search", title: `grep ${clip(str(input.pattern), 60)}`, body: `grep ${str(input.pattern)} in ${str(input.path ?? ".")}`, files: "" };
    case "WebFetch": case "WebSearch":
      return { kind: "web", title: clip(str(input.url ?? input.query), 80), body: `${tool} ${str(input.url ?? input.query)}\n${clip(out, 400)}`, files: "" };
    default:
      return { kind: "tool", title: `${tool}`, body: clip(scrub(str(input)), 300), files: "" };
  }
}
