# ヲタグッズ管理システム 実装環境の準備手順

> 2026-12-19作成。新しい実装リポジトリを立ち上げ、DB（Neon）とサーバー（Fly.io）を用意するまでの手順。設計は [design.md](design.md) が正本。
> 「手作業」の印がある手順は、ブラウザの管理画面などで人が行う。それ以外はAIに任せてよい。
> サービスの画面や料金は2026-12-19時点のもの。変わっていたら、各サービスの公式の手順を正とする。

## 0. 前提

- Node.js 22.12 以降（Prisma 7 と Neon のアダプターの要件）
- Git、GitHub のアカウント
- Fly.io のアカウント: 作成済みのものを使う
- Neon のアカウント: 手順2で新しく作る
- スプレッドシート「ヲタグッズ管理」を開けること（手順5）
- Kaachan（npm の `kaachan`）を入れられること。`npm view kaachan version` で版が表示されるか確かめる。表示されなければ、Kaachan を除いて進める

## 1. リポジトリの立ち上げ

### 1.1 GitHub にリポジトリを作る（済）

- 新しくは作らず、既存の `inventory-management-system` を使う（本人決定 2026-12-26）

### 1.2 設計資料を置く（済）

- 設計を `docs/design.md` として置く。中身は変えない
- `README.md` に、システムの短い概要と `docs/design.md` へのリンクを書く

### 1.3 .gitignore を先に作る（済）

公開リポジトリなので、実際のデータと接続情報を絶対に入れない。最初のコミットの前に作る。

```gitignore
node_modules/
dist/
generated/
.env
.env.*
!.env.example
data/
*.dump
*.sql.gz
```

- `data/` は手順5のスプレッドシートの書き出しの置き場所。作者の実際の取引データなのでコミットしない
- 接続情報は `.env`（または `.env.local`）に書く。どんな変数が要るかは、値を空にした `.env.example` に書いてコミットする

### 1.4 依存を入れる（済）

- `npm init -y` の後、`package.json` に `"type": "module"` を足す
- 依存は**1回のコマンドでまとめて入れる**。何回かに分けて入れると、npm の既知の不具合で rolldown（Vite・Vitest が使う）の Windows 用の部品がロックファイルから落ちる（設計 7章）。落ちたら node_modules とロックファイルを消して入れ直す
- 版は最新を入れる。入れたものは次の表のとおり
- 例外として、`prisma` は `@prisma/client`・`@prisma/adapter-pg` と同じ 7.10.1 に揃える。2026-12-26時点の `prisma` の最新は 8.0.1 だが、残りの2つは 7.10.1 が最新で、8.0.1 は Node.js 22.18 以降も要る
- `npm audit` は、Prisma のコマンドが中で使う `effect`・`mysql2`（high）と、Kaachan が中で使う `minimatch`（moderate）を報告する。前者を直すには Prisma 6 に戻すしかなく、後者は直した版が無いので、そのままにする（2026-12-26時点）

| 用途 | パッケージ |
|---|---|
| サーバー | `hono`、`@hono/node-server` |
| DB | `prisma`（開発用）、`@prisma/client`、`@prisma/adapter-pg`、`dotenv` |
| 入力の検査 | `zod` |
| 画面 | `vite`、`react`、`react-dom`、`@vitejs/plugin-react`、`@types/react`、`@types/react-dom` |
| 言語・テスト | `typescript`、`tsx`、`vitest`、`@types/node` |
| 構造の検査 | `kaachan`（開発用） |

### 1.5 Slime Architecture の規則を入れる（済）

- `src/server/` と `src/web/` を作る（設計 3.1節）
- Slime Architecture の AI向けの規則（Lv7）を CLAUDE.md に入れる
  - `npx kaachan export:rules` は使わない。Lv を指定できず、どのLvとも判定されない今の構成ではエラーになる。CLAUDE.md 全体の上書きもする
  - 代わりに、Kaachan と一緒に入る `node_modules/@u83ism/architecture-rules/rules/_content/lv7.md` を、CLAUDE.md の末尾に写す。規則の版を上げたら写し直す
