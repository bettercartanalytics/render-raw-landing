// Downloads the experiment source from MinIO (SigV4 GET), builds it, runs its entrypoint.
import { createHash, createHmac } from 'crypto';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';

const log = (m) => process.stderr.write('RENDER_EXP_BOOTSTRAP: ' + m + '\n');
const env = (n) => String(process.env[n] || '').trim();
const sha256 = (d) => createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function getObject(endpoint, bucket, key, ak, sk, region = 'us-east-1') {
  return new Promise((resolve, reject) => {
    const base = new URL(endpoint);
    const uri = '/' + [bucket].concat(key.split('/').filter(Boolean)).map(enc).join('/');
    const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const day = now.slice(0, 8);
    const payloadHash = sha256('');
    const headers = { host: base.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': now };
    const signed = Object.keys(headers).sort().join(';');
    const canon = ['GET', uri, '', ...Object.keys(headers).sort().map((h) => h + ':' + headers[h]), '', signed, payloadHash].join('\n');
    const scope = `${day}/${region}/s3/aws4_request`;
    const sts = ['AWS4-HMAC-SHA256', now, scope, sha256(canon)].join('\n');
    const sig = createHmac('sha256', hmac(hmac(hmac(hmac('AWS4' + sk, day), region), 's3'), 'aws4_request')).update(sts).digest('hex');
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=${signed}, Signature=${sig}`;
    const mod = base.protocol === 'https:' ? https : http;
    mod.get({ hostname: base.hostname, port: base.port || undefined, path: uri, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
}

async function main() {
  const endpoint = env('S3_ENDPOINT');
  const bucket = env('S3_BUCKET');
  const key = env('SOURCE_TARBALL_KEY');
  const ak = env('SOURCE_S3_ACCESS_KEY_ID');
  const sk = env('SOURCE_S3_SECRET_ACCESS_KEY');
  if (!endpoint || !bucket || !key || !ak || !sk) throw new Error('missing S3_ENDPOINT, S3_BUCKET, SOURCE_TARBALL_KEY, SOURCE_S3_ACCESS_KEY_ID or SOURCE_S3_SECRET_ACCESS_KEY');
  let res;
  try {
    res = await getObject(endpoint, bucket, key, ak, sk);
  } catch (e) {
    throw new Error(`source download from ${endpoint} failed: ${e && e.code ? e.code : e && e.message}`);
  }
  if (res.status !== 200) throw new Error(`source download from ${new URL(endpoint).host} HTTP ${res.status}`);
  log(`source downloaded ${res.body.length} bytes sha256=${sha256(res.body).slice(0, 16)} via ${new URL(endpoint).host}`);
  fs.writeFileSync('/tmp/src.tar.gz', res.body);
  fs.mkdirSync('/tmp/src', { recursive: true });
  run('tar', ['xzf', '/tmp/src.tar.gz', '-C', '/tmp/src']);
  fs.symlinkSync('/app/node_modules', '/tmp/src/crawler/node_modules');
  run('/app/node_modules/.bin/tsc', ['-p', '/tmp/src/crawler/tsconfig.debug.json']);
  if (!fs.existsSync('/tmp/src/crawler/dist-crawler-debug/debug/worker-debug.js')) throw new Error('worker-debug.js not built');
  fs.cpSync('/tmp/src/crawler/dist-crawler-debug', '/app/dist-crawler-debug', { recursive: true });
  fs.mkdirSync('/app/dist-crawler-debug/src/runners/vendor', { recursive: true });
  fs.copyFileSync('/tmp/src/crawler/src/runners/vendor/memoryExtract.js', '/app/dist-crawler-debug/src/runners/vendor/memoryExtract.js');
  fs.cpSync('/tmp/src/crawler/configs', '/app/config', { recursive: true });
  fs.copyFileSync('/tmp/src/crawler/docker/tls-sidecar.py', '/app/tls-sidecar.py');
  fs.cpSync('/tmp/src/crawler/docker/render-experiment', '/app/render-experiment', { recursive: true });
  fs.rmSync('/tmp/src', { recursive: true, force: true });
  fs.rmSync('/tmp/src.tar.gz', { force: true });
  log('build done; starting experiment entrypoint');
  const child = spawnSync(process.execPath, ['/app/render-experiment/entrypoint.mjs'], { stdio: 'inherit', cwd: '/app' });
  log(`entrypoint exit=${child.status}`);
  process.exitCode = child.status == null ? 1 : child.status;
}

main().catch((e) => { log('failed: ' + String(e && e.message ? e.message : e)); process.exitCode = 1; });
