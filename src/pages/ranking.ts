/**
 * ランキング画面（Phase 4）。原案: Claude（2026-12-17）。
 * 人気順ではなく、掲載スポット件数の集計であることを明記する。
 */
import { REGIONS } from '../types';
import { API_BASE, el, fetchJsonCached, findPrefecture, isRecord, loadWithFallback } from './shared';

interface RankingSpot {
  category: string;
  prefectureCode: unknown;
}

function isRankingSpot(v: unknown): v is RankingSpot {
  return (
    isRecord(v) &&
    typeof v.category === 'string' &&
    v.category !== '' &&
    findPrefecture(v.prefectureCode) !== undefined
  );
}

type Row = [name: string, count: number];

function countBy(names: string[], initial: readonly string[] = []): Row[] {
  const counts = new Map<string, number>(initial.map((n) => [n, 0]));
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));
}

/** 同数は同順位（1, 1, 3…）。maxRank位が同数なら全て含める */
function createRanking(title: string, rows: Row[], maxRank = Infinity): HTMLElement {
  const section = el('section', 'card ranking-section');
  const list = el('ol', 'ranking-list');
  const max = Math.max(1, ...rows.map(([, count]) => count));
  let rank = 0;
  let previous: number | undefined;

  rows.forEach(([name, count], index) => {
    if (count !== previous) rank = index + 1;
    previous = count;
    if (rank > maxRank) return;
    const item = el('li', 'ranking-item');
    const bar = el('div', 'ranking-bar');
    const fill = el('div', 'ranking-bar-fill');
    fill.style.width = `${(count / max) * 100}%`;
    bar.setAttribute('aria-hidden', 'true');
    bar.append(fill);
    item.append(
      el('span', 'ranking-rank', `${rank}位`),
      el('span', 'ranking-name', name),
      el('span', 'ranking-count', `${count}件`),
      bar,
    );
    list.append(item);
  });
  section.append(el('h3', 'ranking-heading', title), list);
  return section;
}

export function renderRanking(container: HTMLElement): void {
  const root = el('section', 'ranking-page');
  const status = el('p', 'ranking-status', '読み込み中…');
  status.setAttribute('role', 'status');
  root.append(
    el('h2', 'ranking-title', 'ランキング'),
    el(
      'p',
      'ranking-lead',
      'このランキングは人気順ではなく、当サイトに掲載中のスポット件数の集計です。データが増えると順位は変わります。',
    ),
    status,
  );
  container.replaceChildren(root);

  void load();

  async function load(): Promise<void> {
    try {
      // 全件集計API（/api/stats）を優先し、失敗したら従来方式に切り替える
      try {
        const data = (await fetchJsonCached(`${API_BASE}/api/stats`)) as {
            total?: unknown;
            byPrefecture?: unknown;
            byCategory?: unknown;
          };
        if (typeof data.total === 'number'
          && Array.isArray(data.byPrefecture) && Array.isArray(data.byCategory)) {
          const stats = data as {
            total: number;
            byPrefecture: { code: string; n: number }[];
            byCategory: { category: string; n: number }[];
          };
          status.remove();
          root.append(el('p', 'ranking-total', `スポット総数: ${stats.total}件`));
          const prefRows: Row[] = stats.byPrefecture
            .map((r) => [findPrefecture(r.code)?.name ?? r.code, r.n] as Row)
            .sort((a, b) => b[1] - a[1]);
          const catRows: Row[] = stats.byCategory
            .map((r) => [r.category, r.n] as Row)
            .sort((a, b) => b[1] - a[1]);
          const regionName = new Map(REGIONS.map((r) => [r.id, r.name]));
          const regionCounts = new Map<string, number>(REGIONS.map((r) => [r.name, 0]));
          for (const r of stats.byPrefecture) {
            const pref = findPrefecture(r.code);
            if (pref) {
              const name = regionName.get(pref.region) ?? pref.region;
              regionCounts.set(name, (regionCounts.get(name) ?? 0) + r.n);
            }
          }
          const regionRows: Row[] = [...regionCounts].sort((a, b) => b[1] - a[1]);
          const grid = el('div', 'ranking-grid');
          grid.append(
            createRanking('都道府県別 掲載スポット数', prefRows, 10),
            createRanking('ジャンル別 掲載スポット数', catRows, 10),
            createRanking('地方別 掲載スポット数', regionRows),
          );
          root.append(grid);
          return;
        }
      } catch { /* 下の従来方式へ */ }
      const { items, total, isSample } = await loadWithFallback(
        '/api/spots?limit=100',
        'spots',
        'sample-spots.json',
      );
      const spots = items.filter(isRankingSpot);
      status.remove();
      if (isSample) root.append(el('p', 'ranking-note', 'サンプルデータを表示しています'));
      const excluded = items.length - spots.length;
      if (excluded > 0) {
        root.append(el('p', 'ranking-note', `形式が不正な${excluded}件を除外しました`));
      }
      root.append(el('p', 'ranking-total', `スポット総数: ${total}件`));
      if (total > items.length) {
        root.append(el('p', 'ranking-note', `順位は取得できた${items.length}件のみの集計です。`));
      }
      if (spots.length === 0) {
        root.append(el('p', 'ranking-note', '集計できるスポットがありません'));
        return;
      }

      const prefectures = spots.map((s) => findPrefecture(s.prefectureCode)!);
      const regionName = new Map(REGIONS.map((r) => [r.id, r.name]));
      const grid = el('div', 'ranking-grid');
      grid.append(
        createRanking('都道府県別 掲載スポット数', countBy(prefectures.map((p) => p.name)), 10),
        createRanking('ジャンル別 掲載スポット数', countBy(spots.map((s) => s.category)), 10),
        createRanking(
          '地方別 掲載スポット数',
          countBy(
            prefectures.map((p) => regionName.get(p.region) ?? p.region),
            REGIONS.map((r) => r.name),
          ),
        ),
      );
      root.append(grid);
    } catch {
      status.className = 'map-error';
      status.setAttribute('role', 'alert');
      status.textContent = 'スポット情報を読み込めませんでした。時間をおいて再度お試しください。';
    }
  }
}
