# inventory-management-system

フィギュアなどのヲタグッズの、購入・所持・販売の記録と、気になる商品の管理を1つにまとめるWebシステム。

> 開発中。所持・購入・販売の記録が、手元のPCで動く段階。ログインはまだ無く、公開していない。

## 機能

| 機能 | 内容 |
|---|---|
| ヲタグッズ管理 | 購入・所持・販売の記録。原価と売却益、いま手元にあるか |
| 購入補助（予定） | 気になる商品の登録、各サイトの価格の確認と最安値の比較 |

## 背景

- 1,500点を超えるグッズをGoogleスプレッドシートで管理してきたが、限界があるためRDBへ移行する
- 気になる商品のリンクが約300件たまり、見返せなくなっている

## 動かし方

1. `npm install` と `npm run generate`
2. `.env.example` を `.env` に写し、PostgreSQL の接続文字列を書く
3. `npx prisma migrate deploy`
4. `npm start` で起動し、`http://localhost:3000` を開く

起動の前に、`users` の表に持ち主を1行入れておく。

## 技術

- サーバー: Node.js（TypeScript）、Hono、Prisma
- 画面: Vite、React
- DB: Neon（PostgreSQL）
- 配置先: Fly.io（予定）

## 資料

- [今の状況と、続きの進め方](docs/status.md)
- [設計](docs/design.md)
- [実装環境の準備手順](docs/setup.md)
- [判断を保留していること](docs/issues.md)
