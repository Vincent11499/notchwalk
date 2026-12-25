import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

export const bin = name => fileURLToPath(new URL(
  "./node_modules/@knolo/" + name + "/bin/knolo" + (name === "cli" ? "" : "-" + name) + ".mjs",
  import.meta.url
));

// A short-lived local stdio client. Only one request is outstanding at a time.
export async function withMount(config, run) {
  const child = spawn(process.execPath, [bin("mcp"), "--config", config], {
    stdio: ["pipe", "pipe", "inherit"]
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const send = msg => child.stdin.write(JSON.stringify({jsonrpc: "2.0", ...msg}) + "\n");
  let counter = 0;
  async function rpc(method, params) {
    const id = ++counter;
    send({id, method, params});
    const timer = setTimeout(() => child.kill(), 30000);
    try {
      while (true) {
        const line = await lines.next();
        if (line.done) throw Error("MCP closed during " + method);
        const msg = JSON.parse(line.value);
        if (msg.id !== id) continue;
        if (msg.error || msg.result?.isError) throw Error(JSON.stringify(msg));
        return msg.result;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  try {
    const info = await rpc("initialize", {
      protocolVersion: "2025-11-25", capabilities: {},
      clientInfo: {name: "notchwalk", version: "1.0.0"}
    });
    assert.equal(info.serverInfo.name, "knolo");
    send({method: "notifications/initialized"});
    const call = async (name, args) => {
      const result = await rpc("tools/call", {name, arguments: args});
      return result.structuredContent ?? JSON.parse(result.content[0].text);
    };
    return await run(call);
  } finally {
    child.stdin.end();
    if (child.exitCode == null) child.kill();
  }
}
