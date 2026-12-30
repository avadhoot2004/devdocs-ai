import 'dotenv/config';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';

function startServer(): void {
  const config = parseEnv(process.env);
  const app = createApp(config);

  app.listen(config.PORT, () => {
    console.log(`DevDocs AI backend listening on http://localhost:${config.PORT} (${config.NODE_ENV})`);
  });
}

try {
  startServer();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to start server: ${message}`);
  process.exit(1);
}
