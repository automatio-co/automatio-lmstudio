import assert from "node:assert/strict";
import { test } from "node:test";
import { part, readPage, search } from "../src/service.ts";

const never = new AbortController().signal;
const calls: { url: string; init: RequestInit }[] = [];
function answers(status: number, body: unknown) {
  calls.length = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
}

test("a search sends the words and the key to automatio.ai and returns the wanted number of results", async () => {
  answers(200, { data: { results: [1, 2, 3].map((n) => ({ title: `T${n}`, url: `https://example.com/${n}`, description: "d", score: 1 })) } });
  assert.deepEqual(await search("lamps", 2, "k", never), [1, 2].map((n) => ({ title: `T${n}`, url: `https://example.com/${n}`, description: "d" })));
  assert.equal(calls[0]!.url, "https://automatio.ai/api/v1/tools/web_search");
  assert.equal(calls[0]!.init.body, '{"query":"lamps"}');
  assert.equal((calls[0]!.init.headers as Record<string, string>).Authorization, "Bearer k");
});

test("an address without https works", async () => {
  answers(200, { data: { content: "text" } });
  assert.equal(await readPage("example.com", "k", never), "text");
  assert.equal(calls[0]!.init.body, '{"url":"https://example.com"}');
});

test("the parts of a long page follow each other without a gap", () => {
  const page = "abcdefghij";
  assert.deepEqual(part(page, 0, 4), { text: "abcd", length: 10, next: 4 });
  assert.deepEqual(part(page, 8, 4), { text: "ij", length: 10, next: undefined });
  assert.deepEqual(part(page, 50, 4), { text: "", length: 10, next: undefined });
});

test("every failure is a sentence", async () => {
  await assert.rejects(search("x", 1, "", never), /API key is missing/);
  answers(402, { error: "No credits left.", remedy: { action: "Add credits." } });
  await assert.rejects(search("x", 1, "k", never), { message: "No credits left. Add credits." });
  answers(502, "<html>");
  await assert.rejects(search("x", 1, "k", never), { message: "automatio.ai answered 502." });
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(search("x", 1, "k", never), { message: "automatio.ai did not answer." });
});

test("a stop by the person is not told as a failure of the service", async () => {
  const stop = new AbortController();
  globalThis.fetch = async (_url, init) => { stop.abort(); init!.signal!.throwIfAborted(); return new Response(); };
  await assert.rejects(search("x", 1, "k", stop.signal), { name: "AbortError" });
});
