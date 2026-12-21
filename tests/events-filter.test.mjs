import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// イベント画面の「開催中のみ」絞り込みとURL引き継ぎ（ongoing=1）が残っていること。
test('events ongoing filter', async () => {
  const source = await readFile(new URL('../src/pages/events.ts', import.meta.url), 'utf8');
  assert.match(source, /開催中のみ/);
  assert.match(source, /params\.get\('ongoing'\) === '1'/);
  assert.match(source, /ongoing\.addEventListener\('change', update\)/);
  const transport = await readFile(new URL('../src/pages/transport.ts', import.meta.url), 'utf8');
  for (const name of ['東武鉄道', '小田急電鉄', '京阪電車', '阪神電車', '南海電鉄']) {
    assert.ok(transport.includes(name), `交通リンクに${name}がない`);
  }
});
