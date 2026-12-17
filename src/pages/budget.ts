/**
 * 予算別旅行プラン画面（Phase 5）。原案: Claude（2026-12-17）。
 * 交通費・食事代・宿泊費は仮の目安による概算。確認済み料金のみ合計に入れる。
 */
import { PREFECTURES, SPOT_CATEGORIES } from '../types';
import type { Spot } from '../types';
import { el, findPrefecture, loadWithFallback, STATUS_LABELS } from './shared';

const STORAGE_KEY = 'japan-travel-map:budget-plans';
const MAX_SAVED = 20;
const BUDGETS = [1000, 3000, 5000, 10000, 20000, 30000, 50000];

type Range = [min: number, max: number];

// 以下の金額は、このサイトが計算用に置いた仮の目安。実勢価格の調査に基づく値ではない
const TRANSPORT: Record<string, { range: Range; perCar?: boolean; note: string }> = {
  徒歩: { range: [0, 0], note: '交通費なし' },
  電車: { range: [500, 3000], note: '現地周辺の乗車券' },
  バス: { range: [400, 1500], note: '現地周辺の運賃・一日券' },
  自動車: { range: [1500, 8000], perCar: true, note: '燃料・駐車場・通行料（レンタカー代は除く）' },
  自転車: { range: [0, 2000], note: '自分の自転車〜レンタル' },
};
const MEALS: Record<'day' | 'stay', Range> = { day: [800, 3000], stay: [3000, 9000] };
const LODGING: Range = [5000, 15000]; // 1人1泊

interface Candidate {
  name: string;
  category: string;
  municipality: string;
  status: string;
  fee: number | null;
  priceNote: string;
}

interface CostRow { label: string; basis: string; min: number; max: number }

interface Plan {
  id: string;
  savedAt: string;
  title: string;
  budget: number;
  people: number;
  spots: Candidate[];
  rows: CostRow[];
}

const yen = (value: number): string => `${Math.round(value).toLocaleString('ja-JP')}円`;
const yenRange = (min: number, max: number): string =>
  min === max ? yen(min) : `${yen(min)}〜${yen(max)}`;

