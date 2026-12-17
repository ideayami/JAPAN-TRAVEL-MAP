# 技術構成

- フロント: Vite + TypeScript（静的サイト、レスポンシブ）
- 公開: Cloudflare Pages（無料枠、カード登録なし）
- API/DB: Cloudflare Workers + D1（Phase 3以降、無料枠）
- 地図: OpenStreetMap / Leaflet を Phase 2 で利用規約確認のうえ採用検討
- AI: Claude（ブラウザ版）を運営側で利用。有料AI APIは使わない。AI停止時は通常検索・ルールベース計算に切り替える。

## 無料運用条件

有料API・従量課金・自動チャージ・カード登録必須サービスは採用しない。無料枠超過時は停止・制限し、回復を待つ。
