// .dev.vars 의 로컬 DB 연결값을 환경 변수로 넘겨 wrangler dev 실행 (값은 화면에 출력하지 않음)
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const env = { ...process.env };
for (const line of readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^\s*(CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_[A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
const child = spawn('npx', ['wrangler', 'dev', ...process.argv.slice(2)], { env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