function confirmedFee(spot: Spot): number | null {
  const confirmed = (spot.status === 'official' || spot.status === 'verified') && spot.verifiedAt;
  if (!confirmed || !spot.price) return null;
  const text = spot.price.normalize('NFKC').trim();
  if (text === '無料') return 0;
  const match = /^(?:(?:大人|一般)\s*:?\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*円$/.exec(text);
  return match ? Number(match[1]!.replaceAll(',', '')) : null;
}

function toCandidate(spot: Spot): Candidate {
  const fee = confirmedFee(spot);
  let priceNote = '料金未確認';
  if (fee !== null) priceNote = `${yen(fee)}（確認日 ${spot.verifiedAt}）`;
  else if (spot.price) priceNote = `料金未確認（参考表記：${spot.price}）`;
  return {
    name: spot.name,
    category: spot.category,
    municipality: spot.municipality,
    status: STATUS_LABELS[spot.status],
    fee,
    priceNote,
  };
}

function baseCosts(transport: string, people: number, stay: boolean): CostRow[] {
  const days = stay ? 2 : 1;
  const t = TRANSPORT[transport]!;
  const factor = (t.perCar ? Math.ceil(people / 5) / people : 1) * days;
  const meals = MEALS[stay ? 'stay' : 'day'];
  const rows: CostRow[] = [
    {
      label: `交通費（概算・${transport}）`,
      basis: `${t.perCar ? '1台' : '1人'}1日 ${yenRange(...t.range)} × ${days}日：${t.note}`,
      min: t.range[0] * factor,
      max: t.range[1] * factor,
    },
    {
      label: '食事代（概算）',
      basis: stay ? '1泊2日の食事（宿の食事なしの想定）' : '昼食と軽食',
      min: meals[0],
      max: meals[1],
    },
  ];
  if (stay) {
    rows.push({ label: '宿泊費（概算）', basis: '1人1泊の仮の目安', min: LODGING[0], max: LODGING[1] });
  }
  return rows;
}

function choose(spots: Spot[], remaining: number, limit: number): Candidate[] {
  const all = spots.map(toCandidate);
  const chosen: Candidate[] = [];
  let used = 0;
  const known = all.filter((c) => c.fee !== null).sort((a, b) => a.fee! - b.fee!);
  for (const c of known) {
    if (chosen.length < limit && (c.fee === 0 || used + c.fee! <= remaining)) {
      chosen.push(c);
      used += c.fee!;
    }
  }
  chosen.push(...all.filter((c) => c.fee === null).slice(0, limit - chosen.length));
  return chosen;
}

function totals(plan: Plan): { min: number; max: number; unknown: number } {
  const fees = plan.spots.reduce((sum, c) => sum + (c.fee ?? 0), 0);
  return {
    min: plan.rows.reduce((sum, r) => sum + r.min, fees),
    max: plan.rows.reduce((sum, r) => sum + r.max, fees),
    unknown: plan.spots.filter((c) => c.fee === null).length,
  };
}

function planCard(plan: Plan): HTMLElement {
  const card = el('article', 'card budget-result');
  const { min, max, unknown } = totals(plan);

  let verdict = `概算では予算内です（残り ${yen(plan.budget - max)} 以上）。`;
  let level = 'ok';
  if (min > plan.budget) {
    verdict = `予算超過：最も安い見積もりでも ${yen(min - plan.budget)} 超えます。`;
    level = 'over';
  } else if (max > plan.budget) {
    verdict = `予算を超える可能性があります（上限では ${yen(max - plan.budget)} 超過）。`;
    level = 'risk';
  }
  if (unknown > 0) verdict += ` 料金未確認の${unknown}件の入場料は含んでいません。`;

  card.append(
    el('h3', 'budget-result-title', plan.title),
    el('p', '', `予算：1人 ${yen(plan.budget)}／${plan.people}人`),
    el('p', `budget-verdict budget-verdict-${level}`, verdict),
    el('h4', '', 'スポット候補'),
  );

  const list = el('ul', 'budget-spots');
  for (const spot of plan.spots) {
    const item = el('li');
    item.append(
      el('strong', '', spot.name),
      el('span', '', `${spot.category}・${spot.municipality}／情報状態：${spot.status}`),
      el('span', spot.fee === null ? 'budget-unknown' : '', spot.priceNote),
    );
    list.append(item);
  }
  if (plan.spots.length === 0) list.append(el('li', '', '条件に合う候補がありません。'));

  const table = el('table', 'budget-table');
  table.append(el('caption', '', '費用内訳（1人あたり）'));
  const body = el('tbody');
  const addRow = (label: string, amount: string, basis: string): void => {
    const row = el('tr');
    const head = el('th', '', label);
    head.scope = 'row';
    row.append(head, el('td', 'budget-amount', amount), el('td', 'budget-basis', basis));
    body.append(row);
  };
  for (const r of plan.rows) addRow(r.label, yenRange(r.min, r.max), r.basis);
  const fees = plan.spots.reduce((sum, c) => sum + (c.fee ?? 0), 0);
  const knownCount = plan.spots.length - unknown;
  addRow(
    '入場料（確認済み分）',
    knownCount > 0 ? yen(fees) : '合計に含めず',
    `確認済み ${knownCount}件／未確認 ${unknown}件`,
  );
  addRow('合計（概算）', yenRange(min, max), `${plan.people}人分：${yenRange(min * plan.people, max * plan.people)}`);
  table.append(body);

  card.append(
    list,
    table,
    el('p', 'budget-note', '交通費・食事代・宿泊費は、このサイトが置いた仮の目安で、確定料金ではありません。自宅から目的地までの往復交通費は含みません。'),
  );
  return card;
}

function isPlan(value: unknown): value is Plan {
  const p = value as Plan | null;
  return !!p && typeof p.id === 'string' && typeof p.title === 'string'
    && typeof p.savedAt === 'string' && Number.isFinite(p.budget) && Number.isFinite(p.people)
    && Array.isArray(p.spots) && p.spots.every((s) => s && typeof s.name === 'string')
    && Array.isArray(p.rows) && p.rows.every((r) => r && Number.isFinite(r.min) && Number.isFinite(r.max));
}

function readPlans(): Plan[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(isPlan) : [];
  } catch {
    return [];
  }
}

