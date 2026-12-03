export const PROVIDER_ID = "clawmesh-compute";

const LOCAL_AUTH_MARKER = "custom-local";
const MODEL_ID = /^[A-Za-z0-9._:/-]{1,256}$/;

function getHostShare(config) {
  const entry = config.plugins?.entries?.[PROVIDER_ID];
  const options = entry?.config;
  if (entry?.enabled !== true || options?.shareHostCompute !== true) {
    return null;
  }

  const { port = 9337, modelId, contextWindow = 4096, maxTokens = 512 } = options;
  if (
    !Number.isInteger(port) || port < 1 || port > 65535 ||
    typeof modelId !== "string" || !MODEL_ID.test(modelId) ||
    modelId === "mesh" || modelId === "auto" ||
    !Number.isInteger(contextWindow) || contextWindow < 1024 ||
    !Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens >= contextWindow
  ) {
    return null;
  }

  return { baseUrl: `http://127.0.0.1:${port}/v1`, modelId, contextWindow, maxTokens };
}

export async function discoverHostModel(config, fetchModels = fetch) {
  const share = getHostShare(config);
  if (!share) {
    return null;
  }

  let rows;
  try {
    const response = await fetchModels(`${share.baseUrl}/models`, {
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      return null;
    }
    const result = await response.json();
    rows = result?.data;
  } catch {
    return null;
  }

  if (!Array.isArray(rows) || !rows.some((row) => row?.id === share.modelId)) {
    return null;
  }

  return {
    provider: {
      baseUrl: share.baseUrl,
      api: "openai-completions",
      auth: "none",
      models: [{
        id: share.modelId,
        name: `${share.modelId} (Gateway host)`,
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: share.contextWindow,
        maxTokens: share.maxTokens,
      }],
    },
  };
}

export default {
  id: PROVIDER_ID,
  label: "ClawMesh Compute",
  auth: [],
  resolveSyntheticAuth({ config, providerConfig }) {
    const share = getHostShare(config ?? {});
    if (!share || (providerConfig?.baseUrl && providerConfig.baseUrl !== share.baseUrl)) {
      return;
    }
    return { apiKey: LOCAL_AUTH_MARKER, source: "ClawMesh loopback", mode: "api-key" };
  },
  catalog: {
    order: "late",
    async run({ config }) {
      const current = await discoverHostModel(config);
      if (current) {
        return current;
      }

      // An absent provider lets OpenClaw keep its previously generated catalog.
      // Return an empty catalog so a refresh withdraws the old model.
      return {
        provider: {
          baseUrl: getHostShare(config)?.baseUrl ?? "http://127.0.0.1:9337/v1",
          api: "openai-completions",
          models: [],
        },
        outcomes: [{ provider: PROVIDER_ID, status: "unavailable" }],
      };
    },
  },
};
