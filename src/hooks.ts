import { add, recent, db } from "./db.js";
import { capture, project, scrub } from "./capture.js";

async function stdinJson(): Promise<any> {
  let s = "";
  for await (const c of process.stdin) s += c;
  try { return JSON.parse(s || "{}"); } catch { return {}; }
}

const ago = (ts: number) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
};

export async function runHook(event: string): Promise<void> {
  const j = await stdinJson();
  const session: string = j.session_id ?? "unknown";
  const proj = project(j.cwd ?? process.cwd());

  if (event === "session-start") {
    const rows = recent(proj, Number(process.env.CHASE_CONTEXT_LIMIT ?? 25)).filter((r) => r.kind !== "read");
    if (!rows.length) return;
    const lines = rows.reverse().map((r) => `#${r.id} ${ago(r.ts)} [${r.kind}] ${r.title}`);
    process.stdout.write(
      `# chase: recent memory for "${proj}"\n` +
      `Index only. Fetch details with the chase MCP tools: search → timeline → get_observations.\n\n` +
      lines.join("\n") + "\n"
    );
  } else if (event === "post-tool-use") {
    const c = capture(j.tool_name ?? "", j.tool_input, j.tool_response);
    if (c) add({ session, project: proj, ...c });
  } else if (event === "user-prompt") {
    const p = scrub(String(j.prompt ?? "")).trim();
    if (p) add({ session, project: proj, kind: "prompt", title: p.split("\n")[0].slice(0, 80), body: p.slice(0, 1000), files: "" });
  } else if (event === "stop") {
    const rows = db().prepare("SELECT kind, files FROM obs WHERE session=? AND kind!='summary'").all(session) as { kind: string; files: string }[];
    if (!rows.length) return;
    const files = [...new Set(rows.map((r) => r.files).filter(Boolean))];
    const n = (k: string) => rows.filter((r) => r.kind === k).length;
    const body = `${n("change")} changes, ${n("command")} commands, ${n("failure")} failures.\nFiles: ${files.slice(0, 15).join(", ")}`;
    const exists = db().prepare("SELECT id FROM obs WHERE session=? AND kind='summary'").get(session) as { id: number } | undefined;
    if (exists) db().prepare("UPDATE obs SET body=?, ts=? WHERE id=?").run(body, Date.now(), exists.id);
    else add({ session, project: proj, kind: "summary", title: `session: ${n("change")} changes, ${n("failure")} failures`, body, files: files.join(",") });
  }
}
