/**
 * 旅行ルート作成・自動最適化（v1.1 Phase 4）。
 * 移動時間は直線距離と移動手段ごとの仮定速度による推定であり、
 * 実際の交通ダイヤ・道路状況ではないことを画面に明示する。
 */
import type { Spot } from '../types';
import { el, findPrefecture, loadWithFallback } from './shared';

const TRANSPORTS = [
  { id: 'walk', label: '徒歩', speedKmh: 4 },
  { id: 'bicycle', label: '自転車', speedKmh: 12 },
  { id: 'train', label: '電車・バス（公共交通）', speedKmh: 35 },
  { id: 'car', label: '自動車', speedKmh: 40 },
] as const;

interface Stop {
  spot: Spot;
  stayMinutes: number;
  must: boolean;
}

function distanceKm(a: Spot, b: Spot): number {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) {
    return Number.POSITIVE_INFINITY;
  }
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** 最近傍法＋2-optで訪問順序を最適化する（先頭は固定） */
function optimizeOrder(stops: Stop[]): Stop[] {
  if (stops.length <= 2) return [...stops];
  const remaining = stops.slice(1);
  const order: Stop[] = [stops[0]!];
  while (remaining.length > 0) {
    const last = order[order.length - 1]!.spot;
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    remaining.forEach((stop, i) => {
      const d = distanceKm(last, stop.spot);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    order.push(remaining.splice(best, 1)[0]!);
  }
  const total = (list: Stop[]) =>
    list.reduce((sum, stop, i) => (i === 0 ? sum : sum + distanceKm(list[i - 1]!.spot, stop.spot)), 0);
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 1; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (total(candidate) < total(order) - 1e-9) {
          order.splice(0, order.length, ...candidate);
          improved = true;
        }
      }
    }
  }
  return order;
}

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function renderRoute(container: HTMLElement): void {
  const root = el('section', 'route-page');
  root.append(
    el('h2', '', '旅行ルート作成'),
    el(
      'p',
      'events-lead',
      '行きたいスポットを選ぶと、効率のよい訪問順序とスケジュールの目安を作ります。移動時間は直線距離からの推定で、実際の交通ダイヤや道路状況ではありません。お出かけ前に公式の交通情報をご確認ください。',
    ),
  );

  const stops: Stop[] = [];

  // スポット検索・追加
  const searchForm = el('form', 'home-search');
  const input = el('input', 'home-search-input');
  input.type = 'search';
  input.placeholder = 'スポット名で検索（例：浅草寺）';
  input.setAttribute('aria-label', 'スポット検索');
  const searchButton = el('button', 'button home-search-button', '検索');
  searchButton.type = 'submit';
  searchForm.append(input, searchButton);
  const searchNote = el('p', 'home-search-note', '検索して「追加」を押すと訪問先に入ります。最初のスポットが出発地点になります。');
  const results = el('div', 'home-search-results');

  // 条件
  const controls = el('div', 'events-filters');
  const transportSelect = el('select', 'map-select');
  for (const t of TRANSPORTS) {
    const option = el('option', '', t.label);
    option.value = t.id;
    transportSelect.append(option);
  }
  transportSelect.value = 'train';
  const transportField = el('label', 'events-field');
  transportField.append(el('span', '', '移動手段'), transportSelect);

  const startInput = el('input', 'map-select');
  startInput.type = 'time';
  startInput.value = '09:00';
  const startField = el('label', 'events-field');
  startField.append(el('span', '', '出発希望時刻'), startInput);

  const staySelect = el('select', 'map-select');
  for (const minutes of [30, 60, 90, 120, 180]) {
    const option = el('option', '', `${minutes}分`);
    option.value = String(minutes);
    staySelect.append(option);
  }
  staySelect.value = '60';
  const stayField = el('label', 'events-field');
  stayField.append(el('span', '', '1か所の滞在時間（目安）'), staySelect);
  controls.append(transportField, startField, stayField);

  const stopList = el('div', 'events-list');
  const output = el('div', 'events-list');

  function renderStops(): void {
    stopList.replaceChildren(el('h3', '', `訪問先（${stops.length}件）`));
    if (stops.length === 0) {
      stopList.append(el('p', 'events-empty', 'まだ訪問先がありません。上の検索から追加してください。'));
      output.replaceChildren();
      return;
    }
    stops.forEach((stop, index) => {
      const card = el('article', 'card events-card');
      const pref = findPrefecture(stop.spot.prefectureCode)?.name ?? '';
      card.append(
        el('h3', 'events-name', `${index === 0 ? '出発：' : ''}${stop.spot.name}`),
        el('p', 'events-meta', `${pref}${stop.spot.municipality === pref ? '' : stop.spot.municipality}／${stop.spot.category}`),
        el('p', 'events-meta', `営業時間: ${stop.spot.openingHours || '未確認'}／料金: ${stop.spot.price || '未確認'}`),
      );
      const remove = el('button', 'button', '外す');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        stops.splice(index, 1);
        renderStops();
      });
      card.append(remove);
      stopList.append(card);
    });
    const make = el('button', 'button', 'ルートを作る（訪問順序を最適化）');
    make.type = 'button';
    make.addEventListener('click', renderPlan);
    stopList.append(make);
  }

  function renderPlan(): void {
    const transport = TRANSPORTS.find((t) => t.id === transportSelect.value) ?? TRANSPORTS[2];
    const stay = Number(staySelect.value);
    const [sh = 9, sm = 0] = (startInput.value || '09:00').split(':').map(Number);
    const ordered = optimizeOrder(stops.map((s) => ({ ...s, stayMinutes: stay })));

    output.replaceChildren(el('h3', '', `ルート（${transport.label}・推定）`));
    let clock = sh * 60 + sm;
    let totalDistance = 0;
    let totalMove = 0;
    ordered.forEach((stop, index) => {
      if (index > 0) {
        const dist = distanceKm(ordered[index - 1]!.spot, stop.spot);
        const moveMinutes = Number.isFinite(dist) ? (dist / transport.speedKmh) * 60 + 10 : 0;
        totalDistance += Number.isFinite(dist) ? dist : 0;
        totalMove += moveMinutes;
        clock += moveMinutes;
        output.append(
          el(
            'p',
            'events-meta',
            `↓ 移動 約${Math.round(moveMinutes)}分（直線距離 約${dist.toFixed(1)}kmからの推定）`,
          ),
        );
      }
      const arrive = clock;
      const depart = clock + (index === ordered.length - 1 ? 0 : stay);
      const card = el('article', 'card events-card');
      card.append(
        el('h3', 'events-name', `${index + 1}. ${stop.spot.name}`),
        el(
          'p',
          'events-period',
          index === ordered.length - 1
            ? `${formatTime(arrive)} 到着`
            : `${formatTime(arrive)} 到着 〜 ${formatTime(depart)} 出発（滞在${stay}分）`,
        ),
        el('p', 'events-meta', `営業時間: ${stop.spot.openingHours || '未確認'}／定休日: ${stop.spot.holiday || '未確認'}`),
        el('p', 'events-meta', `料金: ${stop.spot.price || '未確認'}`),
      );
      if (!stop.spot.openingHours) {
        card.append(el('p', 'events-meta', '※ 営業時間が未確認のため、到着時刻が営業時間内かは公式情報でご確認ください。'));
      }
      output.append(card);
      clock = depart;
    });

    const totalMinutes = clock - (sh * 60 + sm);
    output.append(
      el(
        'p',
        'events-note',
        `合計の目安: 移動 約${Math.round(totalMove)}分（直線距離 合計 約${totalDistance.toFixed(1)}km）、全体 約${Math.floor(totalMinutes / 60)}時間${Math.round(totalMinutes % 60)}分。交通費と入場料金の合計は、料金が確認できている分だけを各カードでご確認ください（未確認の料金は合計に含めていません）。`,
      ),
    );
    if (clock > 21 * 60) {
      output.append(el('p', 'events-note', '※ 終了時刻が21時を過ぎる無理のあるスケジュールです。訪問先を減らすか、出発を早めることをおすすめします。'));
    }
    const mapsLink = el('a', 'about-link', '外部地図サービスで経路を確認する（Googleマップ）');
    const query = ordered.map((s) => s.spot.name).join(' ');
    mapsLink.href = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;
    mapsLink.target = '_blank';
    mapsLink.rel = 'noopener noreferrer';
    output.append(mapsLink);
  }

  searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const q = input.value.trim();
    results.replaceChildren();
    if (!q) return;
    searchNote.textContent = '検索中…';
    try {
      const result = await loadWithFallback(
        `/api/spots?q=${encodeURIComponent(q)}&limit=20`,
        'spots',
        'sample-spots.json',
      );
      let spots = result.items as Spot[];
      if (result.isSample) {
        const lower = q.toLowerCase();
        spots = spots.filter((s) => `${s.name} ${s.municipality}`.toLowerCase().includes(lower));
      }
      searchNote.textContent = spots.length === 0 ? `「${q}」に合うスポットは見つかりませんでした。` : `「${q}」の検索結果：${spots.length}件`;
      for (const spot of spots) {
        const card = el('article', 'card home-result-card');
        const pref = findPrefecture(spot.prefectureCode)?.name ?? '';
        const add = el('button', 'button', '訪問先に追加');
        add.type = 'button';
        add.addEventListener('click', () => {
          if (stops.some((s) => s.spot.id === spot.id)) return;
          stops.push({ spot, stayMinutes: 60, must: false });
          renderStops();
        });
        card.append(
          el('h3', '', spot.name),
          el('p', '', `${pref}${spot.municipality === pref ? '' : spot.municipality}／${spot.category}`),
          add,
        );
        results.append(card);
      }
    } catch {
      searchNote.textContent = '検索できませんでした。時間をおいて再度お試しください。';
    }
  });

  root.append(searchForm, searchNote, results, controls, stopList, output);
  renderStops();
  container.replaceChildren(root);
}
