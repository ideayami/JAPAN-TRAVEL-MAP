/**
 * ホーム画面の描画。
 * 原案: Claude（2026-12-17）。
 * 未実装の機能は「準備中」と正直に表示する。
 */
import { PREFECTURES, REGIONS, SPOT_CATEGORIES } from '../types';

const BUDGETS = [
  { limit: 1000, theme: '気軽なおでかけ' },
  { limit: 3000, theme: '半日ゆったり' },
  { limit: 5000, theme: '日帰りを満喫' },
  { limit: 10000, theme: 'ちょっと贅沢な一日' },
  { limit: 30000, theme: '週末の小旅行' },
  { limit: 50000, theme: 'じっくり楽しむ旅' },
];

const ROADMAP = [
  { title: '予算別旅行プラン', text: '予算の根拠と確認日を表示する特集です。' },
  { title: 'AI旅行コース', text: '希望に合わせた旅行コースの参考案です。' },
  { title: '口コミ・投稿', text: '承認済みの投稿だけを公開する仕組みです。' },
];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function section(id: string, title: string, lead: string): HTMLElement {
  const node = el('section', 'home-section');
  node.id = id;
  node.append(el('h2', 'home-heading', title), el('p', 'home-lead', lead));
  return node;
}

export function renderHome(container: HTMLElement): void {
  const root = el('div', 'home-page');

  // 検索や絞り込みは未実装。押した人に準備中であることを伝える
  const notice = el('p', 'home-notice');
  notice.setAttribute('role', 'status');
  const announce = (label: string): void => {
    notice.textContent = `「${label}」のスポット検索は準備中です。`;
  };

  const choice = (label: string, className: string): HTMLButtonElement => {
    const button = el('button', className, label);
    button.type = 'button';
    button.addEventListener('click', () => announce(label));
    return button;
  };

  // ヒーロー
  const hero = el('section', 'home-hero');
  const search = el('div', 'home-search');
  const input = el('input', 'home-search-input');
  input.type = 'search';
  input.disabled = true;
  input.placeholder = '行き先やキーワード';
  input.setAttribute('aria-label', 'キーワード検索（準備中）');
  const searchButton = el('button', 'button home-search-button', '検索');
  searchButton.type = 'button';
  searchButton.disabled = true;
  search.append(input, searchButton);

  hero.append(
    el('h1', 'home-title', 'JAPAN TRAVEL MAP'),
    el('p', 'home-subtitle', '日本全国の、次に行きたい場所を見つけよう。'),
    search,
    el('p', 'home-search-note', 'キーワード検索は準備中です。'),
  );

  // 地方・都道府県
  const areas = section('home-regions', '地方・都道府県から探す', '行きたいエリアを選んでください。');
  const regionGrid = el('div', 'home-region-grid');
  for (const region of REGIONS) {
    const card = el('article', 'card home-region-card');
    const list = el('div', 'home-prefecture-list');
    for (const prefecture of PREFECTURES.filter((pref) => pref.region === region.id)) {
      const button = choice(prefecture.name, 'home-chip');
      button.dataset.prefectureCode = prefecture.code;
      list.append(button);
    }
    card.append(el('h3', 'home-region-name', region.name), list);
    regionGrid.append(card);
  }
  areas.append(regionGrid);

  // ジャンル
  const categories = section('home-categories', 'ジャンルから探す', '旅の目的に合わせて選べます。');
  const categoryGrid = el('div', 'home-category-grid');
  for (const category of SPOT_CATEGORIES) {
    categoryGrid.append(choice(category, 'home-category'));
  }
  categories.append(categoryGrid);

  // 予算別
  const budgets = section(
    'home-budget',
    '予算別特集',
    '予算ごとの特集は準備中です。掲載時は、金額の根拠と確認日を表示する予定です。',
  );
  const budgetGrid = el('div', 'home-card-grid');
  for (const { limit, theme } of BUDGETS) {
    const card = el('article', 'card home-budget-card');
    card.append(
      el('h3', 'home-budget-price', `${limit.toLocaleString('ja-JP')}円以内`),
      el('p', '', theme),
      el('span', 'home-badge', '準備中'),
    );
    budgetGrid.append(card);
  }
  budgets.append(budgetGrid);

  // 今後の機能
  const roadmap = section('home-roadmap', '今後の機能', '次の機能はまだ利用できません。');
  const roadmapGrid = el('div', 'home-card-grid');
  for (const { title, text } of ROADMAP) {
    const card = el('article', 'card');
    card.append(el('span', 'home-badge', '準備中'), el('h3', '', title), el('p', '', text));
    roadmapGrid.append(card);
  }
  roadmap.append(roadmapGrid);

  root.append(hero, areas, categories, budgets, roadmap, notice);
  container.replaceChildren(root);
}
