import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
mkdirSync("out", { recursive: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
let browser;
for (let left = 40; !browser; left--) { try { browser = await chromium.connectOverCDP("http://127.0.0.1:9222"); } catch (error) { if (!left) throw error; await wait(2000); } }
await wait(15000);
let n = 0;
const show = async (name) => { for (const [i, page] of browser.contexts().flatMap((one) => one.pages()).entries()) { await page.screenshot({ path: `out/${++n}-${name}-${i}.png` }).catch((e) => console.log(e.message)); console.log(`== ${name} ${i}`, page.url().slice(0, 100), "\n", (await page.evaluate(() => document.body.innerText)).replace(/\n\s*\n+/g, "\n").slice(0, 1500)); } };
await show("start");
for (const step of (process.env.STEPS ?? "").split("|").filter(Boolean)) {
  const page = browser.contexts()[0].pages()[0];
  const [kind, ...rest] = step.split(":"); const what = rest.join(":");
  try {
    if (kind === "click") await page.getByText(what, { exact: true }).first().click({ timeout: 8000 });
    if (kind === "button") await page.getByRole("button", { name: what }).first().click({ timeout: 8000 });
    if (kind === "key") await page.keyboard.press(what);
    if (kind === "type") await page.keyboard.type(what);
    if (kind === "css") await page.locator(what).first().click({ timeout: 8000 });
    if (kind === "html") writeFileSync(`out/page-${n}.html`, await page.content());
  } catch (error) { console.log("step failed", step, error.message.slice(0, 200)); }
  await wait(2500);
  await show(step.replace(/[^a-z0-9]+/gi, "-").slice(0, 30));
}
process.exit(0);
