// Μια έκδοση που δεν ανοίγει σε κινητό χωρίς ίντερνετ: κάθε αρχείο κώδικα πρέπει να είναι στη λίστα του sw.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8');
const src = readdirSync(new URL('src/', root), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`);
const files = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('sw.js: όλα τα αρχεία του src, και κανένα που δεν υπάρχει', () => {
  assert.deepEqual(src.filter((f) => !files.includes(f)), []); assert.deepEqual(files.filter((f) => f !== './' && !existsSync(new URL(f, root))), []);
});
test('κάθε import δείχνει σε αρχείο που υπάρχει', () => {
  for (const f of src) for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) assert.ok(existsSync(new URL(m[1], new URL(f, root))), `${f} → ${m[1]}`);
});
test('σύνταξη όλων των αρχείων', () => { for (const f of [...src, 'sw.js']) execFileSync(process.execPath, ['--check', new URL(f, root).pathname], { stdio: 'pipe' }); });
test('έκδοση και CACHE υπάρχουν', () => { assert.match(read('src/config.js'), /VERSION = '\d+\.\d{3}'/); assert.match(read('sw.js'), /CACHE = 'oikonomika-v\d+'/); });

test('styles.css: η σκέτη κλάση «done» δεν έχει δικό της στυλ (τη φοράνε και οι μέρες στο ημερολόγιο του μαθητή)', () => {
  const css = read('styles.css');
  assert.equal(/(^|[},]\s*)\.done\s*[{,]/m.test(css), false);
});

test('μήνυμα κάτω μόνο όταν κάτι δεν πάει καλά ή έχει κουμπί: το «έγινε ✓» πάει στο ui.ok()', () => {
  const bad = [];
  for (const f of src) for (const m of read(f).matchAll(/\.toast\((['`])((?:(?!\1).)*)\1([^\n]{0,160})/g)) if (/[✓✅]/.test(m[2]) && !/label:/.test(m[3])) bad.push(`${f}: ${m[2]}`);
  assert.deepEqual(bad, []);
});
