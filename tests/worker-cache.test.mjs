import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';

/** D1の代わりにクエリ本数を数えるモック。読み取り削減の回帰確認用。 */
function mockEnv() {
  const queries = [];
  const DB = {
    prepare(sql) {
      queries.push(sql);
      const stmt = {
        bind() { return stmt; },
        async first() {
          if (sql.includes('COUNT(*) AS total')) return { total: 0, averageRating: null };
          return { n: 3 };
        },
        async all() {
          if (sql.includes('GROUP BY prefecture_code')) {
            return { results: [{ code: '01', n: 2 }, { code: '13', n: 5 }] };
          }
          if (sql.includes('GROUP BY category')) {
            return { results: [{ category: '観光名所', n: 7 }] };
          }
          return { results: [{ id: 'spot-1', name: 'テスト' }] };
        },
        async run() { return { meta: { changes: 1 } }; },
      };
      return stmt;
    },
  };
  return { env: { DB, ALLOWED_ORIGIN: 'https://example.pages.dev' }, queries };
}

const get = (env, path) => worker.fetch(
  new Request(`https://api.example.workers.dev${path}`), env, { waitUntil() {} },
);

test('statsは総数を集計合計で返し、2回目はキャッシュでDBを読まない', async () => {
  const { env, queries } = mockEnv();
  const first = await get(env, '/api/stats');
  assert.equal(first.status, 200);
  assert.match(first.headers.get('cache-control'), /^public, max-age=3600/);
  const body = await first.json();
  assert.equal(body.total, 7);
  assert.equal(queries.length, 2); // 都道府県別＋カテゴリ別のみ（総数COUNTなし）
  const second = await get(env, '/api/stats');
  assert.equal(second.status, 200);
  assert.equal((await second.json()).total, 7);
  assert.equal(queries.length, 2); // キャッシュ命中で追加クエリなし
});

test('sample取得は全件COUNTを省略しtotalはnull、2回目はキャッシュ', async () => {
  const { env, queries } = mockEnv();
  const first = await get(env, '/api/spots?sample=1&limit=6');
  assert.equal(first.status, 200);
  assert.match(first.headers.get('cache-control'), /^public, max-age=300/);
  assert.equal((await first.json()).total, null);
  assert.equal(queries.length, 1);
  assert.ok(!queries[0].includes('COUNT'));
  await get(env, '/api/spots?limit=6&sample=1'); // パラメータ順が違っても同じキー
  assert.equal(queries.length, 1);
});

test('口コミ一覧はキャッシュせずno-storeのまま', async () => {
  const { env, queries } = mockEnv();
  const first = await get(env, '/api/reviews?spotId=spot-1');
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  const count = queries.length;
  await get(env, '/api/reviews?spotId=spot-1');
  assert.ok(queries.length > count);
});
