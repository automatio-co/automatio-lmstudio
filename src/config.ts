import { createConfigSchematics } from "@lmstudio/sdk";

export const globalConfigSchematics = createConfigSchematics()
  .field("apiKey", "string", {
    displayName: "Automatio API key",
    subtitle: "Make one at automatio.ai, Integrations, API keys. A search or a page costs 1 credit.",
    isProtected: true,
    placeholder: "Your key",
  }, "")
  .build();

export const configSchematics = createConfigSchematics()
  .field("results", "numeric", {
    displayName: "Search results",
    subtitle: "How many results the model gets for one search",
    int: true,
    min: 1,
    max: 10,
    slider: { min: 1, max: 10, step: 1 },
  }, 5)
  .field("pageLength", "numeric", {
    displayName: "Page length",
    subtitle: "How many characters of a page the model gets at once. It can ask for the next part. 4 characters are about 1 token.",
    int: true,
    min: 1000,
    max: 60000,
    slider: { min: 1000, max: 60000, step: 1000 },
  }, 8000)
  .build();