- 構造の検査は `npm run check:structure` で流す。先送りにした指摘は `scripts/check-structure.mjs` の一覧で除く（[判断を保留していること](issues.md) 3章）
- CLAUDE.md に、次の2点を書き足す
  - 設計の正本は `docs/design.md`
  - テストは npm のスクリプト経由で流す（次の項目）

### 1.6 TypeScript とテストの設定（済）

- `tsconfig.json` は `strict` と `exactOptionalPropertyTypes` を有効にする
- Vitest は、`vite.config.ts`（root を `src/web` にしたもの）を読まないよう、`vitest.config.ts` を別に置く
- Windows の VS Code の Claude Code から流すと、カレントディレクトリのドライブ文字が小文字（`c:`）になり、Vitest が起動に失敗する。`npm test` から呼ぶ小さな起動スクリプトを書き、ドライブ文字を大文字に直してから Vitest を起動する。テストは必ず `npm test` 経由で流す
- 開発用のサーバーは `node --watch --import tsx` で起動する（設計 7章）

## 2. Neon の準備（済）

> 2026-12-26に、Neon のコマンド（`neon`）でこのリポジトリをプロジェクトにつないだ。接続文字列は `neon env pull --file .env --env DATABASE_URL --env DATABASE_URL_UNPOOLED` で `.env` に書ける。以下は管理画面で行う場合の手順。

1. Neon のアカウントを新しく作る（無料プラン。カード不要）
2. プロジェクトを作る
   - リージョン: **AWS Asia Pacific (Singapore)**（`ap-southeast-1`）。作った後は変えられない
   - PostgreSQL の版: 最新
3. 管理画面の接続の欄から、接続文字列を2つ控える
   - **プール経由**（ホスト名に `-pooler` が入る）: アプリが使う → `DATABASE_URL`
   - **直接**: マイグレーションなど Prisma のコマンドが使う → `DATABASE_URL_UNPOOLED`
4. 2つを手元の `.env` に書く（コミットしない）

注意

- マイグレーションは必ず直接の接続で流す。プール経由で流すと、ロックが残って次の実行が P1002（advisory lock の待ち時間切れ）で失敗することがある（Neon の公式の Prisma 手順）
- テーブルを作るロールとアプリが接続するロールを分けるのは、RLSを足すとき（設計 4.6節）。最初は Neon が用意するロールのままでよい
- 実際のデータを入れたDBで試さない。試すときは、Neon のブランチ（DBの複製）や別のDBを `DATABASE_URL` で指定する

## 3. Prisma の設定（済）

Neon の公式の Prisma 手順（https://neon.com/docs/guides/prisma ）に沿う。

- `prisma.config.ts` で、Prisma のコマンドに直接の接続を渡す

```ts
import { config } from 'dotenv'
import { defineConfig, env } from 'prisma/config'

config({ path: ['.env.local', '.env'], quiet: true })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL_UNPOOLED'),
  },
})
```

- `prisma/schema.prisma` の `datasource` は `provider = "postgresql"` だけにし、URLは書かない（Prisma 7 は設定ファイルから読む）。`generator` は `provider = "prisma-client"` で、出力先を `generated/prisma` にする
- アプリは、プール経由の接続とアダプターで Prisma Client を作る（`src/server/fw/prisma.ts`）

```ts
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../../generated/prisma/client'

new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
```

- `PrismaClient` は `@prisma/client` ではなく、生成したフォルダから import する
- マイグレーションは `npx prisma migrate dev --name <名前>` の後、`npx prisma generate` を流す（`migrate dev` は Client を生成しない）
- clone した直後は `npm run generate` を流す。`generated/` はコミットしないので、流すまで型検査が通らない
- `prisma init` を使うと、AI向けのスキル（`.claude/skills/` など）を勝手に作る。不要なら消す
- Neon の公式の手順が案内する `@prisma/adapter-neon` は使わない。普通の PostgreSQL につながらず、使い捨てのDBでテストできないため（[判断を保留していること](issues.md) 6章）
- DBが要るテストは `npm run test:db` で流す。Docker で使い捨てのDBを起動し、終わったら消す。`.env` の接続先は使わない

