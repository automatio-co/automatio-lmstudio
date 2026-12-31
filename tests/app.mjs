/**
 * The plugin in the real LM Studio app, with a small local model that decides by itself what to call.
 * The service is a stand-in on this computer.
 *     APP=/path/to/AppRun node tests/app.mjs     needs lms, qwen/qwen3-1.7b and a screen; see .github/workflows/test.yml
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 8797;
const ROOT = join(import.meta.dirname, "..");
const KEY = "a-key-for-the-test";
const calls = [];
const PAGE = `The Harbour Library in Tornby opens at 07:40 on Mondays.\n\n${"More about the library. ".repeat(600)}`;
http.createServer(async (request, response) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  const path = request.url.split("/").at(-1);
  const good = request.headers.authorization === `Bearer ${KEY}`;
  calls.push({ path, good, agent: request.headers["user-agent"], ...JSON.parse(text) });
  const data = path === "web_search"
    ? { results: Array.from({ length: 8 }, (_, i) => ({ title: `Harbour Library, Tornby ${i}`, url: `https://library.example/tornby-${i}`, description: "Opening hours of the library in Tornby" })) }
    : { content: PAGE };
  response.writeHead(good ? 200 : 401, { "content-type": "application/json" });
  response.end(JSON.stringify(good ? { data } : { error: "This API key does not work.", remedy: { action: "Make a new key." } }));
}).listen(PORT, "127.0.0.1");

const copy = mkdtempSync(join(tmpdir(), "automatio-"));
for (const name of ["src", "manifest.json", "package.json", "package-lock.json", "tsconfig.json"]) cpSync(join(ROOT, name), join(copy, name), { recursive: true });
const service = readFileSync(join(copy, "src/service.ts"), "utf8");
assert.ok(service.includes('"https://automatio.ai/api/v1/tools"'));
writeFileSync(join(copy, "src/service.ts"), service.replace("https://automatio.ai", `http://127.0.0.1:${PORT}`));
execFileSync("lms", ["dev", "--install", "-y"], { cwd: copy, stdio: "inherit", timeout: 180_000 });
execFileSync("lms", ["daemon", "down"], { stdio: "inherit" });

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
spawn(process.env.APP, ["--no-sandbox", "--remote-debugging-port=9222"], { stdio: "ignore", detached: true }).unref();
let browser;
for (let left = 60; !browser; left--) {
  browser = await chromium.connectOverCDP("http://127.0.0.1:9222").catch(() => undefined);
  assert.ok(browser || left, "the app started");
  if (!browser) await wait(2000);
}
let page;
while (!(page = browser.contexts()[0].pages()[0])) await wait(1000);
page.setDefaultTimeout(30_000);
mkdirSync("out", { recursive: true });
let n = 0;
const shot = (name) => page.screenshot({ path: `out/${++n}-${name}.png` });
const step = async (name, work) => {
  try { await work(); console.log("ok  ", name); } catch (error) {
    await shot("failed"); writeFileSync("out/failed.html", await page.content());
    console.log("FAIL", name, error.message, "\ncalls", JSON.stringify(calls).slice(0, 1500));
    process.exit(1);
  }
};
const label = (name) => page.locator(`[aria-label="${name}"]`);
const words = () => page.evaluate(() => document.body.innerText);

/** Sends a question and says yes to every call until the model is done. Returns the names of the tools it was asked about. */
async function ask(question) {
  await label("Chat input").first().click();
  await page.keyboard.insertText(question);
  await page.keyboard.press("Enter");
  const end = Date.now() + 240_000;
  let yes = 0;
  for (let quiet = 0; quiet < 4;) {
    assert.ok(Date.now() < end, "an answer in time");
    await wait(1500);
    const button = page.getByRole("button", { name: /^(proceed|allow|continue|run|approve|yes)/i }).first();
    if (await button.isVisible().catch(() => false)) {
      if (!yes++) { await shot("ask-first"); writeFileSync("out/ask.html", await page.content()); }
      await button.click();
      quiet = 0;
    } else quiet = await label("Send").first().isVisible().catch(() => false) ? quiet + 1 : 0;
  }
  return yes;
}

await step("the app opens a chat with a model", async () => {
  const news = page.getByText("Introducing: LM Link");
  // The cross of the news bubble has no name, so it is found by its place
  const place = await news.boundingBox();
  if (place) await page.mouse.click(place.x + 344, place.y + place.height / 2);
  await page.getByText("New chat", { exact: true }).first().click();
  await label("Model picker").first().click();
  await page.getByText("Qwen3 1.7B", { exact: true }).first().click();
  await page.getByRole("button", { name: /^Load Model/ }).click();
  await page.waitForFunction(() => !document.body.innerText.includes("Pick a model") && !document.body.innerText.includes("Loading"), undefined, { timeout: 120_000 });
});
const panel = page.locator("li, ul > div").filter({ hasText: "automatio/web" }).last();
await step("the plugin is in the list, with its settings", async () => {
  await label("Show Sidebar").first().click();
  await label("Integrations").first().click();
  await page.getByText("automatio/web", { exact: true }).first().click();
  await page.getByPlaceholder("Your key").waitFor();
  await page.getByText("read_web_page", { exact: true }).first().waitFor();
  for (const word of ["Search results", "Page length", "Automatio API key", "web_search", "read_web_page"]) assert.ok((await words()).includes(word), word);
  await panel.getByRole("switch").first().click();
  await shot("panel");
});
const QUESTION = "When does the Harbour Library in Tornby open on Mondays? Call web_search, then read_web_page with the first result, then answer. /no_think";
await step("without a key nothing is sent, and the reason is shown", async () => {
  const yes = await ask(QUESTION);
  await shot("no-key");
  console.log("     asked", yes, "times;", (await words()).slice(-900).replace(/\n+/g, " / "));
  assert.equal(calls.length, 0);
});
await step("with a key the model searches, reads and answers", async () => {
  await page.getByPlaceholder("Your key").fill(KEY);
  await page.keyboard.press("Tab");
  await wait(2000);
  await label("New").first().click();
  await wait(2000);
  const yes = await ask(QUESTION);
  await shot("answer");
  console.log("     asked", yes, "times;", (await words()).slice(-900).replace(/\n+/g, " / "));
  console.log("     calls", JSON.stringify(calls));
  assert.ok(yes >= 2, "LM Studio asked before each call");
  assert.ok(calls.every((call) => call.good && call.agent === "automatio-lmstudio"));
  assert.deepEqual([...new Set(calls.map((call) => call.path))], ["web_search", "web_read_url"]);
  assert.match(await words(), /0?7:40/);
});
console.log("all ok");
process.exit(0);
