# Web search and page reading, by Automatio

A local model knows nothing about last week. This plugin gives it two tools:

| Tool | What the model gets |
|---|---|
| `web_search` | title, address and a short description of the results for its words |
| `read_web_page` | the text of a page as Markdown. A long page comes in parts, so it does not fill the context |

Example: switch the plugin on in a chat with a model that can use tools, and ask `When does the Vienna State Opera play in January? Search the web and read a page before you answer.`

[A picture of such a chat](https://github.com/automatio-co/automatio-lmstudio/blob/main/store/answer.png)

## Before the first use

1. Make an account at [automatio.ai](https://automatio.ai). It is a paid service. A new account has free credits and needs no card. A search or a page costs 1 credit.
2. Make an API key at [automatio.ai/integrations](https://automatio.ai/integrations?tab=api-keys). Web search and page reading are all it needs to be allowed.
3. Paste the key in the settings of the plugin in LM Studio.

On a server without a window, set `AUTOMATIO_API_KEY` before you start LM Studio:

```sh
AUTOMATIO_API_KEY=... lms daemon up
```

## Settings of a chat

* **Search results**: how many the model gets for one search, 5 at the start.
* **Page length**: how many characters of a page it gets at once, 8,000 at the start, about 2,000 tokens. For a model with a small context choose less. The next part of a page is not paid again.

## What leaves your computer

The words of a search and the address of a page go to automatio.ai with your key, over HTTPS. The model runs on your computer: your chat, your files and the model's answers are not sent. The model writes the search words, and it may take them from your chat. LM Studio shows you every call and asks before it runs one, unless you allowed the tool for good. How Automatio treats what it receives: [privacy](https://automatio.ai/privacy), [terms](https://automatio.ai/terms-of-service).

A web page is written by strangers, and a small model can take a sentence on it for an instruction. Keep that in mind when you also switch on tools that change files.

## Work on it

The code with its tests: [github.com/automatio-co/automatio-lmstudio](https://github.com/automatio-co/automatio-lmstudio)

```sh
npm ci --ignore-scripts
npm run check
npm test                      # Node 24
node tests/app.mjs            # in the real LM Studio app with a small model, see .github/workflows/test.yml
lms dev                       # try it in your own LM Studio
```

MIT license. Help: support@automatio.ai
