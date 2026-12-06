import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// E2E tests use the API's .env (DATABASE_URL, JWT_SECRET, ...). In CI the variables come from the workflow.
config({ path: fileURLToPath(new URL('../../apps/api/.env', import.meta.url)), quiet: true });

// Tests call login/signup many times a minute; the real limit is tested separately.
process.env.AUTH_RATE_LIMIT = '10000';

// Uploaded files stay in memory during tests.
process.env.STORAGE_DRIVER = 'memory';

// WhatsApp messages are kept in memory; the queue runs on the test database.
process.env.MESSAGING_DRIVER = 'memory';
