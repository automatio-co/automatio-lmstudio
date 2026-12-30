const SERVICE = "https://automatio.ai/api/v1/tools";
const LONGEST_MS = 90_000;

export interface SearchResult { title: string; url: string; description?: string }

/** Calls a tool of the service. Every failure becomes a sentence that the person and the model can use. */
async function call<T>(tool: string, body: Record<string, string>, key: string, signal: AbortSignal): Promise<T> {
  if (!key) throw new Error("The Automatio API key is missing. The person adds it in LM Studio, in the settings of this plugin, or as AUTOMATIO_API_KEY on a server.");
  let response: Response;
  try {
    response = await fetch(`${SERVICE}/${tool}`, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": "automatio-lmstudio" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(LONGEST_MS)]),
    });
  } catch {
    signal.throwIfAborted();
    throw new Error("automatio.ai did not answer.");
  }
  const answer = await response.json().catch(() => ({})) as { data?: T; error?: string; remedy?: { action?: string } };
  if (response.ok && answer.data) return answer.data;
  throw new Error([answer.error ?? `automatio.ai answered ${response.status}.`, answer.remedy?.action].filter(Boolean).join(" "));
}

export async function search(query: string, count: number, key: string, signal: AbortSignal) {
  const { results } = await call<{ results: SearchResult[] }>("web_search", { query }, key, signal);
  return results.slice(0, count).map(({ title, url, description }) => ({ title, url, description }));
}

/** One part of a page, and where the next part starts */
export function part(content: string, start: number, length: number) {
  const end = Math.min(content.length, start + length);
  return { text: content.slice(start, end), length: content.length, next: end < content.length ? end : undefined };
}

export async function readPage(address: string, key: string, signal: AbortSignal) {
  const url = address.includes("://") ? address : `https://${address}`;
  const { content } = await call<{ content: string }>("web_read_url", { url }, key, signal);
  return content;
}
