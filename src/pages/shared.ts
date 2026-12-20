/**
 * 共通処理（Phase 4）。原案: Claude（2026-12-17）。
 */
import { PREFECTURES } from '../types';
import type { SpotStatus } from '../types';

export const API_BASE = 'https://japan-travel-map-api.ideayami1021-292.workers.dev';

export const STATUS_LABELS: Record<SpotStatus, string> = {
  official: '公式情報',
  verified: '確認済み',
  community: '利用者投稿',
  estimated: '推定',
  unverified: '未確認',
  expired: '情報が古い可能性あり',
};

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function findPrefecture(code: unknown) {
  return PREFECTURES.find((p) => Number(p.code) === Number(code));
}

export async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * 変化の少ない集計などをsessionStorageに短時間保持し、ページ遷移ごとの再取得を減らす
 * （データベース無料枠の読み取り量を守るため）。保持できない環境では通常取得に切り替える。
 */
export async function fetchJsonCached(url: string, ttlMs = 10 * 60_000): Promise<unknown> {
  const key = `jtm-cache:${url}`;
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw) as { at?: unknown; data?: unknown };
      if (typeof saved.at === 'number' && Date.now() - saved.at < ttlMs && 'data' in saved) {
        return saved.data;
      }
    }
  } catch { /* 保持分が壊れていれば通常取得へ */ }
  const data = await fetchJson(url);
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch { /* 保存できなくても表示は続ける */ }
  return data;
}

export interface Loaded {
  items: unknown[];
  total: number;
  isSample: boolean;
}

/** APIが失敗、または空配列ならサンプルJSONを読む */
export async function loadWithFallback(
  path: string,
  key: 'events' | 'spots',
  sampleFile: string,
): Promise<Loaded> {
  try {
    const data = await fetchJson(API_BASE + path);
    if (isRecord(data)) {
      const items = data[key];
      if (Array.isArray(items) && items.length > 0) {
        const total = typeof data.total === 'number' ? data.total : items.length;
        return { items, total, isSample: false };
      }
    }
  } catch {
    // サンプルへフォールバック
  }
  const sample = await fetchJson(`${import.meta.env.BASE_URL}data/${sampleFile}`);
  const items = Array.isArray(sample)
    ? sample
    : isRecord(sample) && Array.isArray(sample[key])
      ? (sample[key] as unknown[])
      : null;
  if (!items) throw new Error('invalid sample data');
  return { items, total: items.length, isSample: true };
}

/**
 * 有名スポットの公式サイト（静的補完）。2026-12-20に各公式ページの到達と
 * タイトルを確認済み。API側に公式URLがない場合の表示補完に使う。
 */
export const OFFICIAL_SPOT_LINKS: Record<string, { name: string; url: string }> = {
  'fukuoka-dazaifu': { name: '太宰府天満宮 公式サイト', url: 'https://www.dazaifutenmangu.or.jp/' },
  'osaka-castle': { name: '大阪城公園 公式サイト', url: 'https://www.osakacastlepark.jp/' },
  'himeji-castle': { name: '姫路城公式サイト（姫路市）', url: 'https://www.city.himeji.lg.jp/castle/' },
  'nagoya-castle': { name: '名古屋城公式ウェブサイト', url: 'https://www.nagoyajo.city.nagoya.jp/' },
  'matsumoto-castle': { name: '国宝 松本城 公式ホームページ', url: 'https://www.matsumoto-castle.jp/' },
  'kamakura-daibutsu': { name: '鎌倉大仏殿高徳院 公式サイト', url: 'https://www.kotoku-in.jp/' },
  'kagoshima-sakurajima': { name: '鹿児島県観光サイト かごしまの旅（公式）', url: 'https://www.kagoshima-kankou.com/' },
  'nikko-toshogu': { name: '日光東照宮 公式サイト', url: 'https://toshogu.jp/' },
  'kyoto-kinkakuji': { name: '金閣寺（臨済宗相国寺派）公式サイト', url: 'https://www.shokoku-ji.jp/kinkakuji/' },
  'nara-todaiji': { name: '東大寺 公式サイト', url: 'https://www.todaiji.or.jp/' },
  'miyajima-itsukushima': { name: '嚴島神社 公式サイト', url: 'https://www.itsukushimajinja.jp/' },
  'kanazawa-kenrokuen': { name: '兼六園（石川県）公式サイト', url: 'https://shiro-niwa.pref.ishikawa.lg.jp/kenrokuen-garden/' },
  'shirakawago': { name: '白川郷観光協会 公式サイト', url: 'https://shirakawa-go.gr.jp/' },
  'matsuyama-dogo': { name: '道後温泉 公式サイト', url: 'https://dogo.jp/' },
  'ise-jingu': { name: '伊勢神宮 公式サイト', url: 'https://www.isejingu.or.jp/' },
  'kyoto-fushimi': { name: '伏見稲荷大社 公式サイト', url: 'https://inari.jp/' },
  'ibaraki-kairakuen': { name: '偕楽園 公式サイト', url: 'https://ibaraki-kairakuen.jp/' },
  'shizuoka-kawazu': { name: '河津町観光協会 公式サイト', url: 'https://www.kawazu-onsen.com/' },
  'tokyo-ueno': { name: '上野恩賜公園（東京都公園協会）', url: 'https://www.tokyo-park.or.jp/park/ueno/' },
  'aomori-hirosaki': { name: '弘前公園総合情報（弘前市）', url: 'https://www.hirosakipark.jp/' },
  'akita-kakunodate': { name: '田沢湖・角館観光協会 公式サイト', url: 'https://tazawako-kakunodate.com/' },
  'nara-yoshino': { name: '吉野山観光協会 公式サイト', url: 'https://yoshinoyama-kankou.com/' },
  'tochigi-ashikaga-flower': { name: 'あしかがフラワーパーク 公式サイト', url: 'https://www.ashikaga.co.jp/' },
  'ibaraki-hitachi-nemophila': { name: '国営ひたち海浜公園 公式ホームページ', url: 'https://www.hitachikaihin.jp/' },
  'ibaraki-hitachi-kochia': { name: '国営ひたち海浜公園 公式ホームページ', url: 'https://www.hitachikaihin.jp/' },
  'kanagawa-meigetsuin': { name: '鎌倉市観光協会 鎌倉観光公式ガイド', url: 'https://www.trip-kamakura.com/' },
  'hokkaido-furano': { name: 'ふらの観光協会 公式サイト', url: 'https://www.furanotourism.com/jp/' },
  'miyagi-naruko': { name: '鳴子温泉郷観光協会 公式サイト', url: 'https://www.naruko.gr.jp/' },
  'aichi-korankei': { name: '豊田市足助観光協会 公式サイト', url: 'https://asuke.info/' },
  'kyoto-arashiyama': { name: '京都市公式観光ガイド Kyoto Travel', url: 'https://kyoto.travel/en/' },
  'hokkaido-shiretoko-ice': { name: '知床斜里町観光協会 公式サイト', url: 'https://www.shiretoko.asia/' },
  'yamagata-zao': { name: '蔵王温泉 公式サイト', url: 'https://zaomountainresort.com/' },
  'yamagata-ginzan': { name: '銀山温泉 公式サイト', url: 'https://www.ginzanonsen.jp/' },
  'akita-yokote-kamakura': { name: '横手市観光協会 公式サイト', url: 'https://www.yokotekamakura.com/' },
  'sapporo-odori': { name: '大通公園（札幌市公園緑化協会）', url: 'https://odori-park.jp/' },
};
