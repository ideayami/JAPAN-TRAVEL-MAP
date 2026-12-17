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
}
type Body = Record<string, unknown>;

const CATEGORIES = [
  '観光名所', '自然・絶景', '温泉', '神社・寺院', '歴史・文化', 'テーマパーク',
  '動物園・水族館', '美術館・博物館', 'グルメ', 'カフェ', 'ショッピング',
  'アクティビティ', '宿泊施設', 'イベント',
];
const STATUSES = ['official', 'verified', 'community', 'estimated', 'unverified', 'expired'];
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
  if (text.length > 20_000) throw new HttpError(413, '送信内容が大きすぎます。');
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
  return { limit: read('limit', 50, 1, 100), offset: read('offset', 0, 0, 100_000) };
}

function prefectureParam(url: URL): string | null {
  const value = url.searchParams.get('prefecture');
  if (value && !PREFECTURE_PATTERN.test(value)) {
    throw new HttpError(400, 'prefectureは01〜47で指定してください。');
  }
  return value || null;
}

async function search(env: Env, url: URL, select: string, table: 'spots' | 'events',
  where: string[], values: unknown[], order: string) {
  const { limit, offset } = paging(url);
  const condition = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} ${condition}`)
    .bind(...values).first<{ n: number }>();
  const { results } = await env.DB.prepare(
    `${select} ${condition} ORDER BY ${order} LIMIT ? OFFSET ?`,
  ).bind(...values, limit, offset).all();
  return { results, total: count?.n ?? 0 };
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
  const { results, total } = await search(
    env, url, SPOT_SELECT, 'spots', where, values, 'prefecture_code, name, id',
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

async function route(request: Request, env: Env): Promise<Response> {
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
  } else if (method === 'GET') {
    if (path === '/api/prefectures') {
      const { results } = await env.DB.prepare(
        'SELECT code, name, region, latitude, longitude FROM prefectures ORDER BY code',
      ).all();
      return json(env, { prefectures: results });
    }
    if (path === '/api/spots') return listSpots(url, env);
    if (path === '/api/events') return listEvents(url, env);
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
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.ALLOWED_ORIGIN) {
      return new Response('{"error":"ALLOWED_ORIGINが未設定です。"}', {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    try {
      return await route(request, env);
    } catch (error) {
      if (error instanceof HttpError) return json(env, { error: error.message }, error.status);
      console.error(error);
      return json(env, { error: 'サーバーでエラーが発生しました。' }, 500);
    }
  },
};
