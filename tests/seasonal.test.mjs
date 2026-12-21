import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// 季節・見頃データ（src/pages/seasonal.ts の ENTRIES）の形式を検証する。
// 見頃時期は「例年の目安」であり、ここでは月・都道府県コード等の妥当性だけを見る。
test('seasonal entries', async () => {
  const source = await readFile(new URL('../src/pages/seasonal.ts', import.meta.url), 'utf8');
  const entryRe = /\{\s*spotId:\s*'([^']+)',\s*name:\s*'([^']+)',\s*prefectureCode:\s*'(\d{2})',\s*genre:\s*'([^']+)',\s*season:\s*'([^']+)',\s*startMonth:\s*(\d+),\s*endMonth:\s*(\d+),\s*note:\s*'([^']+)',\s*sourceName:\s*'([^']+)',\s*sourceUrl:\s*'(https:\/\/[^']+)'(?:,\s*verifiedAt:\s*'\d{4}-\d{2}-\d{2}')?\s*\}/g;
  const entries = [...source.matchAll(entryRe)];
  assert.ok(entries.length >= 53, `見頃データが少なすぎます: ${entries.length}件`);
  const seen = new Set();
  for (const [, spotId, name, code, genre, , start, end] of entries) {
    const label = `${name} (${spotId})`;
    const pref = Number(code);
    assert.ok(pref >= 1 && pref <= 47, `${label}: prefectureCode が不正`);
    for (const month of [Number(start), Number(end)]) {
      assert.ok(month >= 1 && month <= 12, `${label}: 月が不正 (${month})`);
    }
    const key = `${name}|${genre}`;
    assert.ok(!seen.has(key), `${label}: 同じスポット・ジャンルが重複`);
    seen.add(key);
  }
  // AI旅行コース連携用の seasonalFor が公開されていること
  assert.match(source, /export function seasonalFor\(/);
});
