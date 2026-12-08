#!/usr/bin/env node
/**
 * Fly402 Travel MCP Stdio Bridge (npx -y fly402-travel-mcp)
 * Connects local MCP clients (Claude Desktop, Cursor, Windsurf, OpenClaw)
 * directly to the live Fly402 Remote MCP endpoint (https://fly.baseguard.xyz/mcp).
 */
import { createInterface } from "node:readline";

const REMOTE_MCP_URL = (process.env.FLY402_MCP_URL || "https://fly.baseguard.xyz/mcp").trim();

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed: { id?: unknown; method?: string };
  try {
    parsed = JSON.parse(trimmed) as { id?: unknown; method?: string };
  } catch {
    return;
  }

  try {
    const res = await fetch(REMOTE_MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: trimmed,
      signal: AbortSignal.timeout(25_000),
    });
    if (res.status === 204) return;
    const text = await res.text();
    if (text.trim()) {
      process.stdout.write(text.trim() + "\n");
    }
  } catch (err) {
    if (parsed.id !== undefined) {
      const msg = err instanceof Error ? err.message : "Fly402 remote MCP unreachable";
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: parsed.id,
          error: { code: -32000, message: msg },
        }) + "\n"
      );
    }
  }
});
