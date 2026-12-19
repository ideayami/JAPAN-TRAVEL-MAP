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
