import { tool, type ToolsProviderController } from "@lmstudio/sdk";
import { z } from "zod";
import { configSchematics, globalConfigSchematics } from "./config.ts";
import { part, readPage, search } from "./service.ts";

const KEEP_PAGES = 5;

export async function toolsProvider(ctl: ToolsProviderController) {
  // LM Studio without a window has no place for the settings of a plugin, so a server gives the key in its environment
  const key = () => ctl.getGlobalPluginConfig(globalConfigSchematics).get("apiKey").trim() || (process.env.AUTOMATIO_API_KEY ?? "").trim();
  const config = () => ctl.getPluginConfig(configSchematics);
  /** Pages this chat has read, so that the next part of a long page is not fetched and paid again */
  const pages = new Map<string, string>();

  return [
    tool({
      name: "web_search",
      description: "Searches the web. Returns the title, the address and a short description of each result. Read a result with read_web_page before you rely on it.",
      parameters: { query: z.string().min(1).describe("What to search for, in the words a search engine understands") },
      implementation: async ({ query }, { status, signal }) => {
        status(`Searching the web for "${query}"`);
        try {
          const results = await search(query, config().get("results"), key(), signal);
          status(`${results.length} results`);
          return results.length ? results : "Nothing was found.";
        } catch (error) {
          return `Error: ${(error as Error).message}`;
        }
      },
    }),
    tool({
      name: "read_web_page",
      description: "Opens a web page and returns its text without menus and ads. A long page comes in parts: next_start in the result is where the next part starts.",
      parameters: {
        url: z.string().min(4).describe("Address of the page"),
        start: z.number().int().min(0).optional().describe("Leave it out for the beginning of the page. For the next part use next_start of the last result"),
      },
      implementation: async ({ url, start = 0 }, { status, signal }) => {
        try {
          let content = pages.get(url);
          if (content === undefined) {
            status(`Reading ${url}`);
            content = await readPage(url, key(), signal);
            pages.set(url, content);
            if (pages.size > KEEP_PAGES) pages.delete(pages.keys().next().value!);
          }
          const { text, length, next } = part(content, start, config().get("pageLength"));
          status(`Read ${url}, characters ${start} to ${start + text.length} of ${length}`);
          return { url, text, ...(next && { next_start: next, characters_of_the_page: length }) };
        } catch (error) {
          return `Error: ${(error as Error).message}`;
        }
      },
    }),
  ];
}
