import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const schemaPath = path.join(backendRoot, 'prisma', 'schema.prisma');
const envPath = path.join(backendRoot, '.env');

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  if (fs.existsSync(envPath)) {
    const rawEnv = fs.readFileSync(envPath, 'utf8');
    const match = rawEnv.match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)["']?/m);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  // Ensure Prisma CLI commands (e.g. `prisma db push`) have a fallback URL if no DB env var is configured yet
  if (!fs.existsSync(envPath)) {
    fs.writeFileSync(envPath, 'DATABASE_URL="file:./dev.db"\n', 'utf8');
  }
  return 'file:./dev.db';
}

const dbUrl = resolveDatabaseUrl();
const targetProvider = /^postgres(ql)?:\/\//i.test(dbUrl) ? 'postgresql' : 'sqlite';

const schema = fs.readFileSync(schemaPath, 'utf8');
const updated = schema.replace(
  /(datasource\s+db\s*\{[\s\S]*?provider\s*=\s*")[^"]+(")/,
  `$1${targetProvider}$2`
);

if (updated !== schema) {
  fs.writeFileSync(schemaPath, updated, 'utf8');
}

console.log(`[Prisma] Configured datasource provider="${targetProvider}" for build.`);
