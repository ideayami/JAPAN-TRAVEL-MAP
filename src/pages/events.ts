/**
 * イベント一覧画面（Phase 4）。原案: Claude（2026-12-17）。
 * APIにデータがない間はサンプルJSONを表示し、その旨を注記する。
 */
import { PREFECTURES } from '../types';
import type { EventItem } from '../types';
import { STATUS_LABELS, el, findPrefecture, isRecord, loadWithFallback } from './shared';

const DATE_RE = /^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/;

function isDateString(v: unknown): v is string {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const day = v.slice(0, 10);
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

function isNullableString(v: unknown): v is string | null {
  return v === null || typeof v === 'string';
}

function isEventItem(v: unknown): v is EventItem {
  if (!isRecord(v)) return false;
  return (
    ['id', 'name', 'category', 'municipality'].every(
      (k) => typeof v[k] === 'string' && v[k] !== '',
    ) &&
    findPrefecture(v.prefectureCode) !== undefined &&
    isDateString(v.startAt) &&
    (v.endAt === null || isDateString(v.endAt)) &&
    ['venue', 'price', 'officialUrl', 'sourceUrl', 'verifiedAt'].every((k) =>
      isNullableString(v[k]),
    ) &&
    typeof v.status === 'string' &&
    Object.hasOwn(STATUS_LABELS, v.status)
  );
}

function todayInJapan(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function formatDate(value: string): string {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  const time = value.slice(11, 16);
  return `${y}年${m}月${d}日${time ? ` ${time}` : ''}`;
}

function formatPeriod({ startAt, endAt }: EventItem): string {
  const start = formatDate(startAt);
  if (endAt === null) return `${start}〜`;
  if (startAt.slice(0, 10) !== endAt.slice(0, 10)) return `${start}〜${formatDate(endAt)}`;
  const endTime = endAt.slice(11, 16);
  return endTime && endTime !== startAt.slice(11, 16) ? `${start}〜${endTime}` : start;
}

function externalLink(url: string | null, label: string): HTMLAnchorElement | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const a = el('a', 'events-link', label);
    a.href = parsed.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  } catch {
    return null;
  }
}

function createCard(event: EventItem): HTMLElement {
  const card = el('article', 'card events-card');
  const place = [findPrefecture(event.prefectureCode)?.name, event.municipality, event.venue]
    .filter(Boolean)
    .join(' ');
  const today = todayInJapan();
  const startDay = event.startAt?.slice(0, 10) ?? '';
  const endDay = event.endAt?.slice(0, 10) ?? startDay;
  const daysBetween = (a: string, b: string) =>
    Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  const badge = startDay && startDay <= today && today <= endDay
    ? endDay === today
      ? '開催中・本日まで'
      : `開催中・あと${daysBetween(today, endDay)}日`
    : startDay > today
      ? daysBetween(today, startDay) === 1
        ? '明日から'
        : `あと${daysBetween(today, startDay)}日で開始`
      : '';
  card.append(
    el('h3', 'events-name', badge ? `【${badge}】${event.name}` : event.name),
    el('p', 'events-period', formatPeriod(event)),
    el('p', '', place),
    el('p', 'events-meta', `カテゴリ: ${event.category}`),
    el('p', 'events-meta', `料金: ${event.price || '未確認'}`),
    el('p', 'events-meta', `情報ステータス: ${STATUS_LABELS[event.status]}`),
    el('p', 'events-meta', `確認日: ${event.verifiedAt || '未確認'}`),
  );
  const links = el('p', 'events-links');
  for (const link of [
    externalLink(event.officialUrl, '公式サイト'),
    externalLink(event.sourceUrl, '出典'),
  ]) {
    if (link) links.append(link);
  }
  if (links.childElementCount > 0) card.append(links);
  return card;
}

function createSelect(label: string, options: ReadonlyArray<readonly [string, string]>) {
  const wrapper = el('label', 'events-field');
  const select = el('select', 'map-select');
  for (const [value, text] of options) {
    const option = el('option', '', text);
    option.value = value;
    select.append(option);
  }
  wrapper.append(el('span', '', label), select);
  return { wrapper, select };
}

