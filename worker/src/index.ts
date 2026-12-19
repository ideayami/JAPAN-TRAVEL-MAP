/**
 * JAPAN TRAVEL MAP API（Cloudflare Workers + D1）。
 * 原案: Claude（2026-12-17）。
 */
interface D1Result<T> { results: T[]; meta: { changes: number } }
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}
interface Env {
  DB: { prepare(sql: string): D1Statement };
  ALLOWED_ORIGIN: string;
  ADMIN_TOKEN: string;
  IP_HASH_SALT: string;
  IMPORT_SECRET?: string;
}
interface Context { waitUntil(promise: Promise<unknown>): void }
type Body = Record<string, unknown>;

const CATEGORIES = [
  '観光名所', '自然・絶景', '温泉', '神社・寺院', '歴史・文化', 'テーマパーク',
  '動物園・水族館', '美術館・博物館', 'グルメ', 'カフェ', 'ショッピング',
  'アクティビティ', '宿泊施設', 'イベント',
];
const STATUSES = ['official', 'verified', 'community', 'estimated', 'unverified', 'expired'];
const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'hidden', 'reported'];
const PREFECTURE_PATTERN = /^(0[1-9]|[1-3]\d|4[0-7])$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const SPOT_SELECT = `SELECT id, name, category, prefecture_code AS prefectureCode, municipality,
  address, latitude, longitude, description, opening_hours AS openingHours, holiday, price,
  official_url AS officialUrl, source_url AS sourceUrl, verified_at AS verifiedAt, status
  FROM spots`;
const EVENT_SELECT = `SELECT id, name, category, prefecture_code AS prefectureCode, municipality,
  venue, start_at AS startAt, end_at AS endAt, price, official_url AS officialUrl,
  source_url AS sourceUrl, verified_at AS verifiedAt, status
  FROM events`;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function corsHeaders(env: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN.replace(/\/+$/, ''),
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/* D1無料枠（アカウント共通の1日読み取り上限）を守るため、変化の少ないGET応答は
   Workerのメモリとブラウザ側で短時間キャッシュする。口コミ・管理・投稿は対象外（no-store）。
   書き込み成功時は同一Worker内のキャッシュを消す。 */
const CACHE_TTLS: [RegExp, number][] = [
  [/^\/api\/stats$/, 3600],
  [/^\/api\/prefectures$/, 86400],
  [/^\/api\/events$/, 3600],
  [/^\/api\/spots$/, 300],
  [/^\/api\/spots\/[A-Za-z0-9_-]{1,64}$/, 600],
];
const responseCache = new Map<string, { body: string; headers: Headers; expiresAt: number }>();
function cacheTtl(path: string): number {
  for (const [pattern, ttl] of CACHE_TTLS) if (pattern.test(path)) return ttl;
  return 0;
}

function json(env: Env, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(env),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function requireAdmin(request: Request, env: Env): Promise<void> {
  if (!env.ADMIN_TOKEN) throw new HttpError(500, '管理者トークンが未設定です。');
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all(
    [token, env.ADMIN_TOKEN].map(async (text) =>
      new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))),
  );
  let difference = 0;
  for (let i = 0; i < a!.length; i++) difference |= a![i]! ^ b![i]!;
  if (!token || difference !== 0) throw new HttpError(401, '認証できません。');
}

async function readJson(request: Request): Promise<Body> {
  const text = await request.text();
  if (text.length > 2_000_000) throw new HttpError(413, '送信内容が大きすぎます。');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'JSONを解析できません。');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'JSONオブジェクトを送信してください。');
  }
  return data as Body;
}

