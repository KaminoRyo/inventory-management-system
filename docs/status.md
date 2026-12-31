# 今の状況と、続きの進め方

> 2026-12-31時点。別のセッションや Claude Code for Web から続けるための資料。設計の正本は [design.md](design.md)、仮に決めて進めた点は [issues.md](issues.md)。状況が変わったら書き直す。

## 1. できていること

- 購入・所持・販売の記録と、品目・配送の管理が、手元のPCで動く。スプレッドシートの全件と、気になる商品の品目は、本番のDB（Neon の `production`）に入っている
- 品目のJANの検査、似た品目の表示、ほかのサイトで探すリンク
- サイトとページの表（`sites`・`product_pages`）のコード。品目の画面でページを足す・直す・外す、サイトの画面、「ページが無い」「公式のページが無い」の絞り込み

## 2. 途中のこと

**サイトとページの表は、コードだけがあり、本番のDBにはまだ無い。**

- 当てるまでの間、手元で `npm start` すると、品目の画面の「この品目のページ」とサイトの画面だけがエラーになる。ほかの画面は動く
- 残りの作業は、本番へのマイグレーション `20261227130000_add_sites_and_product_pages` の適用と、下調べしたサイトとページの取り込み。どちらも承認待ち
- 取り込みのデータとスクリプトは手元のPCの `data/` にだけある。**この2つは手元のPCで行う**。使い捨てのDBでは、両方とも試して成功している

## 3. Claude Code for Web で続けるとき

`data/` と `.env` はコミットしていないので、Web の環境には無い。

| できる | できない（手元のPCで行う） |
|---|---|
| コード・画面・テスト・資料の変更 | 本番のDBの読み書き、マイグレーションの適用 |
| 型検査、テスト、構造の検査、ビルド | `npm run backup`、`npm run check:data`、データの取り込み |

最初の準備。`npm run generate` は接続しないが、`DATABASE_URL_UNPOOLED` が無いとエラーになるので、仮の値を渡す。

```sh
npm ci
DATABASE_URL_UNPOOLED=postgresql://x@localhost/x npm run generate
```

確認に流すもの: `npm run typecheck`、`npm test`、`npm run test:db`、`npm run check:structure`、`npm run build`

`npm run test:db` は Docker が要る。Docker が使えなければ、その環境で使い捨ての PostgreSQL を起動し、次のように流す（ポートは起動したものに合わせる）。

```sh
export DATABASE_URL=postgresql://postgres@127.0.0.1:55432/postgres
export DATABASE_URL_UNPOOLED=$DATABASE_URL
npx prisma migrate deploy
TEST_DB=1 node scripts/run-vitest.mjs .db.test.ts
```

この節の手順は、`.env` も `data/` も無い Linux のコンテナ（Node.js 22）で確かめた。Claude Code for Web そのものでは未確認。

## 4. 作業の決まり

リポジトリの `CLAUDE.md` に書いていないもの。

- 返答と資料は日本語で書く。資料には、決めたことを「（本人決定 日付）」とだけ書き、発言は載せない
- 作業の前に `git fetch` し、リモートより遅れていないか確かめる。Web で `develop` 以外のブランチに変更が入ったら、`develop` に取り込んでから手元で続ける
- コミットとプッシュは、求められたときに行う
- 本番のDBへの書き込みは、毎回承認を得てから行う。前後にバックアップを取り、ほかの行が変わっていないことを確かめる
- フォルダの新設・改名は承認を得てから行う
- Kaachan の新しい指摘は先送りにする（本人決定 2026-12-27）。`scripts/check-structure.mjs` の `DEFERRED` と、[issues.md](issues.md) 2章に足す

## 5. 次の候補

Web でもできるもの

- サイトを消す機能（[issues.md](issues.md) 7章）
- `npm run check:data` の対象に、ページとサイトを足す。実際のデータでの確認は手元のPCで行う
- 価格の確認に使える公式APIの、利用条件の確認（[sites.md](sites.md)）
- デモ用のダミーのデータの作り方の案

先に本人の判断が要るもの

- ログインの方式（公開と Fly.io への配置の前提）
- 気になる商品の振り分け（買う・見送る・保留など）の置き場所
- 店舗特典付きのページを、通常版と同じ品目に入れる扱いでよいか（仮に進めている）

手元のPCで行うもの

- 2章の適用と取り込み
- 別の版かもしれないページの確認、予約済みの商品のうち発売済みの物の登録、実額が分からない手数料の確認
- 最新のバックアップを Google Drive に上げる