export function renderEvents(container: HTMLElement): void {
  const root = el('section', 'events-page');
  const status = el('p', 'events-status', '読み込み中…');
  status.setAttribute('role', 'status');
  root.append(
    el('h2', 'events-title', 'イベント'),
    el(
      'p',
      'events-lead',
      '開催期間・料金は確認できた公式情報を優先し、未確認の項目は「未確認」と表示します。お出かけ前に公式サイトで最新情報をご確認ください。',
    ),
    status,
  );
  container.replaceChildren(root);

  void load();

  async function load(): Promise<void> {
    try {
      const today = todayInJapan();
      const { items, isSample } = await loadWithFallback(
        `/api/events?from=${today}&limit=100`,
        'events',
        'sample-events.json',
      );
      const valid = items.filter(isEventItem);
      const events = valid
        .filter((e) => (e.endAt ?? e.startAt).slice(0, 10) >= today)
        .sort((a, b) => {
          // 開催中を先に（終了が近い順）、次に開催予定（開始が近い順）
          const aOngoing = a.startAt.slice(0, 10) <= today;
          const bOngoing = b.startAt.slice(0, 10) <= today;
          if (aOngoing !== bOngoing) return aOngoing ? -1 : 1;
          return aOngoing
            ? (a.endAt ?? a.startAt).localeCompare(b.endAt ?? b.startAt)
            : a.startAt.localeCompare(b.startAt);
        });
      status.remove();
      show(events, isSample, items.length - valid.length);
    } catch {
      status.className = 'map-error';
      status.setAttribute('role', 'alert');
      status.textContent = 'イベント情報を読み込めませんでした。時間をおいて再度お試しください。';
    }
  }

  function show(events: EventItem[], isSample: boolean, excluded: number): void {
    if (isSample) {
      root.append(
        el(
          'p',
          'events-note',
          'サンプルデータを表示しています（出典と確認日を付けた初期データです）。',
        ),
      );
    }
    if (excluded > 0) {
      root.append(el('p', 'events-note', `形式が不正な${excluded}件を除外しました`));
    }
    const prefecture = createSelect('都道府県', [
      ['', '全国'],
      ...PREFECTURES.map((p) => [String(p.code), p.name] as const),
    ]);
    const categories = [...new Set(events.map((e) => e.category))].sort((a, b) =>
      a.localeCompare(b, 'ja'),
    );
    const category = createSelect('カテゴリ', [
      ['', 'すべて'],
      ...categories.map((c) => [c, c] as const),
    ]);
    const keywordField = el('label', 'events-field');
    const keyword = el('input', 'map-select');
    keyword.type = 'search';
    keyword.placeholder = '名前・市区町村・会場';
    keywordField.append(el('span', '', 'キーワード'), keyword);
    const ongoingField = el('label', 'events-field');
    const ongoing = el('input', '');
    ongoing.type = 'checkbox';
    ongoingField.append(ongoing, el('span', '', '開催中のみ'));

    // 他ページからのリンク（#/events?pref=13&cat=祭り&q=…）で条件を引き継ぐ
    const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const prefParam = params.get('pref');
    if (prefParam && [...prefecture.select.options].some((o) => o.value === prefParam)) {
      prefecture.select.value = prefParam;
    }
    const catParam = params.get('cat');
    if (catParam && categories.includes(catParam)) category.select.value = catParam;
    keyword.value = params.get('q') ?? '';
    ongoing.checked = params.get('ongoing') === '1';

    const filters = el('div', 'events-filters');
    filters.append(prefecture.wrapper, category.wrapper, keywordField, ongoingField);
    const count = el('p', 'events-count');
    count.setAttribute('aria-live', 'polite');
    const list = el('div', 'events-list');

    root.append(filters, count, list);

    const update = (): void => {
      const pref = prefecture.select.value;
      const cat = category.select.value;
      const word = keyword.value.trim().toLowerCase();
      const today = todayInJapan();
      const matched = events.filter(
        (e) =>
          (!ongoing.checked ||
            (e.startAt.slice(0, 10) <= today && today <= (e.endAt ?? e.startAt).slice(0, 10))) &&
          (!pref || Number(e.prefectureCode) === Number(pref)) &&
          (!cat || e.category === cat) &&
          (!word ||
            [e.name, e.municipality, e.venue ?? ''].some((t) =>
              t.toLowerCase().includes(word),
            )),
      );
      count.textContent = matched.length === events.length
        ? `${matched.length}件`
        : `全${events.length}件中 ${matched.length}件`;
      list.replaceChildren(
        ...(matched.length > 0
          ? matched.map(createCard)
          : [el('p', 'events-empty', '条件に合うイベントがありません')]),
      );
    };
    prefecture.select.addEventListener('change', update);
    category.select.addEventListener('change', update);
    keyword.addEventListener('input', update);
    ongoing.addEventListener('change', update);
    update();
  }
}
