#!/usr/bin/env node
/**
 * §32 — build-time PWA validation.
 * Fails the pipeline if the manifest, service worker or icons are missing,
 * or if the built output accidentally contains secret-looking material.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const problems = [];

const required = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'offline.html',
  'config.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

for (const f of required) {
  if (!existsSync(join(dist, f))) problems.push(`missing file: ${f}`);
}

if (existsSync(join(dist, 'manifest.webmanifest'))) {
  const m = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
  if (m.display !== 'standalone') problems.push('manifest.display must be "standalone"');
  if (!m.name || !m.short_name) problems.push('manifest name/short_name missing');
  if (!Array.isArray(m.icons) || m.icons.length < 2) problems.push('manifest needs at least 2 icons');
  const has512 = (m.icons ?? []).some((i) => String(i.sizes).includes('512'));
  const hasMaskable = (m.icons ?? []).some((i) => String(i.purpose ?? '').includes('maskable'));
  if (!has512) problems.push('manifest missing a 512x512 icon');
  if (!hasMaskable) problems.push('manifest missing a maskable icon');
  if (!m.start_url) problems.push('manifest missing start_url');
}

if (existsSync(join(dist, 'index.html'))) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  if (!/viewport-fit=cover/.test(html)) problems.push('index.html missing viewport-fit=cover (iPhone safe area)');
  if (!/rel="manifest"/.test(html)) problems.push('index.html missing manifest link');
  if (!/apple-touch-icon/.test(html)) problems.push('index.html missing apple-touch-icon');
}

// Secret scan over the whole build output.
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bghp_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}/,
  /"private_key"\s*:\s*"-----BEGIN/,
  /postgres(?:ql)?:\/\/[^\s"']*:[^\s"']*@/,
];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) {
      walk(p);
      continue;
    }
    if (!/\.(js|json|html|css|webmanifest|txt|map)$/i.test(entry)) continue;
    const content = readFileSync(p, 'utf8');
    for (const re of SECRET_PATTERNS) {
      if (re.test(content)) problems.push(`possible secret material in ${p}`);
    }
  }
}
if (existsSync(dist)) walk(dist);

if (problems.length > 0) {
  console.error('PWA validation failed:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('PWA validation passed: manifest, service worker, icons, safe-area and secret scan OK');