function optionalText(body: Body, key: string, max: number): string | null {
  const value = body[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${key}は文字列で指定してください。`);
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, `${key}は${max}文字以内にしてください。`);
  return text || null;
}

function requiredText(body: Body, key: string, max: number): string {
  const text = optionalText(body, key, max);
  if (!text) throw new HttpError(400, `${key}は必須です。`);
  return text;
}

function optionalUrl(body: Body, key: string): string | null {
  const text = optionalText(body, key, 500);
  if (text === null) return null;
  try {
    const url = new URL(text);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
  } catch {
    // 下でまとめてエラーにする
  }
  throw new HttpError(400, `${key}はhttpまたはhttpsのURLにしてください。`);
}

function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** 日本時間の YYYY-MM-DD または YYYY-MM-DDTHH:mm */
function dateTime(text: string | null, key: string): string | null {
  if (text === null) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(T([01]\d|2[0-3]):[0-5]\d)?$/.exec(text);
  if (!match || !isDate(match[1]!)) {
    throw new HttpError(400, `${key}は YYYY-MM-DD か YYYY-MM-DDTHH:mm で指定してください。`);
  }
  return text;
}

function todayJst(): string {
  return new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
}

function coordinate(body: Body, key: string, min: number, max: number): number | null {
  const value = body[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new HttpError(400, `${key}は${min}〜${max}の数値にしてください。`);
  }
  return value;
}

/** スポットとイベントに共通する項目の検証 */
function commonFields(body: Body) {
  const id = requiredText(body, 'id', 64);
  if (!ID_PATTERN.test(id)) throw new HttpError(400, 'idは英数字・_・- のみ使えます。');
  const prefectureCode = requiredText(body, 'prefectureCode', 2);
  if (!PREFECTURE_PATTERN.test(prefectureCode)) {
    throw new HttpError(400, 'prefectureCodeは01〜47で指定してください。');
  }
  const status = requiredText(body, 'status', 20);
  if (!STATUSES.includes(status)) throw new HttpError(400, 'statusが不正です。');
  const officialUrl = optionalUrl(body, 'officialUrl');
  const sourceUrl = optionalUrl(body, 'sourceUrl');
  const verifiedAt = optionalText(body, 'verifiedAt', 10);
  const todayJst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  if (verifiedAt && (!isDate(verifiedAt) || verifiedAt > todayJst)) {
    throw new HttpError(400, 'verifiedAtは今日以前の日付（YYYY-MM-DD）にしてください。');
  }
  if ((status === 'official' || status === 'verified')
    && (!verifiedAt || (!officialUrl && !sourceUrl))) {
    throw new HttpError(400, 'official・verifiedには、確認日とURL（公式か出典）が必要です。');
  }
  return {
    id,
    name: requiredText(body, 'name', 100),
    prefectureCode,
    municipality: requiredText(body, 'municipality', 50),
    price: optionalText(body, 'price', 200),
    officialUrl,
    sourceUrl,
    verifiedAt,
    status,
  };
}

async function upsert(env: Env, table: 'spots' | 'events', row: Record<string, unknown>): Promise<void> {
  const now = new Date().toISOString();
  const data: Record<string, unknown> = { ...row, created_at: now, updated_at: now };
  const columns = Object.keys(data);
  const updates = columns
    .filter((c) => c !== 'id' && c !== 'created_at')
    .map((c) => `${c} = excluded.${c}`);
  await env.DB.prepare(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
     ON CONFLICT(id) DO UPDATE SET ${updates.join(', ')}`,
  ).bind(...columns.map((c) => data[c])).run();
}

async function saveSpot(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const common = commonFields(body);
  const category = requiredText(body, 'category', 20);
  if (!CATEGORIES.includes(category)) throw new HttpError(400, 'categoryが不正です。');
  const latitude = coordinate(body, 'latitude', 20, 46);
  const longitude = coordinate(body, 'longitude', 122, 154);
  if ((latitude === null) !== (longitude === null)) {
    throw new HttpError(400, 'latitudeとlongitudeは両方指定するか、両方nullにしてください。');
  }
  await upsert(env, 'spots', {
    id: common.id,
    name: common.name,
    category,
    prefecture_code: common.prefectureCode,
    municipality: common.municipality,
    address: optionalText(body, 'address', 200),
    latitude,
    longitude,
    description: requiredText(body, 'description', 2000),
    opening_hours: optionalText(body, 'openingHours', 200),
    holiday: optionalText(body, 'holiday', 200),
    price: common.price,
    official_url: common.officialUrl,
    source_url: common.sourceUrl,
    verified_at: common.verifiedAt,
    status: common.status,
  });
  const spot = await env.DB.prepare(`${SPOT_SELECT} WHERE id = ?`).bind(common.id).first();
  return json(env, { ok: true, spot });
}

