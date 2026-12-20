import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// アニメ・聖地データ（src/pages/works.ts の WORKS）の形式を検証する。
// 公式に確認されていない場所は確認状況の明示が必須のため、空欄を許さない。
test('works entries', async () => {
  const source = await readFile(new URL('../src/pages/works.ts', import.meta.url), 'utf8');
  const entryRe = /title:\s*'([^']+)',\s*workType:\s*'([^']+)',\s*year:\s*(\d+),\s*prefectureCode:\s*'(\d{2})',\s*area:\s*'([^']+)',\s*description:\s*'([^']+)',\s*confirmation:\s*'([^']+)'/g;
  const entries = [...source.matchAll(entryRe)];
  assert.ok(entries.length >= 12, `聖地データが少なすぎます: ${entries.length}件`);
  const seen = new Set();
  for (const [, title, , year, code, area, , confirmation] of entries) {
    const pref = Number(code);
    assert.ok(pref >= 1 && pref <= 47, `${title}: prefectureCode が不正`);
    assert.ok(Number(year) >= 1900 && Number(year) <= 2100, `${title}: year が不正`);
    assert.ok(confirmation.length > 0, `${title}: 確認状況が空`);
    const key = `${title}|${area}`;
    assert.ok(!seen.has(key), `${title}: 同じ作品・地域が重複`);
    seen.add(key);
  }
  // AI旅行コース連携用の worksFor が公開されていること
  assert.match(source, /export function worksFor\(/);
});
