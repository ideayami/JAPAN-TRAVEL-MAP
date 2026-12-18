/**
 * マイリスト（Phase 8）。原案: Claude（2026-12-17）。
 * お気に入り・行きたい・訪問済みをlocalStorageに保存。
 */
import { PREFECTURES } from '../types';
import type { Spot } from '../types';
import { API_BASE, el, fetchJson, findPrefecture, isRecord, loadWithFallback, STATUS_LABELS } from './shared';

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
  let total = 0;
  let loaded = false;
  let current: ListState = 'want';
  // 一覧（検索結果）に含まれない保存済みスポットの詳細キャッシュ
  const savedSpotCache = new Map<string, Spot>();
  let searchSeq = 0;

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
      const spot = spots.find((s) => s.id === entry.id) ?? savedSpotCache.get(entry.id);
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
    count.textContent = spots.length === 0
      ? '条件に合うスポットはありません。別の言葉や都道府県でもお試しください。'
      : total > spots.length
        ? `全${total.toLocaleString('ja-JP')}件中 ${spots.length}件を表示（言葉を追加すると絞り込めます）`
        : `${spots.length}件`;
    for (const spot of spots) {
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

  // 保存済みだが現在の一覧にないスポットをIDで取得して名前を表示する
  const ensureSavedSpots = async (): Promise<void> => {
    const entries = readEntries() ?? [];
    const missing = [...new Set(entries.map((e) => e.id))]
      .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))
      .filter((id) => !savedSpotCache.has(id) && !spots.some((s) => s.id === id))
      .slice(0, 60);
    if (missing.length === 0) return;
    const fetched = await Promise.allSettled(
      missing.map((id) => fetchJson(`${API_BASE}/api/spots/${encodeURIComponent(id)}`)),
    );
    let added = false;
    for (const result of fetched) {
      if (result.status === 'fulfilled' && isRecord(result.value)
        && typeof result.value.id === 'string') {
        savedSpotCache.set(result.value.id, result.value as unknown as Spot);
        added = true;
      }
    }
    if (added) renderSaved();
  };

  // キーワード・都道府県はAPI側で全件から絞り込む（表示中100件の中だけを探さない）
  const loadSpots = async (): Promise<void> => {
    const seq = ++searchSeq;
    const q = search.value.trim();
    const params = new URLSearchParams({ limit: '100' });
    if (q) params.set('q', q);
    if (prefecture.value) params.set('prefecture', prefecture.value);
    if (!q && !prefecture.value) params.set('sample', '1');
    count.textContent = '検索中…';
    try {
      const data = await fetchJson(`${API_BASE}/api/spots?${params}`);
      if (seq !== searchSeq) return;
      if (!isRecord(data) || !Array.isArray(data.spots)) throw new Error('invalid');
      spots = data.spots as Spot[];
      total = typeof data.total === 'number' ? data.total : spots.length;
      loaded = true;
      message.textContent = !q && !prefecture.value && total > spots.length
        ? `登録${total.toLocaleString('ja-JP')}件からランダムに${spots.length}件を表示しています。キーワードや都道府県で全件から探せます。`
        : '';
    } catch {
      if (seq !== searchSeq) return;
      try {
        const result = await loadWithFallback(
          '/api/spots?limit=100&sample=1', 'spots', 'sample-spots.json',
        );
        if (seq !== searchSeq) return;
        const words = normalize(q).split(/\s+/).filter(Boolean);
        spots = (result.items as Spot[]).filter((spot) => {
          if (prefecture.value && spot.prefectureCode !== prefecture.value) return false;
          const text = normalize(
            `${spot.name} ${spot.municipality} ${spot.category} ${spot.description}`,
          );
          return words.every((word) => text.includes(word));
        });
        total = spots.length;
        loaded = true;
        message.textContent = 'APIに接続できないため、サンプルのスポットを表示しています。';
      } catch {
        count.textContent = 'スポットを読み込めませんでした。時間をおいて再読み込みしてください。';
        return;
      }
    }
    renderResults();
    renderSaved();
    void ensureSavedSpots();
  };

  let debounce: ReturnType<typeof setTimeout> | undefined;
  search.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => void loadSpots(), 300);
  });
  prefecture.addEventListener('change', () => void loadSpots());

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

  void loadSpots();
}
