import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const STATUSES = ['official', 'verified', 'community', 'estimated', 'unverified', 'expired'];
const EVENT_CATEGORIES = ['祭り', 'イルミネーション', '花火', '伝統行事', '展示・公演', 'スポーツ', 'グルメ', 'その他'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/;

async function load(file, key) {
  const url = new URL(`../public/data/${file}`, import.meta.url);
  const data = JSON.parse(await readFile(url, 'utf8'));
  const items = Array.isArray(data) ? data : data[key];
  assert.ok(Array.isArray(items) && items.length > 0, `${file}: 配列が空か不正です`);
  return items;
}

const isFilled = (v) => typeof v === 'string' && v.trim() !== '';

function assertDate(value, label) {
  assert.ok(typeof value === 'string' && DATE_RE.test(value), `${label}: 日付形式が不正 (${value})`);
  const day = value.slice(0, 10);
  const d = new Date(`${day}T00:00:00Z`);
  assert.ok(!Number.isNaN(d.getTime()) && d.toISOString().startsWith(day), `${label}: 存在しない日付 (${value})`);
}

function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function assertCommon(items, file) {
  const ids = new Set();
  for (const item of items) {
    const label = `${file} id=${item.id}`;
    for (const key of ['id', 'name', 'category']) {
      assert.ok(isFilled(String(item[key] ?? '')), `${label}: ${key} がありません`);
    }
    const code = Number(item.prefectureCode);
    assert.ok(Number.isInteger(code) && code >= 1 && code <= 47, `${label}: prefectureCode が不正`);
    assert.ok(!ids.has(item.id), `${label}: id が重複`);
    ids.add(item.id);
    assert.ok(STATUSES.includes(item.status), `${label}: status が不正`);
    if (item.verifiedAt != null) assertDate(item.verifiedAt, `${label} verifiedAt`);
    for (const key of ['officialUrl', 'sourceUrl']) {
      if (item[key] != null) assert.ok(isHttpUrl(item[key]), `${label}: ${key} が不正`);
    }
    if (item.status === 'verified' || item.status === 'official') {
      assert.ok(isFilled(item.verifiedAt), `${label}: verifiedAt が必須`);
      assert.ok(isHttpUrl(item.officialUrl) || isHttpUrl(item.sourceUrl), `${label}: URLが必須`);
    }
  }
}

test('sample-events.json', async () => {
  const events = await load('sample-events.json', 'events');
  assertCommon(events, 'sample-events.json');
  for (const e of events) {
    const label = `id=${e.id}`;
    assert.ok(isFilled(e.municipality), `${label}: municipality がありません`);
    assert.ok(EVENT_CATEGORIES.includes(e.category), `${label}: category が不正`);
    for (const key of ['venue', 'endAt', 'price', 'officialUrl', 'sourceUrl', 'verifiedAt']) {
      assert.ok(e[key] === null || typeof e[key] === 'string', `${label}: ${key} は文字列かnull`);
    }
    assertDate(e.startAt, `${label} startAt`);
    if (e.endAt === null) continue;
    assertDate(e.endAt, `${label} endAt`);
    const length = Math.min(e.startAt.length, e.endAt.length);
    assert.ok(e.endAt.slice(0, length) >= e.startAt.slice(0, length), `${label}: endAt < startAt`);
  }
});

test('sample-spots.json', async () => {
  assertCommon(await load('sample-spots.json', 'spots'), 'sample-spots.json');
});
