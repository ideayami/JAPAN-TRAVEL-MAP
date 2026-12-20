/**
 * 全国観光マップ画面。
 * 原案: Claude（2026-12-17）。南西諸島は左上の別枠に描く。
 */
import { PREFECTURES, SPOT_CATEGORIES } from '../types';
import type { Spot, SpotStatus } from '../types';
import { OFFICIAL_SPOT_LINKS } from './shared';

interface PrefectureFeature {
  properties: { areaCode: string; areaName: string };
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const K = Math.cos((37 * Math.PI) / 180);

// 本土は経度129〜146・緯度31〜45.5。それより南は左上の別枠に描く。
const MAIN = { lon: 129, lat: 45.5, scale: 60, x: 30, y: 30 };
const INSET = { lon: 122.9, lat: 31, scale: 40, x: 20, y: 20 };

const VIEW_WIDTH = 875;
const VIEW_HEIGHT = 930;

const STATUS_LABELS: Record<SpotStatus, string> = {
  official: '公式情報',
  verified: '確認済み',
  community: '利用者投稿',
  estimated: '推定',
  unverified: '未確認',
  expired: '情報が古い可能性あり',
};

function el<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  className = '',
  text?: string,
): HTMLElementTagNameMap[T] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl<T extends keyof SVGElementTagNameMap>(
  tag: T,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[T] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function project(lon: number, lat: number, south = lat < MAIN.lat - 14.5): [number, number] {
  const frame = south ? INSET : MAIN;
  return [
    frame.x + (lon - frame.lon) * K * frame.scale,
    frame.y + (frame.lat - lat) * frame.scale,
  ];
}

function isDrawable(lon: number, lat: number): boolean {
  return lat >= 31
    ? lon >= 128 && lon <= 146.5 && lat <= 46
    : lon >= 122.5 && lon <= 131.5 && lat >= 23.5;
}

function featurePath(feature: PrefectureFeature): string {
  const { geometry } = feature;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let d = '';
  for (const polygon of polygons) {
    const outer = polygon[0] ?? [];
    if (outer.length === 0) continue;
    const lon = outer.reduce((sum, c) => sum + (c[0] ?? 0), 0) / outer.length;
    const lat = outer.reduce((sum, c) => sum + (c[1] ?? 0), 0) / outer.length;
    if (!isDrawable(lon, lat)) continue;
    for (const ring of polygon) {
      const points = ring.map(([x = 0, y = 0]) =>
        project(x, y, lat < 31).map((v) => v.toFixed(1)).join(','));
      if (points.length >= 3) d += `M${points.join('L')}Z`;
    }
  }
  return d;
}

function hasPosition(spot: Spot): spot is Spot & { latitude: number; longitude: number } {
  return Number.isFinite(spot.latitude) && Number.isFinite(spot.longitude);
}

function isSpot(value: unknown): value is Spot {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return ['id', 'name', 'category', 'prefectureCode', 'municipality', 'description', 'status']
    .every((key) => typeof s[key] === 'string');
}

const API_BASE = 'https://japan-travel-map-api.ideayami1021-292.workers.dev';

/** 検索APIからスポットを取得。都道府県指定時は全件をページング取得する */
async function fetchSpots(prefectureCode = '', category = ''): Promise<unknown> {
  try {
    const all: unknown[] = [];
    let offset = 0;
    for (;;) {
      const params = new URLSearchParams({ limit: '1000', offset: String(offset) });
      if (prefectureCode) params.set('prefecture', prefectureCode);
      if (category) params.set('category', category);
      // 全国・全ジャンル表示は地域が偏らないようランダム抽出する
      if (!prefectureCode && !category) params.set('sample', '1');
      const response = await fetch(`${API_BASE}/api/spots?${params}`, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { spots?: unknown; total?: unknown };
      if (!Array.isArray(data.spots)) throw new Error('形式が不正です');
      all.push(...data.spots);
      offset += data.spots.length;
      // 全国・全ジャンル表示はランダム抽出1000件まで（都道府県かジャンルを選ぶと全件取得）
      if ((!prefectureCode && !category) || data.spots.length === 0
        || (typeof data.total === 'number' && offset >= data.total)) break;
    }
    return all;
  } catch {
    return fetchJson('data/sample-spots.json');
  }
}

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function externalLink(value: string | null, text: string): HTMLElement | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const link = el('a', 'map-link', text);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch {
    return null;
  }
}

function activate(node: SVGElement, label: string, action: () => void): void {
  node.setAttribute('tabindex', '0');
  node.setAttribute('role', 'button');
  node.setAttribute('aria-label', label);
  const title = svgEl('title');
  title.textContent = label;
  node.append(title);
  node.addEventListener('click', action);
  node.addEventListener('keydown', (event) => {
    const key = (event as KeyboardEvent).key;
    if (key !== 'Enter' && key !== ' ') return;
    event.preventDefault();
    action();
  });
}

export function renderMap(container: HTMLElement): void {
  const root = el('section', 'map-page');
  const loading = el('p', 'map-message', '読み込み中…');
  root.append(el('h2', 'map-title', '全国観光マップ'), loading);
  container.replaceChildren(root);
  void load(root, loading);
}

async function load(root: HTMLElement, loading: HTMLElement): Promise<void> {
  const [geoResult, spotResult] = await Promise.allSettled([
    fetchJson('data/geography/prefectures.geojson'),
    fetchSpots(),
  ]);
  loading.remove();

  const showError = (text: string): void => {
    const error = el('p', 'map-error', text);
    error.setAttribute('role', 'alert');
    root.append(error);
  };

  let features: PrefectureFeature[] = [];
  const geo = geoResult.status === 'fulfilled'
    ? geoResult.value as { features?: PrefectureFeature[] } | null
    : null;
  if (Array.isArray(geo?.features)) features = geo.features;
  else showError('地図データを読み込めませんでした。');

  let spots: Spot[] = [];
  const raw = spotResult.status === 'fulfilled' ? spotResult.value : null;
  // raw はAPIまたはサンプルJSON由来の配列
  const spotsLoaded = Array.isArray(raw);
  if (Array.isArray(raw)) {
    spots = raw.filter(isSpot);
    if (spots.length < raw.length) {
      showError(`形式が正しくないスポット${raw.length - spots.length}件は表示していません。`);
    }
  } else {
    showError('スポットデータを読み込めませんでした。');
  }

  let prefectureCode = '';
  let category = '';
  let keyword = '';
  let selectedId = '';
  let pendingSpotId = '';

  const prefectureSelect = el('select', 'map-select');
  const categorySelect = el('select', 'map-select');
  const addOption = (select: HTMLSelectElement, value: string, text: string): void => {
    const option = el('option', '', text);
    option.value = value;
    select.append(option);
  };
  addOption(prefectureSelect, '', '全国');
  PREFECTURES.forEach((p) => addOption(prefectureSelect, p.code, p.name));
  addOption(categorySelect, '', '全ジャンル');
  SPOT_CATEGORIES.forEach((c) => addOption(categorySelect, c, c));

  const keywordInput = el('input', 'map-select map-search');
  keywordInput.type = 'search';
  keywordInput.placeholder = 'スポット名・市区町村で検索';
  keywordInput.maxLength = 50;

  const controls = el('div', 'map-controls');
  for (const [text, select] of [['都道府県', prefectureSelect], ['ジャンル', categorySelect]] as const) {
    const label = el('label', 'map-control');
    label.append(el('span', '', text), select);
    controls.append(label);
  }
  const keywordLabel = el('label', 'map-control');
  keywordLabel.append(el('span', '', 'キーワード'), keywordInput);
  controls.append(keywordLabel);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
    class: 'map-svg',
    role: 'group',
    'aria-label': '日本の観光マップ',
  });
  svg.append(svgEl('rect', { x: 10, y: 10, width: 290, height: 300, class: 'map-inset' }));
  const insetLabel = svgEl('text', { x: 20, y: 34, class: 'map-inset-label' });
  insetLabel.textContent = '南西諸島';
  svg.append(insetLabel);

  const areas = new Map<string, SVGPathElement>();
  const pinLayer = svgEl('g');

  const detail = el('article', 'map-detail');
  detail.setAttribute('aria-live', 'polite');
  const heading = el('h3', 'map-list-title');
  const list = el('ul', 'map-list');

  const visibleSpots = (): Spot[] => spots.filter((s) =>
    (!category || s.category === category)
    && (!keyword || s.name.includes(keyword) || s.municipality.includes(keyword)
      || s.category.includes(keyword)));

  const renderDetail = (spot: Spot | undefined): void => {
    detail.replaceChildren();
    detail.hidden = !spot;
    if (!spot) return;

    const info = el('dl', 'map-info');
    const add = (term: string, text: string): void => {
      info.append(el('dt', '', term), el('dd', '', text));
    };
    const prefecture = PREFECTURES.find((p) => p.code === spot.prefectureCode)?.name ?? '';
    add('カテゴリ', spot.category);
    add('所在地', spot.address || `${prefecture}${spot.municipality}`);
    add('営業時間', spot.openingHours ?? '未確認');
    add('定休日', spot.holiday ?? '未確認');
    add('料金', spot.price ?? '未確認');
    add('情報状態', STATUS_LABELS[spot.status] ?? '未確認');
    add('確認日', spot.verifiedAt ?? '未確認');

    detail.append(
      el('h3', 'map-detail-name', spot.name),
      el('p', '', spot.description),
      info,
    );
    const officialFallback = OFFICIAL_SPOT_LINKS[spot.id];
    const links = [
      externalLink(spot.officialUrl, '公式サイト'),
      externalLink(spot.sourceUrl, '情報の出典'),
      ...(spot.officialUrl || !officialFallback
        ? []
        : [externalLink(officialFallback.url, `公式サイト（${officialFallback.name}・2026-12-20確認）`)]),
    ].filter((link): link is HTMLElement => link !== null);
    if (links.length > 0) {
      const row = el('p', 'map-links');
      row.append(...links);
      detail.append(row);
    } else {
      detail.append(el('p', 'map-note', '公式サイト・出典は未登録です。'));
    }
    if (!hasPosition(spot)) {
      detail.append(el('p', 'map-note', '位置が未確認のため、地図には表示していません。'));
    } else {
      const rad = Math.PI / 180;
      const nearby = spots
        .filter((s) => s.id !== spot.id && hasPosition(s))
        .map((s) => {
          const x = ((s.longitude as number) - spot.longitude) * rad
            * Math.cos((((s.latitude as number) + spot.latitude) / 2) * rad);
          const y = ((s.latitude as number) - spot.latitude) * rad;
          return { s, km: Math.hypot(x, y) * 6371 };
        })
        .filter((r) => r.km <= 10)
        .sort((a, b) => a.km - b.km)
        .slice(0, 5);
      if (nearby.length > 0) {
        const box = el('div', 'map-nearby');
        box.append(el('h4', '', '近くのスポット（直線距離）'));
        for (const { s, km } of nearby) {
          const btn = el('button', 'map-list-button', `${s.name}（約${km.toFixed(1)}km・${s.category}）`);
          btn.type = 'button';
          btn.addEventListener('click', () => selectSpot(s));
          box.append(btn);
        }
        detail.append(box);
      }
    }
    detail.append(el('p', 'map-note', '訪問前に最新の情報を確認してください。'));
  };

  const update = (): void => {
    const filtered = visibleSpots();
    const inArea = filtered.filter((s) => !prefectureCode || s.prefectureCode === prefectureCode);
    if (!inArea.some((s) => s.id === selectedId)) selectedId = '';

    prefectureSelect.value = prefectureCode;
    for (const [code, path] of areas) {
      const selected = code === prefectureCode;
      path.classList.toggle('map-selected', selected);
      path.setAttribute('aria-pressed', String(selected));
    }

    const focusedId = pinLayer.contains(document.activeElement)
      ? document.activeElement?.getAttribute('data-id')
      : null;
    pinLayer.replaceChildren();
    const ordered = [...filtered].sort(
      (a, b) => Number(a.id === selectedId) - Number(b.id === selectedId),
    );
    for (const spot of ordered) {
      if (!hasPosition(spot) || !isDrawable(spot.longitude, spot.latitude)) continue;
      const [cx, cy] = project(spot.longitude, spot.latitude, spot.latitude < 31);
      const selected = spot.id === selectedId;
      const pin = svgEl('circle', {
        cx, cy, r: selected ? 13 : 9,
        class: selected ? 'map-pin map-pin-selected' : 'map-pin',
        'data-id': spot.id,
      });
      activate(pin, spot.name, () => selectSpot(spot));
      pinLayer.append(pin);
      if (spot.id === focusedId) pin.focus();
    }

    const areaName = PREFECTURES.find((p) => p.code === prefectureCode)?.name ?? '全国';
    heading.textContent = `${areaName}のスポット（${spotsLoaded ? `${inArea.length}件` : '取得失敗'}）`;
    list.replaceChildren(...inArea.slice(0, 300).map((spot) => {
      const button = el('button', 'map-list-button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(spot.id === selectedId));
      button.append(
        el('span', 'map-list-name', spot.name),
        el('span', 'map-list-meta', `${spot.category}・${spot.municipality}`),
      );
      button.addEventListener('click', () => selectSpot(spot));
      const item = el('li');
      item.append(button);
      return item;
    }));
    if (inArea.length > 300) {
      list.append(el('li', 'map-note', `表示は先頭300件までです（全${inArea.length}件）。ジャンルで絞り込んでください。`));
    }
    if (spotsLoaded && inArea.length === 0) {
      list.append(el('li', 'map-note', keyword
        ? 'キーワードに合うスポットがありません。都道府県を選ぶと、その県の全スポットから探せます。'
        : '条件に合うスポットはまだ登録されていません。'));
    }
    renderDetail(inArea.find((s) => s.id === selectedId));
  };

  const selectSpot = (spot: Spot): void => {
    const fromList = list.contains(document.activeElement);
    selectedId = spot.id;
    prefectureCode = spot.prefectureCode;
    update();
    if (fromList) list.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'nearest' });
  };

  let fetchSequence = 0;
  const selectPrefecture = (code: string): void => {
    prefectureCode = code;
    selectedId = '';
    update();
    if (!code) return;
    const current = ++fetchSequence;
    heading.textContent = '読み込み中…';
    void fetchSpots(code).then((raw) => {
      if (current !== fetchSequence || prefectureCode !== code) return;
      if (Array.isArray(raw)) {
        const fetched = raw.filter(isSpot);
        if (fetched.length > 0) spots = fetched;
      }
      if (pendingSpotId) {
        const target = spots.find((s) => s.id === pendingSpotId);
        if (target) selectedId = target.id;
        pendingSpotId = '';
      }
      update();
      if (selectedId) detail.scrollIntoView({ block: 'nearest' });
    });
  };

  for (const feature of features) {
    const code = feature.properties.areaCode.slice(0, 2);
    const path = svgEl('path', {
      d: featurePath(feature), class: 'map-area', 'fill-rule': 'evenodd',
    });
    activate(path, feature.properties.areaName, () => selectPrefecture(code));
    areas.set(code, path);
    svg.append(path);
  }
  svg.append(pinLayer);

  let keywordTimer = 0;
  keywordInput.addEventListener('input', () => {
    window.clearTimeout(keywordTimer);
    keywordTimer = window.setTimeout(() => {
      keyword = keywordInput.value.trim();
      selectedId = '';
      update();
    }, 200);
  });
  prefectureSelect.addEventListener('change', () => selectPrefecture(prefectureSelect.value));
  categorySelect.addEventListener('change', () => {
    category = categorySelect.value;
    if (!prefectureCode && category) {
      const current = ++fetchSequence;
      heading.textContent = '読み込み中…';
      void fetchSpots('', category).then((raw) => {
        if (current !== fetchSequence || prefectureCode) return;
        if (Array.isArray(raw)) {
          const fetched = raw.filter(isSpot);
          if (fetched.length > 0) spots = fetched;
        }
        update();
      });
    }
    update();
  });

  const figure = el('div', 'map-figure card');
  if (features.length > 0) {
    figure.append(
      svg,
      el('p', 'map-note', '地図：国土数値情報（行政区域データ）（国土交通省）を加工して作成。一部の離島は省略しています。'),
    );
  }
  const panel = el('div', 'map-panel card');
  panel.append(detail, heading, list);
  const layout = el('div', 'map-layout');
  if (features.length > 0) layout.append(figure);
  layout.append(panel);
  root.append(controls, layout);
  update();
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const prefParam = params.get('pref') ?? '';
  const catParam = params.get('cat') ?? '';
  const keywordParam = (params.get('q') ?? '').trim().slice(0, 50);
  if (keywordParam) {
    keyword = keywordParam;
    keywordInput.value = keywordParam;
    update();
  }
  pendingSpotId = (params.get('spot') ?? '').slice(0, 64);
  if (catParam && SPOT_CATEGORIES.includes(catParam as never)) {
    category = catParam;
    categorySelect.value = catParam;
  }
  if (prefParam && PREFECTURES.some((p) => p.code === prefParam)) {
    selectPrefecture(prefParam);
  } else if (category) {
    categorySelect.dispatchEvent(new Event('change'));
  }
}
