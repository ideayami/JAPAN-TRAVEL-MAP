/**
 * マイリスト（Phase 8）。原案: Claude（2026-12-17）。
 * お気に入り・行きたい・訪問済みをlocalStorageに保存。
 */
import { PREFECTURES } from '../types';
import type { Spot } from '../types';
import { el, findPrefecture, loadWithFallback, STATUS_LABELS } from './shared';

const STORAGE_KEY = 'japan-travel-map:mylist';
const STATES = [
  { id: 'favorite', label: 'お気に入り' },
  { id: 'want', label: '行きたい' },
  { id: 'visited', label: '訪問済み' },
] as const;

type ListState = (typeof STATES)[number]['id'];
interface Entry { id: string; state: ListState; savedAt: string }

function isEntry(value: unknown): value is Entry {
  const e = value as Entry | null;
  return !!e && typeof e.id === 'string' && typeof e.savedAt === 'string'
    && STATES.some((s) => s.id === e.state);
}

function readEntries(): Entry[] | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(isEntry) : null;
  } catch {
    return null;
  }
}

function writeEntries(entries: Entry[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

const normalize = (text: string): string => text.normalize('NFKC').toLowerCase();

function button(text: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', 'mylist-button', text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function renderMyList(container: HTMLElement): void {
  const root = el('section', 'mylist-page');
  const message = el('p', 'mylist-message');
  message.setAttribute('role', 'status');

  const tabs = el('div', 'mylist-actions');
  const saved = el('div');
  const search = el('input', 'mylist-input');
  search.type = 'search';
  search.placeholder = 'スポット名・市区町村・ジャンル';
  search.setAttribute('aria-label', 'キーワード');
  const prefecture = el('select', 'mylist-input');
  prefecture.setAttribute('aria-label', '都道府県');
  for (const [value, text] of [['', '全国'], ...PREFECTURES.map((p) => [p.code, p.name])]) {
    const option = el('option', '', text);
    option.value = value!;
    prefecture.append(option);
  }
  const filters = el('div', 'mylist-actions');
  filters.append(search, prefecture);
  const count = el('p', 'mylist-note');
  const results = el('div', 'mylist-grid');

  let spots: Spot[] = [];
  let loaded = false;
  let current: ListState = 'want';

  const has = (entries: Entry[], id: string, state: ListState): boolean =>
    entries.some((e) => e.id === id && e.state === state);

  const change = (id: string, state: ListState, add: boolean): void => {
    const entries = readEntries();
    if (!entries) {
      message.textContent = '保存データを読み込めないため、変更できません。';
      return;
    }
    const opposite = state === 'want' ? 'visited' : state === 'visited' ? 'want' : null;
    const next = entries.filter(
      (e) => !(e.id === id && (e.state === state || (add && e.state === opposite))),
    );
    if (add) next.push({ id, state, savedAt: new Date().toISOString() });
    if (!writeEntries(next)) {
      message.textContent = '保存できませんでした。ブラウザの設定を確認してください。';
      return;
    }
    const label = STATES.find((s) => s.id === state)!.label;
    message.textContent = add ? `「${label}」に追加しました。` : `「${label}」から削除しました。`;
    refresh();
  };

  const spotCard = (spot: Spot): HTMLElement => {
    const card = el('article', 'card mylist-card');
    card.append(
      el('h4', 'mylist-name', spot.name),
      el('p', 'mylist-note',
        `${findPrefecture(spot.prefectureCode)?.name ?? ''}${spot.municipality === findPrefecture(spot.prefectureCode)?.name ? '' : spot.municipality}／${spot.category}`
        + `／情報状態：${STATUS_LABELS[spot.status]}`),
    );
    return card;
  };

  const renderSaved = (): void => {
    const entries = readEntries();
    tabs.replaceChildren();
    saved.replaceChildren();
    if (!entries) {
      saved.append(el('p', 'mylist-error', '保存データを読み込めませんでした。'));
      return;
    }
    for (const state of STATES) {
      const total = entries.filter((e) => e.state === state.id).length;
      const tab = button(`${state.label}（${total}件）`, () => {
        current = state.id;
        renderSaved();
        tabs.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      });
      tab.setAttribute('aria-pressed', String(state.id === current));
      tabs.append(tab);
    }
    const items = entries
      .filter((e) => e.state === current)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    if (items.length === 0) {
      saved.append(el('p', 'mylist-note', 'まだ登録がありません。下の一覧から追加できます。'));
      return;
    }
    const grid = el('div', 'mylist-grid');
    for (const entry of items) {
      const spot = spots.find((s) => s.id === entry.id);
      let card: HTMLElement;
      if (spot) {
        card = spotCard(spot);
      } else {
        card = el('article', 'card mylist-card');
        card.append(el('p', '', loaded
          ? `現在の一覧にないスポットです（ID：${entry.id}）`
          : `スポット情報を取得できていません（ID：${entry.id}）`));
      }
      card.append(
        el('p', 'mylist-note', `登録日時：${new Date(entry.savedAt).toLocaleString('ja-JP')}`),
        button('削除', () => change(entry.id, entry.state, false)),
      );
      grid.append(card);
    }
    saved.append(grid);
  };

  const syncButtons = (): void => {
    const entries = readEntries() ?? [];
    results.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((node) => {
      const pressed = has(entries, node.dataset.id!, node.dataset.state as ListState);
      node.setAttribute('aria-pressed', String(pressed));
    });
  };

  const renderResults = (): void => {
    results.replaceChildren();
    if (!loaded) return;
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    const found = spots.filter((spot) => {
      if (prefecture.value && spot.prefectureCode !== prefecture.value) return false;
      const text = normalize(
        `${spot.name} ${spot.municipality} ${spot.category} ${spot.description}`,
      );
      return words.every((word) => text.includes(word));
    });
    count.textContent = found.length === 0 ? '条件に合うスポットはありません。' : `${found.length}件`;
    for (const spot of found) {
      const card = spotCard(spot);
      const actions = el('div', 'mylist-actions');
      for (const state of STATES) {
        const node = button(state.label, () => {
          change(spot.id, state.id, node.getAttribute('aria-pressed') !== 'true');
        });
        node.dataset.id = spot.id;
        node.dataset.state = state.id;
        node.setAttribute('aria-label', `${spot.name}：${state.label}`);
        actions.append(node);
      }
      card.append(actions);
      results.append(card);
    }
    syncButtons();
  };

  const refresh = (): void => {
    renderSaved();
    syncButtons();
  };

  search.addEventListener('input', renderResults);
  prefecture.addEventListener('change', renderResults);

  root.append(
    el('h2', '', 'マイリスト'),
    el('p', 'mylist-note', 'このブラウザだけに保存します（スポットID・状態・日時のみ）。閲覧データを消すと失われ、他の端末とは共有されません。'),
    message, tabs, saved,
    el('h3', '', 'スポットを探して追加'),
    filters, count, results,
  );
  container.replaceChildren(root);
  count.textContent = '読み込み中…';
  renderSaved();

  void (async () => {
    try {
      const result = await loadWithFallback('/api/spots?limit=100&sample=1', 'spots', 'sample-spots.json');
      spots = result.items as Spot[];
      loaded = true;
      if (result.isSample) {
        message.textContent = 'APIに接続できないため、サンプルのスポットを表示しています。';
      } else if (result.total > spots.length) {
        message.textContent = `登録${result.total}件のうち${spots.length}件を表示しています。`;
      }
      renderResults();
      renderSaved();
    } catch {
      count.textContent = 'スポットを読み込めませんでした。時間をおいて再読み込みしてください。';
    }
  })();
}
