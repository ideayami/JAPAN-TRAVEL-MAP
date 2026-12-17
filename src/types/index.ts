/**
 * 型定義と都道府県・地方データ。
 * 原案: Claude（2026-12-17）。緯度経度は県庁所在地のおおよその位置。
 */
export type RegionId =
  | 'hokkaido' | 'tohoku' | 'kanto' | 'chubu'
  | 'kinki' | 'chugoku' | 'shikoku' | 'kyushu-okinawa';

export interface Prefecture {
  code: string; // JIS都道府県コード（2桁）
  name: string;
  region: RegionId;
  latitude: number; // 都道府県庁所在地のおおよその位置
  longitude: number;
}

export interface Region {
  id: RegionId;
  name: string;
  prefectureCodes: string[];
}

export const SPOT_CATEGORIES = [
  '観光名所', '自然・絶景', '温泉', '神社・寺院', '歴史・文化', 'テーマパーク',
  '動物園・水族館', '美術館・博物館', 'グルメ', 'カフェ', 'ショッピング',
  'アクティビティ', '宿泊施設', 'イベント',
] as const;

export type SpotCategory = (typeof SPOT_CATEGORIES)[number];

export type SpotStatus =
  | 'official' | 'verified' | 'community' | 'estimated' | 'unverified' | 'expired';

/** 未確認の項目は推測で埋めず、null にする */
export interface Spot {
  id: string;
  name: string;
  category: SpotCategory;
  prefectureCode: string;
  municipality: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  description: string;
  openingHours: string | null;
  holiday: string | null;
  price: string | null;
  officialUrl: string | null;
  sourceUrl: string | null;
  verifiedAt: string | null; // YYYY-MM-DD
  status: SpotStatus;
}

const p = (
  code: string,
  name: string,
  region: RegionId,
  latitude: number,
  longitude: number,
): Prefecture => ({ code, name, region, latitude, longitude });

export const PREFECTURES: readonly Prefecture[] = [
  p('01', '北海道', 'hokkaido', 43.0642, 141.3469),
  p('02', '青森県', 'tohoku', 40.8244, 140.74),
  p('03', '岩手県', 'tohoku', 39.7036, 141.1527),
  p('04', '宮城県', 'tohoku', 38.2688, 140.8721),
  p('05', '秋田県', 'tohoku', 39.7186, 140.1024),
  p('06', '山形県', 'tohoku', 38.2404, 140.3633),
  p('07', '福島県', 'tohoku', 37.7503, 140.4676),
  p('08', '茨城県', 'kanto', 36.3418, 140.4468),
  p('09', '栃木県', 'kanto', 36.5657, 139.8836),
  p('10', '群馬県', 'kanto', 36.3907, 139.0604),
  p('11', '埼玉県', 'kanto', 35.857, 139.649),
  p('12', '千葉県', 'kanto', 35.6051, 140.1233),
  p('13', '東京都', 'kanto', 35.6895, 139.6917),
  p('14', '神奈川県', 'kanto', 35.4478, 139.6425),
  p('15', '新潟県', 'chubu', 37.9026, 139.0236),
  p('16', '富山県', 'chubu', 36.6953, 137.2113),
  p('17', '石川県', 'chubu', 36.5947, 136.6256),
  p('18', '福井県', 'chubu', 36.0652, 136.2216),
  p('19', '山梨県', 'chubu', 35.6642, 138.5684),
  p('20', '長野県', 'chubu', 36.6513, 138.181),
  p('21', '岐阜県', 'chubu', 35.3912, 136.7223),
  p('22', '静岡県', 'chubu', 34.977, 138.3831),
  p('23', '愛知県', 'chubu', 35.1802, 136.9066),
  p('24', '三重県', 'kinki', 34.7303, 136.5086),
  p('25', '滋賀県', 'kinki', 35.0045, 135.8686),
  p('26', '京都府', 'kinki', 35.0214, 135.7556),
  p('27', '大阪府', 'kinki', 34.6863, 135.52),
  p('28', '兵庫県', 'kinki', 34.6913, 135.183),
  p('29', '奈良県', 'kinki', 34.6853, 135.8327),
  p('30', '和歌山県', 'kinki', 34.226, 135.1675),
  p('31', '鳥取県', 'chugoku', 35.5039, 134.2377),
  p('32', '島根県', 'chugoku', 35.4723, 133.0505),
  p('33', '岡山県', 'chugoku', 34.6618, 133.9344),
  p('34', '広島県', 'chugoku', 34.3966, 132.4596),
  p('35', '山口県', 'chugoku', 34.186, 131.4705),
  p('36', '徳島県', 'shikoku', 34.0658, 134.5593),
  p('37', '香川県', 'shikoku', 34.3401, 134.0434),
  p('38', '愛媛県', 'shikoku', 33.8416, 132.7657),
  p('39', '高知県', 'shikoku', 33.5597, 133.5311),
  p('40', '福岡県', 'kyushu-okinawa', 33.6064, 130.4181),
  p('41', '佐賀県', 'kyushu-okinawa', 33.2494, 130.2988),
  p('42', '長崎県', 'kyushu-okinawa', 32.7448, 129.8737),
  p('43', '熊本県', 'kyushu-okinawa', 32.7898, 130.7417),
  p('44', '大分県', 'kyushu-okinawa', 33.2382, 131.6126),
  p('45', '宮崎県', 'kyushu-okinawa', 31.9111, 131.4239),
  p('46', '鹿児島県', 'kyushu-okinawa', 31.5602, 130.5581),
  p('47', '沖縄県', 'kyushu-okinawa', 26.2124, 127.6809),
];

const region = (id: RegionId, name: string): Region => ({
  id,
  name,
  prefectureCodes: PREFECTURES.filter((pref) => pref.region === id).map((pref) => pref.code),
});

export const REGIONS: readonly Region[] = [
  region('hokkaido', '北海道'),
  region('tohoku', '東北'),
  region('kanto', '関東'),
  region('chubu', '中部'),
  region('kinki', '近畿'),
  region('chugoku', '中国'),
  region('shikoku', '四国'),
  region('kyushu-okinawa', '九州・沖縄'),
];

export const EVENT_CATEGORIES = [
  '祭り', 'イルミネーション', '花火', '伝統行事', '展示・公演', 'スポーツ', 'グルメ', 'その他',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** 未確認の項目は推測で埋めず、null にする */
export interface EventItem {
  id: string;
  name: string;
  category: string;
  prefectureCode: string;
  municipality: string;
  venue: string | null;
  startAt: string; // YYYY-MM-DD または YYYY-MM-DDTHH:mm
  endAt: string | null;
  price: string | null;
  officialUrl: string | null;
  sourceUrl: string | null;
  verifiedAt: string | null; // YYYY-MM-DD
  status: SpotStatus;
}
