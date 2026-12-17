# JAPAN TRAVEL MAP

日本全国の観光地・イベント・グルメ・交通・宿泊を一元検索できる観光情報プラットフォーム。
開発・運用は完全無料（Cloudflare無料枠のみ、有料API・有料AI API不使用）。

公開URL: https://japan-travel-map-eny.pages.dev
掲載スポット: 26,484件（2026-12-17時点。OpenStreetMap由来26,460件＋初期登録24件）
API: https://japan-travel-map-api.ideayami1021-292.workers.dev

## 機能（Phase 1〜8 完了、2026-12-17）

1. 基盤・ホーム（都道府県・地域別検索の入口）
2. 全国観光マップ（SVG都道府県地図、ジャンル絞り込み、スポット詳細）
3. 観光データ管理（Cloudflare D1 + Workers API、管理者登録・更新・削除）
4. イベント・ランキング（公式出典で確認したイベント、掲載件数ランキング）
5. 予算別旅行プラン（概算範囲と確認済み料金の区別、プラン保存）
6. AI旅行コース（登録スポットのみの指示文生成、AI回答の貼り付け保存、ルールベース簡易コース）
7. 口コミ・投稿（承認制、通報、AI一次チェック記録、管理者画面）
8. マイリスト（お気に入り・行きたい・訪問済み）、情報・運営方針ページ

## 情報方針

- 確認できない料金・営業時間は推測せず「未確認」と表示し、出典・確認日を記録する。
- 情報状態: official / verified / community / estimated / unverified / expired。
- 地図境界: 国土数値情報（行政区域データ）を加工（簡略化・一部離島省略）。
- 口コミは承認制。AIチェックは参考で、公開判断は管理者が行う。

## 構成

- フロント: Vite + TypeScript（Cloudflare Pages、GitHub連携で自動デプロイ）
- API: Cloudflare Workers（worker/src/index.ts、デプロイ用 worker/worker.js）
- DB: Cloudflare D1（worker/schema.sql、seed.sql、schema-reviews.sql、seed-events.sql）
- 管理者APIは ADMIN_TOKEN（Secret）必須。IP_HASH_SALT でIPをハッシュ化。
