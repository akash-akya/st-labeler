import { loadConfig } from "./config";
import { createServer } from "./server";

const configResult = await loadConfig(Bun.argv, process.env);

if (!configResult.ok) {
  console.error(`[config] ${configResult.error.message}`);

  if (configResult.error.details) {
    console.error(configResult.error.details);
  }

  process.exit(1);
}

const serverResult = await createServer(configResult.value);

if (!serverResult.ok) {
  console.error(`[server] ${serverResult.error.message}`);

  if (serverResult.error.details) {
    console.error(serverResult.error.details);
  }

  process.exit(1);
}

Bun.serve({
  fetch: serverResult.value.app.fetch,
  hostname: configResult.value.host,
  port: configResult.value.port,
});

console.log(
  `Review tool listening at http://${configResult.value.host}:${configResult.value.port} for ${configResult.value.manifestPath}`,
);
