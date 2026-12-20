/**
 * アニメ・聖地巡礼マップ（v1.1 Phase 7、初期版）。
 * テキスト情報中心。作品画像等は掲載しない。
 * 公式に聖地として確認されていないものは確認状況を明示する。
 */
import { PREFECTURES } from '../types';
import { el, findPrefecture } from './shared';

interface Work {
  title: string;
  workType: string;
  year: number;
  prefectureCode: string;
  area: string;
  description: string;
  confirmation: string;
  officialUrl: string | null;
  sourceName: string | null;
}

const WORKS: Work[] = [
  {
    title: 'スラムダンク',
    workType: '漫画・アニメ・映画',
    year: 1990,
    prefectureCode: '14',
    area: '鎌倉市（江ノ電 鎌倉高校前駅付近の踏切）',
    description: 'オープニング映像の踏切のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.trip-kamakura.com/',
    sourceName: '鎌倉市観光協会 鎌倉観光公式ガイド',
  },
  {
    title: '君の名は。',
    workType: 'アニメ映画',
    year: 2016,
    prefectureCode: '13',
    area: '新宿区（須賀神社の階段付近）',
    description: 'ラストシーンの階段のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.kiminona.com/',
    sourceName: '映画『君の名は。』公式サイト',
  },
  {
    title: '千と千尋の神隠し',
    workType: 'アニメ映画',
    year: 2001,
    prefectureCode: '38',
    area: '松山市（道後温泉本館）',
    description: '油屋のモデル候補の一つとされる温泉建築。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.ghibli.jp/works/chihiro/',
    sourceName: 'スタジオジブリ 公式サイト',
  },
  {
    title: 'らき☆すた',
    workType: '漫画・アニメ',
    year: 2004,
    prefectureCode: '11',
    area: '久喜市（鷲宮神社）',
    description: '作中の神社のモデルとされ、地域と連携した取り組みでも知られる。',
    confirmation: 'モデルとされる場所（地域連携の取り組みあり）',
    officialUrl: 'http://www.washinomiyajinja.or.jp/',
    sourceName: '鷲宮神社 公式サイト',
  },
  {
    title: 'ガールズ＆パンツァー',
    workType: 'アニメ',
    year: 2012,
    prefectureCode: '08',
    area: '大洗町',
    description: '舞台の町として地域と連携したイベント等が行われてきた。',
    confirmation: '舞台として地域連携あり',
    officialUrl: 'https://www.oarai-info.jp/',
    sourceName: '大洗観光協会 公式サイト',
  },
  {
    title: '響け！ユーフォニアム',
    workType: '小説・アニメ',
    year: 2013,
    prefectureCode: '26',
    area: '宇治市',
    description: '舞台の町として知られ、宇治の風景が作中に登場する。',
    confirmation: '舞台として知られる（ファンによる関連情報含む）',
    officialUrl: 'https://www.kyoto-uji-kankou.or.jp/',
    sourceName: '宇治市観光協会 公式ホームページ',
  },
  {
    title: 'けいおん！',
    workType: '漫画・アニメ',
    year: 2007,
    prefectureCode: '25',
    area: '犬上郡豊郷町（豊郷小学校旧校舎群）',
    description: '作中の学校のモデルとされる校舎として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.toyosato-kanko.jp/',
    sourceName: '豊郷町観光協会 公式サイト',
  },
  {
    title: 'あの日見た花の名前を僕達はまだ知らない。',
    workType: 'アニメ',
    year: 2011,
    prefectureCode: '11',
    area: '秩父市',
    description: '舞台の町として知られ、地域と連携した取り組みも行われてきた。',
    confirmation: '舞台として知られる（地域連携の取り組みあり）',
    officialUrl: 'https://www.chichibu-omotenashi.com/',
    sourceName: '秩父地域おもてなし観光公社 公式サイト',
  },
  {
    title: '氷菓',
    workType: '小説・アニメ',
    year: 2001,
    prefectureCode: '21',
    area: '高山市',
    description: '作中の町のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.hidatakayama.or.jp/',
    sourceName: '飛騨高山旅ガイド（公式）',
  },
  {
    title: '耳をすませば',
    workType: 'アニメ映画',
    year: 1995,
    prefectureCode: '13',
    area: '多摩市（聖蹟桜ヶ丘駅周辺）',
    description: '作中の町のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.city.tama.lg.jp/',
    sourceName: '多摩市公式ホームページ',
  },
  {
    title: '花咲くいろは',
    workType: 'アニメ',
    year: 2011,
    prefectureCode: '17',
    area: '金沢市（湯涌温泉）',
    description: '作中の温泉地のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.yuwaku.gr.jp/',
    sourceName: '湯涌温泉観光協会 公式サイト',
  },
  {
    title: 'ゆるキャン△',
    workType: '漫画・アニメ',
    year: 2015,
    prefectureCode: '19',
    area: '南巨摩郡身延町',
    description: '主人公たちの暮らす町のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://www.town.minobu.lg.jp/',
    sourceName: '身延町公式ホームページ',
  },
  {
    title: 'サマータイムレンダ',
    workType: '漫画・アニメ',
    year: 2017,
    prefectureCode: '30',
    area: '和歌山市（友ヶ島）',
    description: '作中の島のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（和歌山市観光協会が舞台マップを公開）',
    officialUrl: 'https://www.wakayama-kanko.or.jp/asset/summertimerendering/map',
    sourceName: '和歌山市観光協会 公式サイト',
  },
  {
    title: '涼宮ハルヒの憂鬱',
    workType: '小説・アニメ',
    year: 2003,
    prefectureCode: '28',
    area: '西宮市',
    description: '作中の町のモデルとされる場所として知られる。',
    confirmation: 'モデルとされる場所（ファンによる関連情報）',
    officialUrl: 'https://nishinomiya-kanko.jp/',
    sourceName: 'にしのみや観光協会 公式サイト',
  },
  {
    title: '名探偵コナン',
    workType: '漫画・アニメ',
    year: 1994,
    prefectureCode: '31',
    area: '東伯郡北栄町（青山剛昌ふるさと館）',
    description: '作者の出身地として、作品にちなんだまちづくりが行われている。作中の舞台そのものではない。',
    confirmation: '作者出身地として地域連携あり（舞台ではない）',
    officialUrl: 'https://gamf.jp/33.html',
    sourceName: '青山剛昌ふるさと館 公式サイト',
  },
  {
    title: 'Free!',
    workType: 'アニメ',
    year: 2013,
    prefectureCode: '31',
    area: '岩美郡岩美町（田後・荒砂神社周辺）',
    description: '作中の町のロケ参考地として観光協会が案内している。',
    confirmation: 'ロケ参考地として地域連携あり',
    officialUrl: 'https://www.iwamikanko.org/free-iwami2026/',
    sourceName: '岩美町観光協会 公式サイト',
  },
  {
    title: 'ゲゲゲの鬼太郎',
    workType: '漫画・アニメ',
    year: 1960,
    prefectureCode: '31',
    area: '境港市（水木しげるロード）',
    description: '作者の出身地で、妖怪ブロンズ像が並ぶ通りが整備されている。',
    confirmation: '作者出身地として地域連携あり',
    officialUrl: 'https://mizuki.sakaiminato.net/road/',
    sourceName: '境港観光協会 水木しげるロード公式案内',
  },
  {
    title: 'ラブライブ！サンシャイン!!',
    workType: 'アニメ',
    year: 2016,
    prefectureCode: '22',
    area: '沼津市（沼津港・内浦地区）',
    description: '舞台の町として、市がロケ地巡りコースを公開している。',
    confirmation: '舞台として地域連携あり',
    officialUrl: 'https://www.city.numazu.shizuoka.jp/takara100/category/nigiwai/092.htm',
    sourceName: '沼津市公式サイト（ぬまづの宝100選）',
  },
  {
    title: 'ハイキュー!!',
    workType: '漫画・アニメ',
    year: 2012,
    prefectureCode: '04',
    area: '仙台市（カメイアリーナ仙台ほか）',
    description: '仙台が舞台の一つで、キャラクターが仙台観光特使に就任し記念モニュメントが設置されている。',
    confirmation: '舞台として地域連携あり',
    officialUrl: 'https://www.city.sendai.jp/contentsoushutsu/animation_manga/tokushi/haikyu819.html',
    sourceName: '仙台市公式サイト',
  },
];

