# ClawMesh Compute

ClawMesh Compute is a community provider plugin for OpenClaw 2026.12.1. It exposes one explicitly selected text model from a Mesh LLM server on the Gateway host. The server and its model are operator-managed. Installing the plugin starts no server and downloads no model.

## Host setup

1. On the Gateway host, start Mesh LLM in local-model-only mode with a GGUF you already have. Keep its API bound to loopback.

   ```sh
   mesh-llm serve --local-model-only --gguf /absolute/path/to/model.gguf --port 9337
   curl http://127.0.0.1:9337/v1/models
   ```

2. Clone this repository, run `npm pack` from the checkout, and install the archive locally with `openclaw plugins install ./clawmesh-compute-0.1.0.tgz`.
3. Opt in by merging this entry into `plugins.entries`. Set `modelId` to an exact ID from the local server. Match the context and output limits to the serving configuration.

   ```json
   {
     "plugins": {
       "entries": {
         "clawmesh-compute": {
           "enabled": true,
           "config": {
             "shareHostCompute": true,
             "port": 9337,
             "modelId": "local-gguf/sha256-example",
             "contextWindow": 4096,
             "maxTokens": 512
           }
         }
       }
     }
   }
   ```

4. Run an agent turn with the exact reference to initialize the provider in the running Gateway. Review the agent's configured fallbacks if this model must be its only inference path.

   ```sh
   openclaw agent --agent main --model "clawmesh-compute/<model-id>" --message "Hello"
   openclaw models list --all --provider clawmesh-compute --refresh
   ```

   Replace `<model-id>` with the exact ID from step 1. On OpenClaw 2026.12.1, the picker may remain empty until the first explicit turn or until the route is selected in agent settings.

The plugin hides the generic `mesh` and `auto` routes. To withdraw the model, set `shareHostCompute` to `false`, remove the model from any agent defaults or fallbacks, and refresh the catalog. OpenClaw can still show a configured default in its picker after the route has stopped accepting turns. If OpenClaw reports that it saved the change but could not apply it, stop the Mesh process and restart the Gateway before relying on the new setting.

## Multiplayer

Only the host provider is available. Member contribution needs the revocable Gateway lifetime capability proposed in [OpenClaw #211651](https://github.com/openclaw/openclaw/issues/211651). Product scope and the separate remote inference smoke are in [#211633](https://github.com/openclaw/openclaw/issues/211633).

## Tests

`npm test` exercises opt-in, exact model selection, local authentication, and catalog withdrawal. Tests use Node's test runner with no additional dependencies. The [Windows Gateway smoke](verification/host-smoke.json) records the package, model, and observed outcomes.
