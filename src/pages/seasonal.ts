/**
 * 季節・見頃カレンダー（v1.1 Phase 5）。
 * 見頃時期は「例年の目安」であり、年によって変動する。
 * 最新の開花・紅葉状況は確認できていないため断定しない。
 */
import { PREFECTURES } from '../types';
import { el, findPrefecture } from './shared';

interface SeasonalEntry {
  spotId: string;
  name: string;
  prefectureCode: string;
  genre: string;
  season: string;
  startMonth: number;
  endMonth: number;
  note: string;
  sourceName: string;
  sourceUrl: string;
  verifiedAt?: string;
}

const ENTRIES: SeasonalEntry[] = [
  { spotId: 'fukuoka-dazaifu', name: '太宰府天満宮', prefectureCode: '40', genre: '梅', season: '春', startMonth: 2, endMonth: 3, note: '境内の梅が見頃を迎える時期', sourceName: '太宰府天満宮 公式サイト', sourceUrl: 'https://www.dazaifutenmangu.or.jp/' },
  { spotId: 'osaka-castle', name: '大阪城公園', prefectureCode: '27', genre: '桜', season: '春', startMonth: 3, endMonth: 4, note: '西の丸庭園などの桜', sourceName: '大阪城公園 公式サイト', sourceUrl: 'https://www.osakacastlepark.jp/' },
  { spotId: 'himeji-castle', name: '姫路城', prefectureCode: '28', genre: '桜', season: '春', startMonth: 3, endMonth: 4, note: '城と桜の組み合わせで知られる', sourceName: '姫路城公式サイト（姫路市）', sourceUrl: 'https://www.city.himeji.lg.jp/castle/' },
  { spotId: 'nagoya-castle', name: '名古屋城', prefectureCode: '23', genre: '桜', season: '春', startMonth: 3, endMonth: 4, note: '城内の桜', sourceName: '名古屋城公式ウェブサイト', sourceUrl: 'https://www.nagoyajo.city.nagoya.jp/' },
  { spotId: 'matsumoto-castle', name: '松本城', prefectureCode: '20', genre: '桜', season: '春', startMonth: 4, endMonth: 4, note: '堀沿いの桜と北アルプスの眺め', sourceName: '国宝 松本城 公式ホームページ', sourceUrl: 'https://www.matsumoto-castle.jp/' },
  { spotId: 'sapporo-odori', name: '大通公園', prefectureCode: '01', genre: '春祭り', season: '春', startMonth: 5, endMonth: 5, note: 'ライラックの時期', sourceName: '大通公園（札幌市公園緑化協会）', sourceUrl: 'https://odori-park.jp/' },
  { spotId: 'kamakura-daibutsu', name: '高徳院（鎌倉大仏）', prefectureCode: '14', genre: '夏の絶景', season: '夏', startMonth: 6, endMonth: 7, note: '鎌倉のあじさいの時期に合わせて', sourceName: '鎌倉大仏殿高徳院 公式サイト', sourceUrl: 'https://www.kotoku-in.jp/' },
  { spotId: 'kagoshima-sakurajima', name: '桜島', prefectureCode: '46', genre: '夏の絶景', season: '夏', startMonth: 7, endMonth: 8, note: '夏の青空と火山の眺め', sourceName: '鹿児島県観光サイト かごしまの旅（公式）', sourceUrl: 'https://www.kagoshima-kankou.com/' },
  { spotId: 'nikko-toshogu', name: '日光東照宮', prefectureCode: '09', genre: '紅葉', season: '秋', startMonth: 10, endMonth: 11, note: '日光の紅葉の時期', sourceName: '日光東照宮 公式サイト', sourceUrl: 'https://toshogu.jp/' },
  { spotId: 'kyoto-kinkakuji', name: '金閣寺（鹿苑寺）', prefectureCode: '26', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 12, note: '庭園の紅葉', sourceName: '金閣寺（臨済宗相国寺派）公式サイト', sourceUrl: 'https://www.shokoku-ji.jp/kinkakuji/' },
  { spotId: 'nara-todaiji', name: '東大寺', prefectureCode: '29', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 12, note: '奈良公園の紅葉', sourceName: '東大寺 公式サイト', sourceUrl: 'https://www.todaiji.or.jp/' },
  { spotId: 'miyajima-itsukushima', name: '厳島神社', prefectureCode: '34', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 11, note: '紅葉谷公園の紅葉', sourceName: '嚴島神社 公式サイト', sourceUrl: 'https://www.itsukushimajinja.jp/' },
  { spotId: 'kanazawa-kenrokuen', name: '兼六園', prefectureCode: '17', genre: '雪景色', season: '冬', startMonth: 12, endMonth: 2, note: '雪吊りの冬景色', sourceName: '兼六園（石川県）公式サイト', sourceUrl: 'https://shiro-niwa.pref.ishikawa.lg.jp/kenrokuen-garden/' },
  { spotId: 'shirakawago', name: '白川郷合掌造り集落', prefectureCode: '21', genre: '雪景色', season: '冬', startMonth: 12, endMonth: 2, note: '雪の合掌造り集落', sourceName: '白川郷観光協会 公式サイト', sourceUrl: 'https://shirakawa-go.gr.jp/' },
  { spotId: 'sapporo-odori', name: '大通公園', prefectureCode: '01', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: 'さっぽろ雪まつりの会場', sourceName: 'さっぽろ雪まつり公式サイト', sourceUrl: 'https://www.snowfes.com/' },
  { spotId: 'matsuyama-dogo', name: '道後温泉本館', prefectureCode: '38', genre: '温泉', season: '通年', startMonth: 1, endMonth: 12, note: '通年楽しめる温泉', sourceName: '道後温泉 公式サイト', sourceUrl: 'https://dogo.jp/' },
  { spotId: 'ise-jingu', name: '伊勢神宮（内宮）', prefectureCode: '24', genre: '神社・寺院', season: '通年', startMonth: 1, endMonth: 12, note: '通年参拝できる', sourceName: '伊勢神宮 公式サイト', sourceUrl: 'https://www.isejingu.or.jp/' },
  { spotId: 'kyoto-fushimi', name: '伏見稲荷大社', prefectureCode: '26', genre: '神社・寺院', season: '通年', startMonth: 1, endMonth: 12, note: '千本鳥居は通年', sourceName: '伏見稲荷大社 公式サイト', sourceUrl: 'https://inari.jp/' },
  { spotId: 'ibaraki-kairakuen', name: '偕楽園', prefectureCode: '08', genre: '梅', season: '春', startMonth: 2, endMonth: 3, note: '梅林で知られる日本三名園の一つ', sourceName: '偕楽園 公式サイト', sourceUrl: 'https://ibaraki-kairakuen.jp/' },
  { spotId: 'shizuoka-kawazu', name: '河津桜（河津町）', prefectureCode: '22', genre: '桜', season: '春', startMonth: 2, endMonth: 3, note: '早咲きの河津桜並木', sourceName: '河津町観光協会 公式サイト', sourceUrl: 'https://www.kawazu-onsen.com/' },
  { spotId: 'tokyo-ueno', name: '上野恩賜公園', prefectureCode: '13', genre: '桜', season: '春', startMonth: 3, endMonth: 4, note: '桜の名所として知られる', sourceName: '上野恩賜公園（東京都公園協会）', sourceUrl: 'https://www.tokyo-park.or.jp/park/ueno/' },
  { spotId: 'aomori-hirosaki', name: '弘前公園', prefectureCode: '02', genre: '桜', season: '春', startMonth: 4, endMonth: 5, note: '弘前城と桜、堀の花筏で知られる', sourceName: '弘前公園総合情報（弘前市）', sourceUrl: 'https://www.hirosakipark.jp/' },
  { spotId: 'akita-kakunodate', name: '角館の桜', prefectureCode: '05', genre: '桜', season: '春', startMonth: 4, endMonth: 5, note: '武家屋敷通りと桧木内川堤の桜', sourceName: '田沢湖・角館観光協会 公式サイト', sourceUrl: 'https://tazawako-kakunodate.com/' },
  { spotId: 'nara-yoshino', name: '吉野山', prefectureCode: '29', genre: '桜', season: '春', startMonth: 4, endMonth: 4, note: '山全体が桜で知られる', sourceName: '吉野山観光協会 公式サイト', sourceUrl: 'https://yoshinoyama-kankou.com/' },
  { spotId: 'tochigi-ashikaga-flower', name: 'あしかがフラワーパーク', prefectureCode: '09', genre: '藤', season: '春', startMonth: 4, endMonth: 5, note: '大藤の時期', sourceName: 'あしかがフラワーパーク 公式サイト', sourceUrl: 'https://www.ashikaga.co.jp/' },
  { spotId: 'ibaraki-hitachi-nemophila', name: '国営ひたち海浜公園', prefectureCode: '08', genre: 'ネモフィラ', season: '春', startMonth: 4, endMonth: 5, note: 'みはらしの丘のネモフィラ', sourceName: '国営ひたち海浜公園 公式ホームページ', sourceUrl: 'https://www.hitachikaihin.jp/' },
  { spotId: 'kanagawa-meigetsuin', name: '明月院', prefectureCode: '14', genre: 'あじさい', season: '夏', startMonth: 6, endMonth: 7, note: 'あじさい寺として知られる', sourceName: '鎌倉市観光協会 鎌倉観光公式ガイド', sourceUrl: 'https://www.trip-kamakura.com/' },
  { spotId: 'hokkaido-furano', name: '富良野のラベンダー畑', prefectureCode: '01', genre: 'ラベンダー', season: '夏', startMonth: 7, endMonth: 7, note: 'ラベンダーの開花時期', sourceName: 'ふらの観光協会 公式サイト', sourceUrl: 'https://www.furanotourism.com/jp/' },
  { spotId: 'ibaraki-hitachi-kochia', name: '国営ひたち海浜公園', prefectureCode: '08', genre: 'コキア', season: '秋', startMonth: 10, endMonth: 10, note: 'みはらしの丘のコキアの紅葉', sourceName: '国営ひたち海浜公園 公式ホームページ', sourceUrl: 'https://www.hitachikaihin.jp/' },
  { spotId: 'miyagi-naruko', name: '鳴子峡', prefectureCode: '04', genre: '紅葉', season: '秋', startMonth: 10, endMonth: 11, note: '渓谷の紅葉', sourceName: '鳴子温泉郷観光協会 公式サイト', sourceUrl: 'https://www.naruko.gr.jp/' },
  { spotId: 'aichi-korankei', name: '香嵐渓', prefectureCode: '23', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 11, note: '紅葉の名所として知られる', sourceName: '豊田市足助観光協会 公式サイト', sourceUrl: 'https://asuke.info/' },
  { spotId: 'kyoto-arashiyama', name: '嵐山', prefectureCode: '26', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 12, note: '渡月橋周辺の紅葉', sourceName: '京都市公式観光ガイド Kyoto Travel', sourceUrl: 'https://kyoto.travel/en/' },
  { spotId: 'hokkaido-shiretoko-ice', name: '知床の流氷', prefectureCode: '01', genre: '流氷', season: '冬', startMonth: 2, endMonth: 3, note: '流氷が接岸する時期（年により変動）', sourceName: '知床斜里町観光協会 公式サイト', sourceUrl: 'https://www.shiretoko.asia/' },
  { spotId: 'yamagata-zao', name: '蔵王の樹氷', prefectureCode: '06', genre: '樹氷', season: '冬', startMonth: 1, endMonth: 2, note: '樹氷が見られる時期', sourceName: '蔵王温泉 公式サイト', sourceUrl: 'https://zaomountainresort.com/' },
  { spotId: 'yamagata-ginzan', name: '銀山温泉', prefectureCode: '06', genre: '雪景色', season: '冬', startMonth: 12, endMonth: 2, note: '雪の温泉街の景色', sourceName: '銀山温泉 公式サイト', sourceUrl: 'https://www.ginzanonsen.jp/' },
  { spotId: 'akita-yokote-kamakura', name: '横手のかまくら', prefectureCode: '05', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: 'かまくら行事の時期', sourceName: '横手市観光協会 公式サイト', sourceUrl: 'https://www.yokotekamakura.com/' },
  { spotId: 'kyoto-kitano-tenmangu', name: '北野天満宮', prefectureCode: '26', genre: '梅', season: '春', startMonth: 2, endMonth: 3, note: '梅苑「花の庭」の公開時期（例年2月上旬〜3月下旬）', sourceName: '北野天満宮 公式サイト', sourceUrl: 'https://kitanotenmangu.or.jp/guidance/' },
  { spotId: 'shizuoka-atami-baien', name: '熱海梅園', prefectureCode: '22', genre: '梅', season: '春', startMonth: 1, endMonth: 3, note: '早咲きの梅と梅まつりの時期', sourceName: '熱海市公式ウェブサイト', sourceUrl: 'https://www.city.atami.lg.jp/shisetsu/bunka/1002057/1002058.html' },
  { spotId: 'osaka-mint-sakura', name: '造幣局 桜の通り抜け', prefectureCode: '27', genre: '桜', season: '春', startMonth: 4, endMonth: 4, note: '八重桜の通り抜け（開催日・申込方法は年ごとに公式案内を確認）', sourceName: '造幣局 公式サイト', sourceUrl: 'https://www.mint.go.jp/' },
  { spotId: 'nagano-takato-castle', name: '高遠城址公園', prefectureCode: '20', genre: '桜', season: '春', startMonth: 3, endMonth: 4, note: 'タカトオコヒガンザクラのさくら祭り（3月末〜4月中旬）', sourceName: '伊那市公式ホームページ', sourceUrl: 'https://www.inacity.jp/shisetsu/koenshisetsu/takatojoshikoen.html' },
  { spotId: 'okinawa-nakijin-castle', name: '今帰仁城跡', prefectureCode: '47', genre: '桜', season: '春', startMonth: 1, endMonth: 2, note: '寒緋桜の桜まつりの時期（1月下旬〜2月上旬）', sourceName: '今帰仁城跡 公式サイト', sourceUrl: 'https://www.nakijinjoseki-osi.jp/' },
  { spotId: 'hokkaido-takinoue-shibazakura', name: '芝ざくら滝上公園', prefectureCode: '01', genre: '芝桜', season: '春', startMonth: 5, endMonth: 6, note: '芝ざくらまつりの時期（5月上旬〜6月上旬）', sourceName: '北海道公式サイト（都市公園案内）', sourceUrl: 'https://www.pref.hokkaido.lg.jp/kn/tkn/hana/place/o038.html' },
  { spotId: 'kyoto-mimurotoji', name: '三室戸寺', prefectureCode: '26', genre: 'あじさい', season: '夏', startMonth: 6, endMonth: 7, note: 'あじさい園の時期', sourceName: '三室戸寺 公式サイト', sourceUrl: 'https://www.mimurotoji.com/' },
  { spotId: 'hokkaido-hokuryu-sunflower', name: '北竜町ひまわりの里', prefectureCode: '01', genre: 'ひまわり', season: '夏', startMonth: 7, endMonth: 8, note: 'ひまわりまつりの時期（例年7月中旬〜8月下旬）', sourceName: '北竜町公式ホームページ', sourceUrl: 'https://www.town.hokuryu.hokkaido.jp/kanko/12179/' },
  { spotId: 'saitama-kinchakuda', name: '巾着田曼珠沙華公園', prefectureCode: '11', genre: '曼珠沙華', season: '秋', startMonth: 9, endMonth: 10, note: '曼珠沙華まつりの時期', sourceName: '日高市 曼珠沙華の里「巾着田」公式ホームページ', sourceUrl: 'https://kinchakuda.com/' },
  { spotId: 'tokyo-showa-kinen-cosmos', name: '国営昭和記念公園', prefectureCode: '13', genre: 'コスモス', season: '秋', startMonth: 9, endMonth: 10, note: 'コスモスまつりの時期', sourceName: '国営昭和記念公園 公式サイト', sourceUrl: 'https://www.showakinen-koen.jp/event/56303/' },
  { spotId: 'kyoto-eikando', name: '永観堂（禅林寺）', prefectureCode: '26', genre: '紅葉', season: '秋', startMonth: 11, endMonth: 12, note: '「もみじの永観堂」の紅葉の時期', sourceName: '永観堂禅林寺 公式サイト', sourceUrl: 'https://www.eikando.or.jp/' },
  { spotId: 'fukushima-ouchijuku-snow', name: '大内宿', prefectureCode: '07', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: '雪灯籠の雪まつりは2月の週末（日程は公式案内を確認）', sourceName: '大内宿観光協会 公式サイト', sourceUrl: 'https://www.ouchi-juku.com/detail/622/news/news-273106.html' },
  { spotId: 'hokkaido-sounkyo-hyobaku', name: '層雲峡温泉 氷瀑まつり', prefectureCode: '01', genre: '雪まつり', season: '冬', startMonth: 1, endMonth: 3, note: '氷像のライトアップ（開催期間は年ごとに公式案内を確認）', sourceName: '層雲峡観光協会 公式サイト', sourceUrl: 'https://www.sounkyo.net/hyoubaku/', verifiedAt: '2026-12-21' },
  { spotId: 'aomori-hirosaki-snow-lantern', name: '弘前公園', prefectureCode: '02', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: '弘前城雪燈籠まつりの時期（日程は年ごとに公式案内を確認）', sourceName: '弘前観光コンベンション協会 公式サイト', sourceUrl: 'https://www.hirosaki-kanko.or.jp/edit.html?id=snow_lantern_festival', verifiedAt: '2026-12-21' },
  { spotId: 'aomori-towadako-winter', name: '十和田湖冬物語（休屋）', prefectureCode: '02', genre: '雪まつり', season: '冬', startMonth: 1, endMonth: 2, note: '冬花火などの湖畔イベント（開催日・休止日は公式案内を確認）', sourceName: '十和田湖冬物語 公式サイト', sourceUrl: 'https://towadako-winter.com/', verifiedAt: '2026-12-21' },
  { spotId: 'nagano-nozawa-dosojin', name: '野沢温泉 道祖神祭り', prefectureCode: '20', genre: '火祭り', season: '冬', startMonth: 1, endMonth: 1, note: '1月15日の火祭り（観覧条件は年ごとに公式案内を確認）', sourceName: '野沢温泉観光ガイド 公式サイト', sourceUrl: 'https://nozawakanko.jp/event/the-nozawa-onsen-dosojin-festival/', verifiedAt: '2026-12-21' },
  { spotId: 'shizuoka-minamiizu-sakura', name: 'みなみの桜と菜の花（南伊豆町）', prefectureCode: '22', genre: '桜', season: '春', startMonth: 2, endMonth: 3, note: '青野川沿いの河津桜と菜の花（例年の見ごろは桜2月中旬〜3月上旬）', sourceName: 'JR東日本 伊豆・箱根・湯河原 花とイベント情報', sourceUrl: 'https://www.jreast.co.jp/yokohama/izu-atami/season/january.html', verifiedAt: '2026-12-21' },
  { spotId: 'fukushima-miharu-takizakura', name: '三春滝桜', prefectureCode: '07', genre: '桜', season: '春', startMonth: 4, endMonth: 4, note: '日本三大桜の一つ。開花状況・観桜料は公式案内を確認', sourceName: 'みはる観光協会 公式サイト', sourceUrl: 'https://miharukoma.com/pickuplist', verifiedAt: '2026-12-21' },
  { spotId: 'hokkaido-shikotsu-hyoutou', name: '千歳・支笏湖氷濤まつり', prefectureCode: '01', genre: '雪まつり', season: '冬', startMonth: 1, endMonth: 2, note: '支笏湖温泉の氷像まつり（開催期間は年ごとに公式案内を確認）', sourceName: '千歳市公式サイト', sourceUrl: 'https://www.city.chitose.lg.jp/ala-chitose-life/news/event/2000020.html', verifiedAt: '2026-12-21' },
  { spotId: 'nara-wakakusayama-yamayaki', name: '若草山焼き', prefectureCode: '29', genre: '火祭り', season: '冬', startMonth: 1, endMonth: 1, note: '毎年1月第4土曜日の行事（開催可否・観覧方法は公式案内を確認）', sourceName: '若草山焼き行事 公式サイト', sourceUrl: 'https://yamayaki.pref.nara.lg.jp/faq/', verifiedAt: '2026-12-21' },
  { spotId: 'akita-moriyoshi-juhyo', name: '森吉山の樹氷', prefectureCode: '05', genre: '樹氷', season: '冬', startMonth: 1, endMonth: 3, note: '樹氷観賞期間は1月上旬〜3月上旬が目安（運休・状況は公式案内を確認）', sourceName: '北秋田市公式ホームページ', sourceUrl: 'https://www.city.kitaakita.akita.jp/news/p20261207172419', verifiedAt: '2026-12-21' },
  { spotId: 'okinawa-churaumi', name: '沖縄美ら海水族館', prefectureCode: '47', genre: '水族館', season: '通年', startMonth: 1, endMonth: 12, note: '通年開館（営業時間・料金・休館日は公式サイトを確認）', sourceName: '沖縄美ら海水族館 公式サイト', sourceUrl: 'https://churaumi.okinawa/', verifiedAt: '2026-12-21' },
  { spotId: 'hokkaido-otaru-yukiakari', name: '小樽雪あかりの路', prefectureCode: '01', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: '小樽運河などにろうそくの明かりが灯る冬の行事（開催日程は年ごとに公式案内を確認）', sourceName: '小樽雪あかりの路 公式サイト', sourceUrl: 'https://yukiakarinomichi.org/', verifiedAt: '2026-12-22' },
  { spotId: 'nagano-jigokudani-yaenkoen', name: '地獄谷野猿公苑', prefectureCode: '20', genre: '雪景色', season: '冬', startMonth: 12, endMonth: 3, note: '野生のニホンザルが温泉に入る姿で知られる（サルは野生のため来苑しない日もあり、最新状況は公式案内を確認）', sourceName: '地獄谷野猿公苑 公式サイト', sourceUrl: 'https://www.jigokudani-yaenkoen.co.jp/', verifiedAt: '2026-12-22' },
  { spotId: 'hyogo-kobe-luminarie', name: '神戸ルミナリエ', prefectureCode: '28', genre: 'イルミネーション', season: '冬', startMonth: 1, endMonth: 2, note: '第32回は2027年1月29日〜2月7日、薄暮〜21:30点灯（有料エリア・チケットは公式案内を確認）', sourceName: '神戸ルミナリエ 公式サイト', sourceUrl: 'https://kobe-luminarie.jp/', verifiedAt: '2026-12-22' },
  { spotId: 'kumamoto-kurokawa-yuakari', name: '黒川温泉 湯あかり', prefectureCode: '43', genre: 'イルミネーション', season: '冬', startMonth: 12, endMonth: 3, note: '竹灯籠の点灯は2026年12月19日〜2027年3月31日（点灯時間は公式案内を確認）', sourceName: '黒川温泉 公式サイト', sourceUrl: 'https://www.kurokawaonsen.or.jp/', verifiedAt: '2026-12-22' },
  { spotId: 'nagasaki-lantern-festival', name: '長崎ランタンフェスティバル', prefectureCode: '42', genre: 'ランタン', season: '冬', startMonth: 2, endMonth: 2, note: '新地中華街など市内中心部にランタンが飾られる（開催日程・点灯時間は年ごとに公式案内を確認）', sourceName: '長崎市公式観光サイト travel nagasaki', sourceUrl: 'https://www.at-nagasaki.jp/lantern-festival', verifiedAt: '2026-12-22' },
  { spotId: 'hokkaido-asahikawa-winter-festival', name: '旭川冬まつり', prefectureCode: '01', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: '大雪像で知られる冬まつり（第68回は2027年2月6日〜11日の予定。会場・内容は公式案内を確認）', sourceName: '旭川冬まつり 公式サイト', sourceUrl: 'https://asahikawa-winterfes.jp/', verifiedAt: '2026-12-23' },
  { spotId: 'niigata-tokamachi-snow-festival', name: '十日町雪まつり', prefectureCode: '15', genre: '雪まつり', season: '冬', startMonth: 2, endMonth: 2, note: '市民が作る雪像が並ぶ雪まつり（第78回は2027年2月19日〜21日の予定。会場・内容は公式案内を確認）', sourceName: '新潟県公式観光サイト にいがた観光ナビ', sourceUrl: 'https://niigata-kankou.or.jp/spot/index_1_2__54.html', verifiedAt: '2026-12-23' },
  { spotId: 'aomori-hakkoda-juhyo', name: '八甲田の樹氷', prefectureCode: '02', genre: '樹氷', season: '冬', startMonth: 1, endMonth: 2, note: '樹氷の見頃は例年1月〜2月下旬（ロープウェーの運行・視界は当日の公式案内を確認）', sourceName: '八甲田ロープウェー 公式サイト', sourceUrl: 'https://hakkoda-ropeway.jp/', verifiedAt: '2026-12-23' },
  { spotId: 'akita-odate-amekko', name: '大館アメッコ市', prefectureCode: '05', genre: '冬祭り', season: '冬', startMonth: 2, endMonth: 2, note: '毎年2月第2土曜日と翌日に開かれる小正月行事（日程・交通規制は公式案内を確認）', sourceName: '大館市公式サイト', sourceUrl: 'https://www.city.odate.lg.jp/city/kankou/festibal/festa/winter/amekko/en', verifiedAt: '2026-12-23' },
  { spotId: 'nagano-iiyama-kamakura', name: 'かまくらの里（飯山市）', prefectureCode: '20', genre: '雪景色', season: '冬', startMonth: 1, endMonth: 2, note: '冬季限定のかまくら集落（2027年は1月22日〜2月28日の予定。予約・料金は公式案内を確認）', sourceName: 'かまくらの里 公式サイト', sourceUrl: 'https://kamakuranosato.net/', verifiedAt: '2026-12-23' },
];

