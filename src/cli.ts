#!/usr/bin/env node
import { search, timeline, get, forget, stats, type Obs } from "./db.js";
import { runHook } from "./hooks.js";
import { serve } from "./mcp.js";
import { install, uninstall } from "./install.js";

const [cmd, ...args] = process.argv.slice(2);
const line = (r: Obs) => `#${r.id} ${new Date(r.ts).toISOString().slice(0, 16)} [${r.kind}] ${r.title}  (${r.project})`;

const help = `chase — persistent memory for coding agents
  install | uninstall       wire hooks + MCP into Claude Code
  search <query>            compact index of matches
  timeline <id>             context around an observation
  get <id...>               full details
  forget <id>               delete an observation
  stats                     what's stored
  mcp                       run the MCP server (stdio)`;

switch (cmd) {
  case "install": install(); break;
  case "uninstall": uninstall(); break;
  case "hook": await runHook(args[0]); break;
  case "mcp": await serve(); break;
  case "search": console.log(search(args.join(" ")).map(line).join("\n") || "No results."); break;
  case "timeline": console.log(timeline(Number(args[0])).map(line).join("\n") || "Not found."); break;
  case "get": console.log(get(args.map(Number)).map((r) => `${line(r)}\n${r.body}`).join("\n\n") || "Not found."); break;
  case "forget": console.log(forget(Number(args[0])) ? "Deleted." : "Not found."); break;
  case "stats": console.log(JSON.stringify(stats())); break;
  default: console.log(help);
}
