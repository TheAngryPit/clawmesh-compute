import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import provider, { PROVIDER_ID } from "./provider.js";

export default definePluginEntry({
  id: PROVIDER_ID,
  name: "ClawMesh Compute",
  description: "Opt-in Mesh LLM inference from the Gateway host",
  register(api) {
    api.registerProvider(provider);
  },
});