async function saveEvent(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const common = commonFields(body);
  const startAt = dateTime(requiredText(body, 'startAt', 16), 'startAt')!;
  const endAt = dateTime(optionalText(body, 'endAt', 16), 'endAt');
  if (endAt) {
    const length = Math.min(startAt.length, endAt.length);
    if (endAt.slice(0, length) < startAt.slice(0, length)) {
      throw new HttpError(400, 'endAtはstartAt以降にしてください。');
    }
  }
  await upsert(env, 'events', {
    id: common.id,
    name: common.name,
    category: requiredText(body, 'category', 40),
    prefecture_code: common.prefectureCode,
    municipality: common.municipality,
    venue: optionalText(body, 'venue', 200),
    start_at: startAt,
    end_at: endAt,
    price: common.price,
    official_url: common.officialUrl,
    source_url: common.sourceUrl,
    verified_at: common.verifiedAt,
    status: common.status,
  });
  const event = await env.DB.prepare(`${EVENT_SELECT} WHERE id = ?`).bind(common.id).first();
  return json(env, { ok: true, event });
}

function paging(url: URL): { limit: number; offset: number } {
  const read = (key: string, fallback: number, min: number, max: number): number => {
    const text = url.searchParams.get(key);
    if (!text) return fallback;
    const value = Number(text);
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new HttpError(400, `${key}は${min}〜${max}の整数にしてください。`);
    }
    return value;
  };
  return { limit: read('limit', 50, 1, 1000), offset: read('offset', 0, 0, 100_000) };
}

function prefectureParam(url: URL): string | null {
  const value = url.searchParams.get('prefecture');
  if (value && !PREFECTURE_PATTERN.test(value)) {
    throw new HttpError(400, 'prefectureは01〜47で指定してください。');
  }
  return value || null;
}

