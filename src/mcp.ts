import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { search, timeline, get, type Obs } from "./db.js";

const idx = (r: Obs) => `#${r.id} ${new Date(r.ts).toISOString().slice(0, 16)} [${r.kind}] ${r.title}`;
const full = (r: Obs) => `${idx(r)} (${r.project})\n${r.body}`;
const text = (t: string) => ({ content: [{ type: "text" as const, text: t || "No results." }] });

export async function serve() {
  const s = new McpServer({ name: "chase", version: "0.1.0" });
  s.tool("search", "Search past work. Returns a compact index (id, time, kind, title). Step 1 of 3.",
    { query: z.string(), project: z.string().optional(), kind: z.string().optional(), limit: z.number().optional() },
    async (a) => text(search(a.query, a).map(idx).join("\n")));
  s.tool("timeline", "Chronological context around one observation id. Step 2 of 3.",
    { id: z.number(), before: z.number().optional(), after: z.number().optional() },
    async (a) => text(timeline(a.id, a.before, a.after).map(idx).join("\n")));
  s.tool("get_observations", "Full details for observation ids. Batch ids. Step 3 of 3.",
    { ids: z.array(z.number()) },
    async (a) => text(get(a.ids).map(full).join("\n\n")));
  await s.connect(new StdioServerTransport());
}