function inMonth(entry: SeasonalEntry, month: number): boolean {
  if (entry.startMonth <= entry.endMonth) return month >= entry.startMonth && month <= entry.endMonth;
  return month >= entry.startMonth || month <= entry.endMonth;
}

/** 指定した都道府県・月に見頃（例年の目安）を迎える登録スポット。AI旅行コース連携用。 */
export function seasonalFor(
  prefectureCode: string,
  month: number,
): { name: string; genre: string; note: string }[] {
  return ENTRIES.filter((e) => e.prefectureCode === prefectureCode && inMonth(e, month))
    .map((e) => ({ name: e.name, genre: e.genre, note: e.note }));
}

/** 指定した月に見頃（例年の目安）を迎える登録スポット。ホームの「今月の見頃」用。 */
export function seasonalInMonth(
  month: number,
): { name: string; genre: string; prefectureCode: string; note: string }[] {
  return ENTRIES.filter((e) => inMonth(e, month)).map((e) => ({
    name: e.name,
    genre: e.genre,
    prefectureCode: e.prefectureCode,
    note: e.note,
  }));
}

export function renderSeasonal(container: HTMLElement): void {
  const root = el('section', 'seasonal-page');
  root.append(
    el('h2', '', '季節・見頃カレンダー'),
    el(
      'p',
      'events-lead',
      '見頃の時期は例年の目安です。各スポットに公式情報の出典と確認日を付けています。年によって前後するため、最新の開花・紅葉・開催状況はリンク先の公式情報でご確認ください。',
    ),
  );

  const nowMonth = new Date(Date.now() + 9 * 3600_000).getUTCMonth() + 1;
  const controls = el('div', 'events-filters');

  const monthSelect = el('select', 'map-select');
  for (let m = 1; m <= 12; m++) {
    const option = el('option', '', `${m}月`);
    option.value = String(m);
    monthSelect.append(option);
  }
  monthSelect.value = String(nowMonth);
  const monthField = el('label', 'events-field');
  monthField.append(el('span', '', '月'), monthSelect);

  const genreSelect = el('select', 'map-select');
  const allGenre = el('option', '', 'すべてのジャンル');
  allGenre.value = '';
  genreSelect.append(allGenre);
  for (const genre of [...new Set(ENTRIES.map((e) => e.genre))]) {
    const option = el('option', '', genre);
    option.value = genre;
    genreSelect.append(option);
  }
  const genreField = el('label', 'events-field');
  genreField.append(el('span', '', 'ジャンル'), genreSelect);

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

  const keywordInput = el('input', 'map-select');
  keywordInput.type = 'search';
  keywordInput.placeholder = 'スポット名・見どころで検索';
  const keywordField = el('label', 'events-field');
  keywordField.append(el('span', '', 'キーワード'), keywordInput);
  controls.append(monthField, genreField, prefField, keywordField);

  const count = el('p', 'events-count');
  const list = el('div', 'events-list');

  function update(): void {
    const month = Number(monthSelect.value);
    const genre = genreSelect.value;
    const pref = prefSelect.value;
    const keyword = keywordInput.value.trim();
    const matched = ENTRIES.filter(
      (e) =>
        inMonth(e, month) &&
        (!genre || e.genre === genre) &&
        (!pref || e.prefectureCode === pref) &&
        (!keyword || `${e.name} ${e.genre} ${e.note}`.includes(keyword)),
    );
    count.textContent = `${month}月の見頃（例年の目安）：${matched.length}件`;
    list.replaceChildren(
      ...(matched.length > 0
        ? matched.map((entry) => {
            const card = el('article', 'card events-card');
            const link = el('a', 'home-chip', 'マップで見る');
            link.href = `#/map?pref=${entry.prefectureCode}&spot=${encodeURIComponent(entry.spotId)}`;
            const aiLink = el('a', 'home-chip', 'この県でAIコース');
            aiLink.href = `#/ai?pref=${entry.prefectureCode}&month=${month}`;
            const sourceLink = el('a', 'home-chip', '公式情報を見る');
            sourceLink.href = entry.sourceUrl;
            sourceLink.target = '_blank';
            sourceLink.rel = 'noopener noreferrer';
            const links = el('p', 'events-links');
            links.append(link, aiLink, sourceLink);
            card.append(
              el('h3', 'events-name', entry.name),
              el('p', 'events-period', `${entry.genre}（${entry.season}）／例年の目安 ${entry.startMonth}月〜${entry.endMonth}月`),
              el('p', 'events-meta', `${findPrefecture(entry.prefectureCode)?.name ?? ''}／${entry.note}`),
              el('p', 'events-meta', `出典：${entry.sourceName}／確認日：${entry.verifiedAt ?? '2026-12-20'}／確認状態：公式ページを確認（見頃時期は例年の目安）`),
              links,
            );
            return card;
          })
        : [el('p', 'events-empty', '条件に合う見頃スポットはまだ登録されていません。登録は順次追加します。')]),
    );
  }
  monthSelect.addEventListener('change', update);
  genreSelect.addEventListener('change', update);
  prefSelect.addEventListener('change', update);
  keywordInput.addEventListener('input', update);

  root.append(controls, count, list);
  update();
  container.replaceChildren(root);
}