/** 指定した都道府県の聖地候補。AI旅行コース連携用。確認状況をそのまま返す。 */
export function worksFor(
  prefectureCode: string,
): { title: string; area: string; confirmation: string }[] {
  return WORKS.filter((w) => w.prefectureCode === prefectureCode)
    .map((w) => ({ title: w.title, area: w.area, confirmation: w.confirmation }));
}

export function renderWorks(container: HTMLElement): void {
  const root = el('section', 'works-page');
  root.append(
    el('h2', '', 'アニメ・聖地巡礼マップ'),
    el(
      'p',
      'events-lead',
      '作品に関連する場所をテキスト情報で紹介します。作品の画像は掲載していません。公式に聖地として確認されていない場所は、その旨を表示します。現地では住民の方への配慮と、撮影・立入りのルールをご確認ください。',
    ),
  );

  const controls = el('div', 'events-filters');
  const keywordField = el('label', 'events-field');
  const keyword = el('input', 'map-select');
  keyword.type = 'search';
  keyword.placeholder = '作品名・地域名';
  keywordField.append(el('span', '', 'キーワード'), keyword);

  const prefSelect = el('select', 'map-select');
  const allPref = el('option', '', '全国');
  allPref.value = '';
  prefSelect.append(allPref);
  for (const pref of PREFECTURES) {
    const option = el('option', '', pref.name);
    option.value = pref.code;
    prefSelect.append(option);
  }
  const prefField = el('label', 'events-field');
  prefField.append(el('span', '', '都道府県'), prefSelect);
  controls.append(keywordField, prefField);

  const count = el('p', 'events-count');
  const list = el('div', 'events-list');

  function update(): void {
    const word = keyword.value.trim().toLowerCase();
    const pref = prefSelect.value;
    const matched = WORKS.filter(
      (w) =>
        (!pref || w.prefectureCode === pref) &&
        (!word || `${w.title} ${w.area} ${w.description}`.toLowerCase().includes(word)),
    );
    count.textContent = `${matched.length}件`;
    list.replaceChildren(
      ...(matched.length > 0
        ? matched.map((work) => {
            const card = el('article', 'card events-card');
            const mapLink = el('a', 'home-chip', 'マップで見る');
            mapLink.href = `#/map?pref=${work.prefectureCode}`;
            const routeLink = el('a', 'home-chip', '巡礼ルートを作る');
            routeLink.href = '#/route';
            const aiLink = el('a', 'home-chip', 'この県でAIコース');
            aiLink.href = `#/ai?pref=${work.prefectureCode}&style=anime`;
            const officialLink = work.officialUrl
              ? el('a', 'home-chip', '公式情報を見る')
              : null;
            if (officialLink && work.officialUrl) {
              officialLink.href = work.officialUrl;
              officialLink.target = '_blank';
              officialLink.rel = 'noopener noreferrer';
            }
            card.append(
              el('h3', 'events-name', work.title),
              el('p', 'events-meta', `${work.workType}／${work.year}年〜`),
              el('p', 'events-meta', `${findPrefecture(work.prefectureCode)?.name ?? ''} ${work.area}`),
              el('p', '', work.description),
              el('p', 'events-meta', `確認状況: ${work.confirmation}`),
              el(
                'p',
                'events-meta',
                work.sourceName
                  ? `出典：${work.sourceName}／確認日：2026-12-20／確認状態：公式ページを確認（作品との関係は上記の確認状況のとおり）`
                  : '出典：公式ページを確認できていないため未掲載／確認状態：未確認（理由：公式の案内ページを特定できなかった）',
              ),
              ...(officialLink ? [officialLink] : []),
              mapLink,
              routeLink,
              aiLink,
            );
            return card;
          })
        : [el('p', 'events-empty', '条件に合う作品はまだ登録されていません。登録は順次追加します。')]),
    );
  }
  keyword.addEventListener('input', update);
  prefSelect.addEventListener('change', update);

  root.append(controls, count, list);
  update();
  container.replaceChildren(root);
}