async function search(env: Env, url: URL, select: string, table: 'spots' | 'events',
  where: string[], values: unknown[], order: string, skipCount = false) {
  const { limit, offset } = paging(url);
  const condition = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  // sample取得では全件COUNT（全件走査）を省略し、totalはnullで返す
  const count = skipCount
    ? null
    : await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} ${condition}`)
      .bind(...values).first<{ n: number }>();
  const { results } = await env.DB.prepare(
    `${select} ${condition} ORDER BY ${order} LIMIT ? OFFSET ?`,
  ).bind(...values, limit, offset).all();
  return { results, total: skipCount ? null : count?.n ?? 0 };
}

async function listSpots(url: URL, env: Env): Promise<Response> {
  const where = ["status <> 'expired'"];
  const values: unknown[] = [];
  const prefecture = prefectureParam(url);
  if (prefecture) {
    where.push('prefecture_code = ?');
    values.push(prefecture);
  }
  const category = url.searchParams.get('category');
  if (category) {
    if (!CATEGORIES.includes(category)) throw new HttpError(400, 'categoryが不正です。');
    where.push('category = ?');
    values.push(category);
  }
  const q = url.searchParams.get('q')?.trim();
  if (q) {
    if (q.length > 50) throw new HttpError(400, 'qは50文字以内にしてください。');
    where.push(`(instr(lower(name), lower(?)) > 0 OR instr(lower(municipality), lower(?)) > 0
      OR instr(lower(description), lower(?)) > 0)`);
    values.push(q, q, q);
  }
  const sample = url.searchParams.get('sample') === '1';
  const order = sample ? 'RANDOM()' : 'prefecture_code, name, id';
  const { results, total } = await search(
    env, url, SPOT_SELECT, 'spots', where, values, order, sample,
  );
  return json(env, { spots: results, total });
}

async function listEvents(url: URL, env: Env): Promise<Response> {
  const where: string[] = [];
  const values: unknown[] = [];
  const prefecture = prefectureParam(url);
  if (prefecture) {
    where.push('prefecture_code = ?');
    values.push(prefecture);
  }
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  for (const value of [from, to]) {
    if (value && !isDate(value)) throw new HttpError(400, 'from・toは YYYY-MM-DD で指定してください。');
  }
  if (from) {
    where.push('substr(COALESCE(end_at, start_at), 1, 10) >= ?');
    values.push(from);
  }
  if (to) {
    where.push('substr(start_at, 1, 10) <= ?');
    values.push(to);
  }
  const { results, total } = await search(
    env, url, EVENT_SELECT, 'events', where, values, 'start_at, id',
  );
  return json(env, { events: results, total });
}

/* ---------- 口コミ（Phase 7、Claude原案 2026-12-17） ---------- */

function hasPersonalInfo(text: string): boolean {
  const normalized = text.normalize('NFKC').replace(/[‐-―−ー]/g, '-');
  if (/[\w.+-]+\s*@\s*[\w-]+(\.[\w-]+)+/.test(normalized)) return true;
  const candidates = normalized.match(
    /(?<!\d)(?:\+81[-\s()]*|\(?0)\d{1,4}[-\s()]*\d{1,4}[-\s()]*\d{3,4}(?!\d)/g,
  ) ?? [];
  return candidates.some((c) => {
    const digits = c.replace(/\D/g, '').replace(/^81/, '0').replace(/^00/, '0');
    return digits.length === 10 || digits.length === 11;
  });
}

async function ipHash(request: Request, env: Env): Promise<string> {
  if (!env.IP_HASH_SALT) throw new HttpError(500, 'サーバー設定が不足しています。');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(env.IP_HASH_SALT), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(ip));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function rateLimit(env: Env, key: string, seconds: number, daily: number): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const result = await env.DB.prepare(
    `INSERT INTO rate_limits (ip_hash, last_post_at, post_date, post_count) VALUES (?1, ?2, ?3, 1)
     ON CONFLICT(ip_hash) DO UPDATE SET
       post_count = CASE WHEN post_date = ?3 THEN post_count + 1 ELSE 1 END,
       post_date = ?3,
       last_post_at = ?2
     WHERE rate_limits.last_post_at <= ?4
       AND (rate_limits.post_date <> ?3 OR rate_limits.post_count < ?5)`,
  ).bind(key, now, todayJst(), now - seconds, daily).run();
  if (result.meta.changes === 0) {
    throw new HttpError(429, `送信の制限中です（${seconds}秒以上の間隔、1日${daily}件まで）。`);
  }
}

async function createReview(request: Request, env: Env, ctx: Context): Promise<Response> {
  const body = await readJson(request);
  const accepted = { ok: true, status: 'pending' };
  if (body.website !== undefined && body.website !== null && body.website !== '') {
    return json(env, accepted, 201);
  }
  const spotId = requiredText(body, 'spotId', 64);
  if (!ID_PATTERN.test(spotId)) throw new HttpError(400, 'spotIdが不正です。');
  const displayName = optionalText(body, 'displayName', 30);
  const comment = requiredText(body, 'comment', 1000);
  const rating = body.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, 'ratingは1〜5の整数にしてください。');
  }
  const visitedAt = optionalText(body, 'visitedAt', 10);
  if (visitedAt && (!isDate(visitedAt) || visitedAt > todayJst())) {
    throw new HttpError(400, 'visitedAtは今日以前の日付（YYYY-MM-DD）にしてください。');
  }
  const text = `${displayName ?? ''}\n${comment}`;
  if (hasPersonalInfo(text)) {
    throw new HttpError(422, '電話番号やメールアドレスらしき文字列は投稿できません。');
  }
  if ((text.match(/https?:\/\/|www\./gi) ?? []).length > 2) {
    throw new HttpError(400, 'URLは2個までです。');
  }
  const spot = await env.DB.prepare("SELECT id FROM spots WHERE id = ? AND status <> 'expired'")
    .bind(spotId).first();
  if (!spot) throw new HttpError(404, '対象のスポットがありません。');
  const hash = await ipHash(request, env);
  await rateLimit(env, hash, 60, 10);
  await env.DB.prepare(
    `INSERT INTO reviews (spot_id, display_name, rating, comment, visited_at, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(spotId, displayName, rating, comment, visitedAt, hash, new Date().toISOString()).run();
  ctx.waitUntil(
    env.DB.prepare('DELETE FROM rate_limits WHERE last_post_at < ?')
      .bind(Math.floor(Date.now() / 1000) - 172_800).run(),
  );
  return json(env, accepted, 201);
}

