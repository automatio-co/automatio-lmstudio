/**
 * Installs the plugin in a real LM Studio, calls its tools, and lets a small local model use them.
 * The service is a stand-in on this computer.
 *     node tests/lmstudio.mts        needs lms, with qwen/qwen3-1.7b; starts and stops the daemon
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LMStudioClient } from "@lmstudio/sdk";

const PORT = 8797;
const ROOT = join(import.meta.dirname, "..");
const calls: { path: string; body: Record<string, string>; key?: string }[] = [];
const LONG = "The Harbour Library in Tornby opens at 07:40 on Mondays.\n\n" + "More about the library. ".repeat(600);
http.createServer(async (request, response) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  const path = request.url!.split("/").at(-1)!;
  const body = JSON.parse(text);
  calls.push({ path, body, key: request.headers.authorization });
  const data = path === "web_search"
    ? { results: [{ title: "Harbour Library, Tornby", url: "https://library.example/tornby", description: "Opening hours of the library in Tornby" }] }
    : body.url.includes("missing") ? undefined : { content: LONG };
  response.writeHead(data ? 200 : 422, { "content-type": "application/json" }).end(JSON.stringify(data ? { data } : { error: "This page does not open." }));
}).listen(PORT, "127.0.0.1");

const copy = mkdtempSync(join(tmpdir(), "automatio-"));
for (const name of ["src", "manifest.json", "package.json", "package-lock.json", "tsconfig.json"]) cpSync(join(ROOT, name), join(copy, name), { recursive: true });
const service = readFileSync(join(copy, "src/service.ts"), "utf8");
assert.ok(service.includes('"https://automatio.ai/api/v1/tools"'));
writeFileSync(join(copy, "src/service.ts"), service.replace("https://automatio.ai", `http://127.0.0.1:${PORT}`));

const lms = (...words: string[]) => execFileSync("lms", words, { cwd: copy, encoding: "utf8", timeout: 180_000, env: { ...process.env, AUTOMATIO_API_KEY: "test-key" }, stdio: ["ignore", "pipe", "inherit"] });
console.log(lms("daemon", "up"));
console.log(lms("dev", "--install", "-y"));
const client = new LMStudioClient();
const session = await client.plugins.pluginTools("automatio/web");
const tools = session.tools;
assert.deepEqual(tools.map((one) => one.name), ["web_search", "read_web_page"]);

const model = await client.llm.model("qwen/qwen3-1.7b", { config: { contextLength: 8192 } });
let answer = "";
const asked: string[] = [];
await model.act("When does the Harbour Library in Tornby open on Mondays? Search the web and read the page before you answer.", tools, {
  maxPredictionRounds: 6,
  temperature: 0,
  onMessage: (message) => {
    for (const request of message.getToolCallRequests()) asked.push(`${request.name} ${JSON.stringify(request.arguments)}`);
    if (message.getRole() === "assistant") answer = message.getText();
    for (const result of message.getToolCallResults()) console.log("result:", result.content.slice(0, 300));
  },
});
console.log("asked", asked);
console.log("answer", answer.slice(-400));
console.log("calls", calls);
assert.ok(calls.some((call) => call.path === "web_search") && calls.some((call) => call.path === "web_read_url"), "the model searched and read");
assert.ok(calls.every((call) => call.key === "Bearer test-key"));
assert.match(answer, /0?7:40/);
console.log("all ok");
session[Symbol.dispose]();
process.exit(0);
