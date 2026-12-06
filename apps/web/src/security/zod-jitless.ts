// Zod 4 probes `new Function('')` when it builds an object schema, to compile fast validators. The
// page CSP refuses eval (D-49): the probe is caught but still raises a CSP violation on every visit.
// `jitless` skips the probe. Imported first by instrumentation-client.ts, before any schema is built.
import { config } from 'zod';

config({ jitless: true });