async function listReviews(url: URL, env: Env): Promise<Response> {
  const spotId = url.searchParams.get('spotId') ?? '';
  if (!ID_PATTERN.test(spotId)) throw new HttpError(400, 'spotIdを指定してください。');
  const { limit, offset } = paging(url);
  const where = "WHERE spot_id = ? AND status = 'approved'";
  const summary = await env.DB.prepare(
    `SELECT COUNT(*) AS total, AVG(rating) AS averageRating FROM reviews ${where}`,
  ).bind(spotId).first<{ total: number; averageRating: number | null }>();
  const { results } = await env.DB.prepare(
    `SELECT id, spot_id AS spotId, display_name AS displayName, rating, comment,
            visited_at AS visitedAt, created_at AS createdAt
     FROM reviews ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
  ).bind(spotId, limit, offset).all();
  return json(env, {
    reviews: results,
    total: summary?.total ?? 0,
    averageRating: summary?.averageRating ?? null,
  });
}

async function reportReview(id: number, request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const reason = requiredText(body, 'reason', 500);
  const review = await env.DB.prepare("SELECT id FROM reviews WHERE id = ? AND status = 'approved'")
    .bind(id).first();
  if (!review) throw new HttpError(404, '対象の口コミがありません。');
  const hash = await ipHash(request, env);
  await rateLimit(env, `report:${hash}`, 30, 20);
  await env.DB.prepare(
    `INSERT INTO reports (review_id, reason, ip_hash, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(review_id, ip_hash)
     DO UPDATE SET reason = excluded.reason, created_at = excluded.created_at`,
  ).bind(id, reason, hash, new Date().toISOString()).run();
  return json(env, { ok: true }, 201);
}

async function listAdminReviews(url: URL, env: Env): Promise<Response> {
  const status = url.searchParams.get('status') ?? 'pending';
  if (!REVIEW_STATUSES.includes(status)) throw new HttpError(400, 'statusが不正です。');
  const { limit, offset } = paging(url);
  const where = status === 'reported'
    ? `WHERE r.status = 'approved' AND EXISTS (SELECT 1 FROM reports x WHERE x.review_id = r.id)`
    : 'WHERE r.status = ?';
  const values = status === 'reported' ? [] : [status];
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM reviews r ${where}`)
    .bind(...values).first<{ n: number }>();
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.spot_id AS spotId, s.name AS spotName, r.display_name AS displayName,
            r.rating, r.comment, r.visited_at AS visitedAt, r.status, r.ai_check AS aiCheck,
            r.created_at AS createdAt
     FROM reviews r LEFT JOIN spots s ON s.id = r.spot_id
     ${where} ORDER BY r.id ASC LIMIT ? OFFSET ?`,
  ).bind(...values, limit, offset).all<{ id: number }>();
  const { results: reports } = await env.DB.prepare(
    `SELECT review_id AS reviewId, reason, created_at AS createdAt FROM reports
     WHERE review_id IN (SELECT r.id FROM reviews r ${where} ORDER BY r.id ASC LIMIT ? OFFSET ?)
     ORDER BY id`,
  ).bind(...values, limit, offset)
    .all<{ reviewId: number; reason: string; createdAt: string }>();
  return json(env, {
    reviews: results.map((review) => ({
      ...review,
      reports: reports.filter((r) => r.reviewId === review.id)
        .map(({ reason, createdAt }) => ({ reason, createdAt })),
    })),
    total: count?.n ?? 0,
  });
}

async function moderateReview(id: number, action: string, env: Env): Promise<Response> {
  const rules: Record<string, { to: string; from: string }> = {
    approve: { to: 'approved', from: "'pending','approved','rejected','hidden'" },
    reject: { to: 'rejected', from: "'pending'" },
    hide: { to: 'hidden', from: "'approved'" },
  };
  const rule = rules[action]!;
  const result = await env.DB.prepare(
    `UPDATE reviews SET status = ? WHERE id = ? AND status IN (${rule.from})`,
  ).bind(rule.to, id).run();
  if (result.meta.changes === 0) {
    throw new HttpError(409, '口コミがないか、この操作ができない状態です。');
  }
  if (action === 'approve') {
    await env.DB.prepare('DELETE FROM reports WHERE review_id = ?').bind(id).run();
  }
  return json(env, { ok: true, status: rule.to });
}

async function recordAiCheck(id: number, request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const result = body.result;
  if (result !== 'ok' && result !== 'warn' && result !== 'ng') {
    throw new HttpError(400, "resultは 'ok'、'warn'、'ng' のいずれかです。");
  }
  if (typeof body.note !== 'string') throw new HttpError(400, 'noteは文字列で指定してください。');
  const note = optionalText(body, 'note', 500) ?? '';
  if (hasPersonalInfo(note)) {
    throw new HttpError(422, 'noteに電話番号やメールアドレスらしき文字列は含められません。');
  }
  const aiCheck = { result, note, checkedAt: new Date().toISOString() };
  const updated = await env.DB.prepare('UPDATE reviews SET ai_check = ? WHERE id = ?')
    .bind(JSON.stringify(aiCheck), id).run();
  if (updated.meta.changes === 0) throw new HttpError(404, '対象の口コミがありません。');
  return json(env, { ok: true, aiCheck });
}


/* ---------- 一括インポート（運用用、IMPORT_SECRET必須） ---------- */
async function importSpots(request: Request, env: Env): Promise<Response> {
  if (!env.IMPORT_SECRET || request.headers.get('X-Import-Secret') !== env.IMPORT_SECRET) {
    throw new HttpError(401, '認証できません。');
  }
  const body = await readJson(request);
  const spots = body.spots;
  if (!Array.isArray(spots) || spots.length === 0 || spots.length > 1000) {
    throw new HttpError(400, 'spotsは1〜1000件の配列にしてください。');
  }
  let saved = 0;
  for (const item of spots) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const b = item as Body;
    try {
      const common = commonFields(b);
      const category = requiredText(b, 'category', 20);
      if (!CATEGORIES.includes(category)) continue;
      await upsert(env, 'spots', {
        id: common.id, name: common.name, category,
        prefecture_code: common.prefectureCode, municipality: common.municipality,
        address: optionalText(b, 'address', 200),
        latitude: coordinate(b, 'latitude', 20, 46),
        longitude: coordinate(b, 'longitude', 122, 154),
        description: requiredText(b, 'description', 2000),
        opening_hours: optionalText(b, 'openingHours', 200),
        holiday: optionalText(b, 'holiday', 200),
        price: common.price, official_url: common.officialUrl,
        source_url: common.sourceUrl, verified_at: common.verifiedAt,
        status: common.status,
      });
      saved++;
    } catch { /* 不正な行はスキップ */ }
  }
  return json(env, { ok: true, saved });
}

async function route(request: Request, env: Env, ctx: Context): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method;
  const origin = request.headers.get('Origin');
  if (origin && origin !== env.ALLOWED_ORIGIN.replace(/\/+$/, '')) {
    throw new HttpError(403, '許可されていないオリジンです。');
  }
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(env) });

  if (path.startsWith('/api/admin/')) {
    await requireAdmin(request, env);
    if (path === '/api/admin/spots' && method === 'POST') return saveSpot(request, env);
    if (path === '/api/admin/events' && method === 'POST') return saveEvent(request, env);
    const target = /^\/api\/admin\/spots\/([A-Za-z0-9_-]{1,64})$/.exec(path);
    if (target && method === 'DELETE') {
      const result = await env.DB.prepare('DELETE FROM spots WHERE id = ?').bind(target[1]).run();
      if (result.meta.changes === 0) throw new HttpError(404, 'スポットがありません。');
      return json(env, { ok: true });
    }
    if (path === '/api/admin/reviews' && method === 'GET') return listAdminReviews(url, env);
    const review = /^\/api\/admin\/reviews\/(\d{1,15})\/(approve|reject|hide|ai-check)$/.exec(path);
    if (review && method === 'POST') {
      const id = Number(review[1]);
      return review[2] === 'ai-check'
        ? recordAiCheck(id, request, env)
        : moderateReview(id, review[2]!, env);
    }
  } else if (method === 'POST') {
    if (path === '/api/import/spots') return importSpots(request, env);
    if (path === '/api/reviews') return createReview(request, env, ctx);
    const report = /^\/api\/reviews\/(\d{1,15})\/report$/.exec(path);
    if (report) return reportReview(Number(report[1]), request, env);
  } else if (method === 'GET') {
    if (path === '/api/prefectures') {
      const { results } = await env.DB.prepare(
        'SELECT code, name, region, latitude, longitude FROM prefectures ORDER BY code',
      ).all();
      return json(env, { prefectures: results });
    }
    if (path === '/api/stats') {
      const byPref = await env.DB.prepare(
        "SELECT prefecture_code AS code, COUNT(*) AS n FROM spots WHERE status <> 'expired' GROUP BY prefecture_code",
      ).all();
      const byCat = await env.DB.prepare(
        "SELECT category, COUNT(*) AS n FROM spots WHERE status <> 'expired' GROUP BY category",
      ).all();
      // 総数は都道府県別集計の合計で代替し、全件COUNTを1本減らす
      const total = (byPref.results as { n: number }[])
        .reduce((sum, row) => sum + row.n, 0);
      return json(env, { total, byPrefecture: byPref.results, byCategory: byCat.results });
    }
    if (path === '/api/spots') return listSpots(url, env);
    if (path === '/api/events') return listEvents(url, env);
    if (path === '/api/reviews') return listReviews(url, env);
    const target = /^\/api\/spots\/([A-Za-z0-9_-]{1,64})$/.exec(path);
    if (target) {
      const spot = await env.DB.prepare(`${SPOT_SELECT} WHERE id = ?`).bind(target[1]).first();
      if (!spot) throw new HttpError(404, 'スポットがありません。');
      return json(env, spot);
    }
  }
  throw new HttpError(404, 'APIが見つかりません。');
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    if (!env.ALLOWED_ORIGIN) {
      return new Response('{"error":"ALLOWED_ORIGINが未設定です。"}', {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, '');
      const origin = request.headers.get('Origin');
      if (origin && origin !== env.ALLOWED_ORIGIN.replace(/\/+$/, '')) {
          throw new HttpError(403, '許可されていないオリジンです。');
      }
      const ttl = request.method === 'GET' ? cacheTtl(path) : 0;
      if (ttl > 0) {
        url.searchParams.sort();
        const key = url.toString();
        const hit = responseCache.get(key);
        if (hit && hit.expiresAt > Date.now()) {
          return new Response(hit.body, { status: 200, headers: new Headers(hit.headers) });
        }
        const response = await route(request, env, ctx);
        if (response.status !== 200) return response;
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', `public, max-age=${ttl}, stale-while-revalidate=${ttl}`);
        const body = await response.text();
        if (responseCache.size >= 200) responseCache.clear();
        responseCache.set(key, { body, headers, expiresAt: Date.now() + ttl * 1000 });
        return new Response(body, { status: 200, headers });
      }
      const response = await route(request, env, ctx);
      if (request.method !== 'GET' && response.status < 300) responseCache.clear();
      return response;
    } catch (error) {
      if (error instanceof HttpError) return json(env, { error: error.message }, error.status);
      console.error(error);
      return json(env, { error: 'サーバーでエラーが発生しました。' }, 500);
    }
  },
};
