/**
 * ホーム画面（Phase 8で実機能に接続）。
 * キーワード検索はAPI、都道府県・ジャンルはマップへ、特集は各ページへ。
 */
import { PREFECTURES, REGIONS, SPOT_CATEGORIES } from '../types';
import type { Spot } from '../types';
import { API_BASE, el, fetchJson, fetchJsonCached, findPrefecture, isRecord, loadWithFallback, STATUS_LABELS } from './shared';
import { seasonalInMonth } from './seasonal';

const BUDGETS = [
  { limit: 1000, theme: '気軽なおでかけ' },
  { limit: 3000, theme: '半日ゆったり' },
  { limit: 5000, theme: '日帰りを満喫' },
  { limit: 10000, theme: 'ちょっと贅沢な一日' },
  { limit: 30000, theme: '週末の小旅行' },
  { limit: 50000, theme: 'じっくり楽しむ旅' },
];

const FEATURES = [
  { title: '全国観光マップ', text: '地図から都道府県を選んで観光地を探せます。', href: '#/map' },
  { title: 'イベント', text: '公式情報で確認したイベントの一覧です。', href: '#/events' },
  { title: 'ランキング', text: '都道府県・ジャンル別の掲載件数ランキングです。', href: '#/ranking' },
  { title: '予算別旅行プラン', text: '予算から旅行プランの概算を作れます。', href: '#/budget' },
  { title: '旅行ルート作成', text: '行きたいスポットを選ぶと、回りやすい順序と移動時間の推定を作れます。', href: '#/route' },
  { title: 'AI旅行コース', text: '条件からAIへの指示文を作り、回答を保存できます。', href: '#/ai' },
  { title: '口コミ', text: '承認済みの口コミを見たり、投稿したりできます。', href: '#/reviews' },
  { title: 'マイリスト', text: 'お気に入り・行きたい・訪問済みを保存できます。', href: '#/mylist' },
];

function section(id: string, title: string, lead: string): HTMLElement {
  const node = el('section', 'home-section');
  node.id = id;
  node.append(el('h2', 'home-heading', title), el('p', 'home-lead', lead));
  return node;
}

function linkChip(label: string, href: string, className: string): HTMLAnchorElement {
  const a = el('a', className, label);
  a.href = href;
  return a;
}

