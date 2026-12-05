// Entry point (Vercel in T-109, `pnpm dev` locally on port 4000). The environment is validated
// before NestJS starts: a missing or invalid variable stops the API (specs 6.3, 9.2).
import 'reflect-metadata';

import { createApp } from './app.factory.js';
import { parseEnv } from './common/config/env.js';

const config = parseEnv(process.env);
const app = await createApp(config);
await app.listen(config.PORT);