## 4. Fly.io の準備（手作業を含む）

1. 作成済みのアカウントで、料金の欄（Billing）を確かめる
   - どのプランか。2024年より前の旧プラン（Hobby など）のままなら、旧プランの無料の枠が残っている可能性がある
   - 今のプランなら、個人の組織はカードを登録すると月$5分の利用まで無料（登録しないと$1分まで）。カードが未登録なら登録する
2. flyctl（Fly.io のコマンド）を入れ、ログインする
   - Windows: PowerShell で `iwr https://fly.io/install.ps1 -useb | iex`
   - `fly auth login`
3. リポジトリで `fly launch --no-deploy` を流す
   - リージョンは **sin（シンガポール）**。Neon の隣に置く
   - Dockerfile と `fly.toml` が作られる。中身を確かめる
4. `fly.toml` を直す
   - マシンを止めないようにする: `[http_service]` に `auto_stop_machines = "off"` と `min_machines_running = 1`
   - メモリ: `[[vm]]` に `memory = "512mb"`
5. 接続文字列を Fly.io の秘密の値として登録する（コミットしない）
   - `fly secrets set DATABASE_URL="..." DATABASE_URL_UNPOOLED="..."`
6. デプロイの前にマイグレーションを流す設定にする。`fly.toml` の `[deploy]` に `release_command = "npx prisma migrate deploy"` を書くと、デプロイのたびに新しいマシンで流れる（この書き方で Prisma 7 が動くかは未確認。動かなければ、手元から直接の接続でマイグレーションを流す）
7. `fly deploy`
8. 管理画面の料金の欄で、シンガポールの512MBのマシンの月額が無料の枠（月$5）に収まっているか確かめる（設計 3.2節。シンガポールの料金は未確認）

## 5. スプレッドシートの書き出し（手作業）

1. スプレッドシート「ヲタグッズ管理」を開く
2. 「ファイル」→「ダウンロード」→「Microsoft Excel（.xlsx）」で書き出す。使うのは8シート: `items`、`item_types`、`orders`、`order_item`、`shippings`、`deal_methods`、`order_id_other_platform_order_id`、`sale`
3. 書き出したファイルを、`data/ヲタグッズ管理.xlsx` として置く。**コミットしない**（1.3節の .gitignore で除外済みか、`git status` で確かめる）

- 取り込みは `npm run import -- --owner <持ち主の名前>` で試す。最後に取り消すので、何も残らない。確定するときは `--commit` を付ける。空のDBにだけ、一度だけ流せる
- 数式の列は、結果の値を取り込む。設計 4.2節の「落とす列」は取り込んだ後に使わないが、取り込み時点の表（設計 5.2節の手順1）にはそのまま残す
- 取り込みの手順と検査は、設計 5章に沿ってAIと進める

あわせて、購入補助の取り込み元も `data/` に置く（どちらもコミットしない）

- Chrome のブックマークのファイル（設計 6.3節）
- 予約済みのフィギュアの表（設計 8章）。元のメモには他の内容も入っているので、表の部分だけを別のファイルにして置く

## 6. ここまで終わったら

- `npm start` で画面をビルドしてサーバーを起動し、`http://localhost:3000` を開く。`.env` のDB（実際のデータ）を読み書きする。このPCからの接続だけを受け付ける
- 設計 8章の「まだ決めていないこと」のうち、ログインの方式とデモ用のダミーのデータは、公開する前に決める
- 実際のデータのバックアップ（設計 3.3節）は、Docker Desktop を起動して `npm run backup` を流す
  - `data/backup/` に `.dump` ファイルができる（コミットしない）。環境変数 `BACKUP_DIR` で保存先を変えられる
  - できたファイルを Google Drive に上げる
  - データをまとめて直した後は、`npm run check:data` も流す。DBは読み取るだけで、控えと比べて新しく出た問題と件数の増減を出す。確認が済んだら `-- --save` で今の結果を控えにする。行の番号の一覧は `-- --list <検査の名前>` で出す
  - 戻すときは `pg_restore --clean --if-exists --no-owner --no-acl` を使う。今あるデータを置き換えるので、先に別のDBで試す
