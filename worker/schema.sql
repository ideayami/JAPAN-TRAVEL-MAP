-- JAPAN TRAVEL MAP D1スキーマ（Claude原案 2026-12-17）
CREATE TABLE IF NOT EXISTS prefectures (
  code      TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  region    TEXT NOT NULL,
  latitude  REAL NOT NULL,
  longitude REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS spots (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL,
  prefecture_code TEXT NOT NULL REFERENCES prefectures (code),
  municipality    TEXT NOT NULL,
  address         TEXT,
  latitude        REAL,
  longitude       REAL,
  description     TEXT NOT NULL,
  opening_hours   TEXT,
  holiday         TEXT,
  price           TEXT,
  official_url    TEXT,
  source_url      TEXT,
  verified_at     TEXT,
  status          TEXT NOT NULL DEFAULT 'unverified'
    CHECK (status IN ('official', 'verified', 'community', 'estimated', 'unverified', 'expired')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_spots_prefecture ON spots (prefecture_code, category, status);
CREATE INDEX IF NOT EXISTS idx_spots_category ON spots (category, status);

CREATE TABLE IF NOT EXISTS events (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL,
  prefecture_code TEXT NOT NULL REFERENCES prefectures (code),
  municipality    TEXT NOT NULL,
  venue           TEXT,
  start_at        TEXT NOT NULL,
  end_at          TEXT,
  price           TEXT,
  official_url    TEXT,
  source_url      TEXT,
  verified_at     TEXT,
  status          TEXT NOT NULL DEFAULT 'unverified'
    CHECK (status IN ('official', 'verified', 'community', 'estimated', 'unverified', 'expired')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_prefecture ON events (prefecture_code, start_at);
CREATE INDEX IF NOT EXISTS idx_events_start ON events (start_at);

CREATE TABLE IF NOT EXISTS data_sources (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  url             TEXT NOT NULL,
  license         TEXT,
  last_checked_at TEXT
);

INSERT OR IGNORE INTO prefectures (code, name, region, latitude, longitude) VALUES
('01','北海道','hokkaido',43.0642,141.3469),
('02','青森県','tohoku',40.8244,140.74),
('03','岩手県','tohoku',39.7036,141.1527),
('04','宮城県','tohoku',38.2688,140.8721),
('05','秋田県','tohoku',39.7186,140.1024),
('06','山形県','tohoku',38.2404,140.3633),
('07','福島県','tohoku',37.7503,140.4676),
('08','茨城県','kanto',36.3418,140.4468),
('09','栃木県','kanto',36.5657,139.8836),
('10','群馬県','kanto',36.3907,139.0604),
('11','埼玉県','kanto',35.857,139.649),
('12','千葉県','kanto',35.6051,140.1233),
('13','東京都','kanto',35.6895,139.6917),
('14','神奈川県','kanto',35.4478,139.6425),
('15','新潟県','chubu',37.9026,139.0236),
('16','富山県','chubu',36.6953,137.2113),
('17','石川県','chubu',36.5947,136.6256),
('18','福井県','chubu',36.0652,136.2216),
('19','山梨県','chubu',35.6642,138.5684),
('20','長野県','chubu',36.6513,138.181),
('21','岐阜県','chubu',35.3912,136.7223),
('22','静岡県','chubu',34.977,138.3831),
('23','愛知県','chubu',35.1802,136.9066),
('24','三重県','kinki',34.7303,136.5086),
('25','滋賀県','kinki',35.0045,135.8686),
('26','京都府','kinki',35.0214,135.7556),
('27','大阪府','kinki',34.6863,135.52),
('28','兵庫県','kinki',34.6913,135.183),
('29','奈良県','kinki',34.6853,135.8327),
('30','和歌山県','kinki',34.226,135.1675),
('31','鳥取県','chugoku',35.5039,134.2377),
('32','島根県','chugoku',35.4723,133.0505),
('33','岡山県','chugoku',34.6618,133.9344),
('34','広島県','chugoku',34.3966,132.4596),
('35','山口県','chugoku',34.186,131.4705),
('36','徳島県','shikoku',34.0658,134.5593),
('37','香川県','shikoku',34.3401,134.0434),
('38','愛媛県','shikoku',33.8416,132.7657),
('39','高知県','shikoku',33.5597,133.5311),
('40','福岡県','kyushu-okinawa',33.6064,130.4181),
('41','佐賀県','kyushu-okinawa',33.2494,130.2988),
('42','長崎県','kyushu-okinawa',32.7448,129.8737),
('43','熊本県','kyushu-okinawa',32.7898,130.7417),
('44','大分県','kyushu-okinawa',33.2382,131.6126),
('45','宮崎県','kyushu-okinawa',31.9111,131.4239),
('46','鹿児島県','kyushu-okinawa',31.5602,130.5581),
('47','沖縄県','kyushu-okinawa',26.2124,127.6809);
