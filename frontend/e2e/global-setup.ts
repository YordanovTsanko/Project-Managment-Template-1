import { execSync } from 'node:child_process';

/** Drops and re-seeds the dedicated E2E database so every run starts from the same state. */
export default function globalSetup() {
  const uri = process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/planora_e2e';
  if (!/e2e|test/i.test(uri)) throw new Error(`Refusing to wipe a non-test database: ${uri}`);
  execSync('npx tsx src/scripts/seed.ts --fresh', {
    cwd: '../backend',
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      MONGODB_URI: uri,
      JWT_ACCESS_SECRET: 'e2e-access-secret-e2e-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'e2e-refresh-secret-e2e-refresh-secret-0123456789',
      BCRYPT_ROUNDS: '8',
      LOG_LEVEL: 'warn',
    },
  });
}