function writePlans(plans: Plan[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
    return true;
  } catch {
    return false;
  }
}

function button(text: string, onClick?: () => void): HTMLButtonElement {
  const node = el('button', 'button budget-button', text);
  node.type = 'button';
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

function field(label: string, control: HTMLElement): HTMLElement {
  const node = el('label', 'budget-field');
  node.append(el('span', '', label), control);
  return node;
}

function selectOf(options: [value: string, text: string][]): HTMLSelectElement {
  const select = el('select', 'budget-input');
  for (const [value, text] of options) {
    const option = el('option', '', text);
    option.value = value;
    select.append(option);
  }
  return select;
}

function numberInput(min: number, max: number, value: string): HTMLInputElement {
  const input = el('input', 'budget-input');
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.step = '1';
  input.required = true;
  input.value = value;
  return input;
}

export function renderBudget(container: HTMLElement): void {
  const root = el('section', 'budget-page');
  const form = el('form', 'card budget-form');

  const preset = selectOf([
    ...BUDGETS.map((b): [string, string] => [String(b), `${yen(b)}以内`]),
    ['custom', '自由入力'],
  ]);
  preset.value = '10000';
  const custom = numberInput(1, 1_000_000, '15000');
  const customField = field('自由入力（円）', custom);
  const destination = selectOf([
    ['', '全国'],
    ...PREFECTURES.map((p): [string, string] => [p.code, p.name]),
  ]);
  const people = numberInput(1, 20, '2');
  const duration = selectOf([['day', '日帰り'], ['stay', '宿泊（1泊2日）']]);
  const transport = selectOf(Object.keys(TRANSPORT).map((k): [string, string] => [k, k]));
  transport.value = '電車';

  const interests = el('fieldset', 'budget-interests');
  interests.append(el('legend', '', '興味ジャンル（未選択はすべて）'));
  const checks = SPOT_CATEGORIES.filter((c) => c !== '宿泊施設').map((category) => {
    const input = el('input');
    input.type = 'checkbox';
    input.value = category;
    const label = el('label', 'budget-check');
    label.append(input, el('span', '', category));
    interests.append(label);
    return input;
  });

  const submit = el('button', 'button budget-button', 'プランを作る');
  submit.type = 'submit';
  submit.disabled = true;
  form.append(
    field('予算（1人あたり）', preset), customField, field('目的地', destination),
    field('人数', people), field('日帰り・宿泊', duration), field('移動手段', transport),
    interests, submit,
  );

  const message = el('p', 'budget-message', 'スポットを読み込み中…');
  message.setAttribute('role', 'status');
  const results = el('div');
  const saved = el('div');

  const toggleCustom = (): void => {
    const show = preset.value === 'custom';
    customField.hidden = !show;
    custom.disabled = !show;
  };
  preset.addEventListener('change', toggleCustom);
  toggleCustom();

  const renderSaved = (): void => {
    saved.replaceChildren(el('h3', '', '保存したプラン'));
    const plans = readPlans();
    if (plans.length === 0) {
      saved.append(el('p', 'budget-note', '保存したプランはありません。'));
      return;
    }
    for (const plan of plans) {
      const item = el('details', 'budget-saved');
      const date = new Date(plan.savedAt).toLocaleString('ja-JP');
      item.append(
        el('summary', '', `${plan.title}（保存：${date}）`),
        el('p', 'budget-note', '金額と料金の確認状況は、保存した時点のものです。'),
        planCard(plan),
        button('削除', () => {
          if (writePlans(readPlans().filter((p) => p.id !== plan.id))) renderSaved();
          else message.textContent = '削除できませんでした。';
        }),
      );
      saved.append(item);
    }
  };

  let spots: Spot[] = [];

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (destination.value) {
      try {
        const loaded = await loadWithFallback(
          `/api/spots?limit=1000&prefecture=${destination.value}`, 'spots', 'sample-spots.json',
        );
        if (!loaded.isSample) {
          const byId = new Map(spots.map((s) => [s.id, s]));
          for (const s of loaded.items as Spot[]) byId.set(s.id, s);
          spots = [...byId.values()];
        }
      } catch { /* 読み込み済みデータで続行 */ }
    }
    const budget = Number(preset.value === 'custom' ? custom.value : preset.value);
    const count = Number(people.value);
    const stay = duration.value === 'stay';
    const selected = checks.filter((c) => c.checked).map((c) => c.value);

    const matched = spots.filter((s) =>
      s.status !== 'expired' && s.category !== '宿泊施設'
      && (!destination.value || s.prefectureCode === destination.value)
      && (selected.length === 0 || selected.includes(s.category)));

    const groups = new Map<string, Spot[]>();
    for (const spot of matched) {
      groups.set(spot.prefectureCode, [...(groups.get(spot.prefectureCode) ?? []), spot]);
    }
    const rows = baseCosts(transport.value, count, stay);
    const remaining = budget - rows.reduce((sum, r) => sum + r.min, 0);

    const plans = [...groups]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 3)
      .map(([code, list]): Plan => ({
        id: `${Date.now()}-${code}`,
        savedAt: '',
        title: `${findPrefecture(code)?.name ?? code}・${stay ? '1泊2日' : '日帰り'}・${transport.value}`,
        budget,
        people: count,
        spots: choose(list, remaining, stay ? 5 : 3),
        rows,
      }));

    results.replaceChildren();
    if (plans.length === 0) {
      results.append(el('p', 'budget-note', '条件に合うスポットがまだ登録されていません。ジャンルや目的地を変えてください。'));
      return;
    }
    for (const plan of plans) {
      const card = planCard(plan);
      const save = button('このプランを保存', () => {
        const entry = { ...plan, savedAt: new Date().toISOString() };
        const others = readPlans().filter((p) => p.id !== plan.id);
        if (others.length >= MAX_SAVED) {
          message.textContent = `保存は${MAX_SAVED}件までです。不要なプランを削除してください。`;
        } else if (writePlans([entry, ...others])) {
          save.disabled = true;
          message.textContent = 'このブラウザに保存しました。';
          renderSaved();
        } else {
          message.textContent = '保存できませんでした。ブラウザの設定を確認してください。';
        }
        message.scrollIntoView({ block: 'nearest' });
      });
      card.append(save);
      results.append(card);
    }
  });

  const amountParam = new URLSearchParams(location.hash.split('?')[1] ?? '').get('amount');
  if (amountParam && [...preset.options].some((o) => o.value === amountParam)) {
    preset.value = amountParam;
  }
  root.append(el('h2', '', '予算別旅行プラン'), form, message, results, saved);
  container.replaceChildren(root);
  renderSaved();

  void (async () => {
    try {
      const loaded = await loadWithFallback('/api/spots?limit=100&sample=1', 'spots', 'sample-spots.json');
      spots = (loaded.items as Spot[]).filter(
        (s) => s && typeof s.name === 'string' && typeof s.prefectureCode === 'string',
      );
      submit.disabled = false;
      message.textContent = loaded.isSample
        ? 'APIに接続できないため、サンプルデータを表示しています。'
        : `${spots.length}件のスポットを読み込みました（最大100件）。`;
    } catch {
      message.textContent = 'スポットを読み込めませんでした。時間をおいて再読み込みしてください。';
    }
  })();
}
