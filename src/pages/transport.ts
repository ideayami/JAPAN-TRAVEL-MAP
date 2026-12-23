/**
 * 鉄道・バス旅行特化検索（v1.1 Phase 6、初期版）。
 * 運賃・ダイヤは確定表示せず、公式・外部経路検索へのリンクを併記する。
 * 近くのスポットは直線距離による目安。
 */
import { PREFECTURES } from '../types';
import type { Spot } from '../types';
import { el, findPrefecture, loadWithFallback } from './shared';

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

export function renderTransport(container: HTMLElement): void {
  const root = el('section', 'transport-page');
  root.append(
    el('h2', '', '鉄道・バス旅行検索'),
    el(
      'p',
      'events-lead',
      '車を使わずに巡れる旅行の入口です。運賃や時刻は変更されるため、ここでは確定情報として表示しません。公式情報や外部の経路検索でご確認ください。',
    ),
  );

  // 駅・拠点名から近くのスポットを探す
  const form = el('form', 'home-search');
  const input = el('input', 'home-search-input');
  input.type = 'search';
  input.placeholder = '駅名・拠点名（例：鎌倉、浅草）';
  input.setAttribute('aria-label', '駅名・拠点名検索');
  const button = el('button', 'button home-search-button', '探す');
  button.type = 'submit';
  form.append(input, button);
  const note = el('p', 'home-search-note', '拠点となるスポットを選ぶと、徒歩圏の目安（直線距離3km以内）の観光地を表示します。');
  const results = el('div', 'events-list');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const q = input.value.trim();
    results.replaceChildren();
    if (!q) return;
    note.textContent = '検索中…';
    try {
      const result = await loadWithFallback(
        `/api/spots?q=${encodeURIComponent(q)}&limit=10`,
        'spots',
        'sample-spots.json',
      );
      const bases = result.items as Spot[];
      if (bases.length === 0) {
        note.textContent = `「${q}」に合う拠点は見つかりませんでした。`;
        return;
      }
      note.textContent = `拠点候補：${bases.length}件。「近くの観光地を見る」を押してください。`;
      for (const base of bases) {
        const card = el('article', 'card events-card');
        const pref = findPrefecture(base.prefectureCode)?.name ?? '';
        const show = el('button', 'button', '近くの観光地を見る');
        show.type = 'button';
        const nearbyBox = el('div', '');
        show.addEventListener('click', async () => {
          nearbyBox.replaceChildren(el('p', 'events-meta', '読み込み中…'));
          try {
            const prefResult = await loadWithFallback(
              `/api/spots?prefecture=${base.prefectureCode}&limit=1000`,
              'spots',
              'sample-spots.json',
            );
            const nearby = (prefResult.items as Spot[])
              .filter((s) => s.id !== base.id)
              .map((s) => ({ spot: s, dist: distanceKm(base, s) }))
              .filter((x) => x.dist <= 3)
              .sort((a, b) => a.dist - b.dist)
              .slice(0, 10);
            nearbyBox.replaceChildren(
              ...(nearby.length > 0
                ? nearby.map(({ spot, dist }) =>
                    el(
                      'p',
                      'events-meta',
                      `${spot.name}（${spot.category}）／直線距離 約${dist.toFixed(1)}km・徒歩 約${Math.max(1, Math.round((dist / 4) * 60))}分の目安`,
                    ),
                  )
                : [el('p', 'events-meta', '直線距離3km以内の登録スポットはありませんでした。')]),
            );
          } catch {
            nearbyBox.replaceChildren(el('p', 'events-meta', '読み込めませんでした。'));
          }
        });
        card.append(
          el('h3', 'events-name', base.name),
          el('p', 'events-meta', `${pref}${base.municipality === pref ? '' : base.municipality}／${base.category}`),
          show,
          nearbyBox,
        );
        results.append(card);
      }
    } catch {
      note.textContent = '検索できませんでした。時間をおいて再度お試しください。';
    }
  });

  // 外部経路検索・企画乗車券への案内
  const guide = el('section', 'card about-block');
  guide.append(
    el('h3', 'about-heading', '経路・運賃の確認先'),
    el(
      'p',
      '',
      '実際の電車・バスの時刻や運賃は、交通機関の公式サイトや外部の経路検索サービスでご確認ください。企画乗車券・フリーきっぷは販売期間・利用期間・価格が変わるため、公式案内と確認日を確認してから利用してください。出典：各交通事業者の公式サイト／確認日：2026-12-20（追加分は2026-12-21・2026-12-22・2026-12-23）／確認状態：公式ページを確認。',
    ),
  );
  const links: Array<[string, string]> = [
    ['JR東日本 公式サイト', 'https://www.jreast.co.jp/'],
    ['JR西日本 公式サイト', 'https://www.westjr.co.jp/'],
    ['JR東海 公式サイト', 'https://jr-central.co.jp/'],
    ['JR北海道 公式サイト', 'https://www.jrhokkaido.co.jp/'],
    ['JR四国 公式サイト', 'https://www.jr-shikoku.co.jp/'],
    ['JR九州 公式サイト', 'https://www.jrkyushu.co.jp/'],
    ['東京メトロ 公式サイト', 'http://www.tokyometro.jp/index.html'],
    ['東京都交通局 公式サイト', 'https://www.kotsu.metro.tokyo.jp/sitemap/'],
    ['近畿日本鉄道 公式サイト', 'https://www.kintetsu.co.jp/'],
    ['阪急電鉄 公式サイト', 'https://www.hankyu.co.jp/'],
    ['名古屋鉄道 公式サイト', 'https://top.meitetsu.co.jp/'],
    ['西日本鉄道 公式サイト', 'https://www.nishitetsu.jp/'],
    ['日本バス協会 公式サイト', 'https://www.bus.or.jp'],
    ['ANA 公式サイト', 'http://www.ana.co.jp/'],
    ['JAL 公式サイト', 'http://www.jal.co.jp/'],
    ['東武鉄道 公式サイト', 'https://www.tobu.co.jp/'],
    ['小田急電鉄 公式サイト', 'https://www.odakyu.jp/'],
    ['京阪電車 公式サイト', 'http://www.keihan.co.jp/'],
    ['阪神電車 公式サイト', 'http://www.hanshin.co.jp/'],
    ['南海電鉄 公式サイト', 'http://www.nankai.co.jp/'],
    ['京王電鉄 公式サイト', 'https://www.keio.co.jp/'],
    ['京急電鉄 公式サイト', 'https://www.keikyu.co.jp/'],
    ['相鉄グループ 公式サイト', 'https://www.sotetsu.co.jp/'],
    ['名古屋市交通局 公式サイト', 'https://www.kotsu.city.nagoya.jp/'],
    ['Osaka Metro 公式サイト', 'https://www.osakametro.co.jp/'],
    ['福岡市地下鉄 公式サイト', 'https://subway.city.fukuoka.lg.jp/'],
    ['京成電鉄 公式サイト', 'https://www.keisei.co.jp/'],
    ['西武鉄道 公式サイト', 'https://www.seiburailway.jp/'],
    ['東急・東急電鉄 公式サイト', 'https://www.tokyu.co.jp/'],
    ['札幌市交通局 公式サイト', 'https://www.city.sapporo.jp/st/'],
    ['神戸市交通局 公式サイト', 'https://kotsu.city.kobe.lg.jp/'],
    ['京都市交通局 公式サイト', 'https://www.city.kyoto.lg.jp/kotsu/page/0000251061.html'],
    ['Googleマップで経路を調べる', 'https://www.google.com/maps'],
  ];
  for (const [label, href] of links) {
    const a = el('a', 'about-link', label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    guide.append(a);
  }

  const prefNote = el(
    'p',
    'events-note',
    `対応エリアは${PREFECTURES.length}都道府県です。駅データの本格登録は順次追加します。`,
  );

  root.append(form, note, results, guide, prefNote);
  container.replaceChildren(root);
}
