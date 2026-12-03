import assert from "node:assert/strict";
import test from "node:test";
import provider, { discoverHostModel, PROVIDER_ID } from "../provider.js";

const model = "local-gguf/sha256-example";
const enabled = { shareHostCompute: true, modelId: model, port: 9555 };

function config(options, pluginEnabled = true) {
  return { plugins: { entries: { [PROVIDER_ID]: { enabled: pluginEnabled, config: options } } } };
}

test("installation, discovery, and invalid config do not contact Mesh before opt-in", async () => {
  let requests = 0;
  const neverFetch = () => { requests += 1; };
  for (const value of [
    {},
    config({ modelId: model }),
    config(enabled, false),
    config({ ...enabled, port: "example.test" }),
    config({ ...enabled, modelId: "mesh" }),
    config({ ...enabled, modelId: "auto" }),
    config({ ...enabled, maxTokens: 4096 }),
  ]) {
    assert.equal(await discoverHostModel(value, neverFetch), null);
    assert.equal(requests, 0);
  }
});

test("discovery exposes only the selected host model over loopback", async () => {
  const result = await discoverHostModel(config(enabled), (url, options) => {
    assert.equal(url, "http://127.0.0.1:9555/v1/models");
    assert.equal(options.redirect, "error");
    return Response.json({ data: [{ id: "mesh" }, { id: model }, { id: "other-model" }] });
  });

  assert.equal(result.provider.baseUrl, "http://127.0.0.1:9555/v1");
  assert.equal(result.provider.api, "openai-completions");
  assert.equal(result.provider.auth, "none");
  assert.deepEqual(result.provider.models.map(({ id }) => id), [model]);
});

test("synthetic auth is available only for the opted-in loopback route", () => {
  const resolve = provider.resolveSyntheticAuth;
  assert.equal(resolve({ config: config(enabled, false) }), undefined);
  assert.equal(resolve({ config: config({ ...enabled, shareHostCompute: false }) }), undefined);
  assert.equal(resolve({
    config: config(enabled),
    providerConfig: { baseUrl: "https://example.test/v1" },
  }), undefined);
  assert.equal(resolve({
    config: config(enabled),
    providerConfig: { baseUrl: "http://127.0.0.1:9555/v1" },
  })?.apiKey, "custom-local");
});

test("a missing or unhealthy host model has no fallback", async () => {
  for (const fetchModels of [
    () => Response.json({ data: [{ id: "mesh" }] }),
    () => Response.json({ data: "invalid" }),
    () => new Response("{", { status: 200 }),
    () => new Response(null, { status: 503 }),
    () => { throw new Error("offline"); },
  ]) {
    assert.equal(await discoverHostModel(config(enabled), fetchModels), null);
  }
});

test("refresh withdraws previously listed models when sharing is off", async () => {
  const result = await provider.catalog.run({ config: config({ ...enabled, shareHostCompute: false }) });
  assert.deepEqual(result.provider.models, []);
  assert.deepEqual(result.outcomes, [{ provider: PROVIDER_ID, status: "unavailable" }]);
});
