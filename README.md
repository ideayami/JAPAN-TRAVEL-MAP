# JAPAN TRAVEL MAP

日本全国の観光地、イベント、グルメ、交通情報、宿泊情報、お出かけスポットなどを一元的に検索できる、全国対応の観光情報プラットフォーム。

## 絶対条件

完全無料で開発・運用する。有料API・有料AI API・従量課金・自動チャージ・クレジットカード登録必須サービスは採用しない。無料枠を超えた場合は処理を停止・制限し、回復を待つ。

## 構成

- Vite + TypeScript（静的サイト）
- Cloudflare Pages（公開）/ Workers + D1（API・DB、Phase 3以降）
- 地図: OpenStreetMap / Leaflet（Phase 2、利用規約確認のうえ採用）

## 開発

```sh
npm install
npm run dev
npm test
npm run build
```
