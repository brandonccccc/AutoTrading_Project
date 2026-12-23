import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

test('앱 파일이 바뀌면 서비스 워커의 버전도 바뀐다', () => {
  const source = read('sw.js').toString();
  const list = source.match(/const FILES = \[([\s\S]*?)\];/)[1];
  const files = [...list.matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(read(file));
  const expected = hash.digest('hex').slice(0, 10);
  assert.equal(source.match(/const VERSION = '(\w+)'/)?.[1], expected, `sw.js의 VERSION을 '${expected}'로 바꾸세요.`);
});