export function renderHome(container: HTMLElement): void {
  const root = el('div', 'home-page');

  // ヒーロー＋キーワード検索
  const hero = el('section', 'home-hero');
  const search = el('form', 'home-search');
  const input = el('input', 'home-search-input');
  input.type = 'search';
  input.placeholder = '行き先やキーワード（例：浅草、温泉）';
  input.setAttribute('aria-label', 'キーワード検索');
  const searchButton = el('button', 'button home-search-button', '検索');
  searchButton.type = 'submit';
  search.append(input, searchButton);
  const results = el('div', 'home-search-results');
  const searchNote = el('p', 'home-search-note', '登録スポットから検索します。');

  search.addEventListener('submit', async (event) => {
    event.preventDefault();
    const q = input.value.trim();
    results.replaceChildren();
    if (!q) {
      searchNote.textContent = 'キーワードを入力してください。';
      return;
    }
    searchNote.textContent = '検索中…';
    try {
      const result = await loadWithFallback(
        `/api/spots?q=${encodeURIComponent(q)}&limit=50`, 'spots', 'sample-spots.json',
      );
      let spots = result.items as Spot[];
      if (result.isSample) {
        const lower = q.toLowerCase();
        spots = spots.filter((s) =>
          `${s.name} ${s.municipality} ${s.description}`.toLowerCase().includes(lower));
      }
      const total = result.isSample ? spots.length : result.total;
      searchNote.textContent = spots.length === 0
        ? `「${q}」に合うスポットは見つかりませんでした。別の言葉や都道府県名でもお試しください。`
        : total > spots.length
          ? `「${q}」の検索結果：全${total.toLocaleString('ja-JP')}件中 ${spots.length}件を表示（絞り込むには言葉を追加してください）`
          : `「${q}」の検索結果：${spots.length}件`;
      for (const spot of spots) {
        const card = el('article', 'card home-result-card');
        card.append(
          el('h3', '', spot.name),
          el('p', '', `${findPrefecture(spot.prefectureCode)?.name ?? ''}${spot.municipality === findPrefecture(spot.prefectureCode)?.name ? '' : spot.municipality}／${spot.category}／情報状態：${STATUS_LABELS[spot.status]}`),
          el('p', '', spot.description),
          el('p', 'home-search-meta', `営業時間：${spot.openingHours || '未確認'}／料金：${spot.price || '未確認'}`),
          linkChip('マップで見る', `#/map?pref=${spot.prefectureCode}`, 'home-chip'),
        );
        results.append(card);
      }
    } catch {
      searchNote.textContent = '検索できませんでした。時間をおいて再度お試しください。';
    }
  });

  hero.append(
    el('h1', 'home-title', 'JAPAN TRAVEL MAP'),
    el('p', 'home-subtitle', '日本全国の、次に行きたい場所を見つけよう。'),
    search,
    searchNote,
    results,
  );

  // 今月の見頃（例年の目安、季節・見頃カレンダーへ）
  const nowMonth = new Date(Date.now() + 9 * 3600_000).getUTCMonth() + 1;
  const seasonal = section(
    'home-seasonal',
    `${nowMonth}月の見頃`,
    '例年の目安です。最新の開花・開催状況は各公式情報でご確認ください。',
  );
  const seasonalGrid = el('div', 'home-card-grid');
  for (const entry of seasonalInMonth(nowMonth).slice(0, 6)) {
    const card = el('article', 'card');
    card.append(
      el('h3', '', entry.name),
      el('p', '', `${findPrefecture(entry.prefectureCode)?.name ?? ''}／${entry.genre}`),
      el('p', '', entry.note),
      linkChip('見頃カレンダーで見る', '#/seasonal', 'home-chip'),
    );
    seasonalGrid.append(card);
  }
  seasonal.append(seasonalGrid);

  // 地方・都道府県（マップへ）
  const areas = section('home-regions', '地方・都道府県から探す', '行きたいエリアを選ぶとマップが開きます。');
  const regionGrid = el('div', 'home-region-grid');
  for (const region of REGIONS) {
    const card = el('article', 'card home-region-card');
    const list = el('div', 'home-prefecture-list');
    for (const prefecture of PREFECTURES.filter((pref) => pref.region === region.id)) {
      list.append(linkChip(prefecture.name, `#/map?pref=${prefecture.code}`, 'home-chip'));
    }
    card.append(el('h3', 'home-region-name', region.name), list);
    regionGrid.append(card);
  }
  areas.append(regionGrid);

  // ジャンル（マップへ）
  const categories = section('home-categories', 'ジャンルから探す', '旅の目的に合わせて選べます。');
  const categoryGrid = el('div', 'home-category-grid');
  for (const category of SPOT_CATEGORIES) {
    categoryGrid.append(linkChip(category, `#/map?cat=${encodeURIComponent(category)}`, 'home-category'));
  }
  categories.append(categoryGrid);

  // 予算別（予算ページへ）
  const budgets = section('home-budget', '予算別プラン', '予算を選ぶと、概算プランを作れるページが開きます。');
  const budgetGrid = el('div', 'home-card-grid');
  for (const { limit, theme } of BUDGETS) {
    const card = el('article', 'card home-budget-card');
    card.append(
      el('h3', 'home-budget-price', `${limit.toLocaleString('ja-JP')}円以内`),
      el('p', '', theme),
      linkChip('プランを作る', `#/budget?amount=${limit}`, 'home-chip'),
    );
    budgetGrid.append(card);
  }
  budgets.append(budgetGrid);

  // 機能一覧
  const features = section('home-features', 'できること', 'すべての機能が無料で使えます。');
  const featureGrid = el('div', 'home-card-grid');
  for (const { title, text, href } of FEATURES) {
    const card = el('article', 'card');
    card.append(el('h3', '', title), el('p', '', text), linkChip('開く', href, 'home-chip'));
    featureGrid.append(card);
  }
  features.append(featureGrid);

  // 掲載状況＋おすすめスポット（API取得、失敗時は非表示のまま）
  const stats = el('p', 'home-search-note', '掲載件数を読み込み中…');
  hero.append(stats);
  const picks = section('home-picks', 'おすすめスポット', '登録スポットからランダムに表示します。');
  const pickGrid = el('div', 'home-card-grid');
  picks.append(pickGrid);
  void (async () => {
    try {
      const data = await fetchJsonCached(`${API_BASE}/api/stats`);
      if (isRecord(data) && typeof data.total === 'number') {
        stats.textContent = `現在 ${data.total.toLocaleString('ja-JP')} 件のスポットを掲載中（47都道府県）`;
      }
    } catch { /* 表示なし */ }
    try {
      const result = await loadWithFallback('/api/spots?sample=1&limit=6', 'spots', 'sample-spots.json');
      for (const spot of result.items as Spot[]) {
        const card = el('article', 'card');
        const pref = findPrefecture(spot.prefectureCode)?.name ?? '';
        card.append(
          el('h3', '', spot.name),
          el('p', '', `${pref}${spot.municipality === pref ? '' : spot.municipality}／${spot.category}`),
          el('p', '', spot.description),
          linkChip('マップで見る', `#/map?pref=${spot.prefectureCode}`, 'home-chip'),
        );
        pickGrid.append(card);
      }
      if (pickGrid.childElementCount === 0) picks.remove();
    } catch { picks.remove(); }
  })();

  root.append(hero, seasonal, picks, areas, categories, budgets, features);
  container.replaceChildren(root);
}
