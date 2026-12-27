# pandam-blog

ブログ管理のやつです<br>
https://pandam-blog.pages.dev で公開しています

## 技術スタック

| 技術スタック | 説明 |
| --- | --- |
| mise | Node.js と pnpm の版を揃えて、開発環境を構築 |
| Vue 3 + TypeScript + Vite + VitePress | VitePress でmarkdown管理 |
| Cloudflare Pages | 静的サイトホスティングサービス、圧倒的無料うれしみ |

最近Reactばっかり使ってたので、Vueの勉強も兼ねて作成しました。<br>
VitePressを使って、Markdownで記事を書けるようにしているので、気軽に更新できるはず...

## 始め方

[mise](https://mise.jdx.dev/) を入れて[シェルで有効にして](https://mise.jdx.dev/getting-started.html#activate-mise)から、リポジトリの最上位で実行する。

```sh
$ mise trust
$ mise install
$ pnpm install
$ pnpm dev
```

http://localhost:5173 で開ける。

## e2eテスト

ビルドした結果を Playwright (Chromium、デスクトップとスマホの幅) で開き、全ページの表示・画像・リンク・検索などを確かめる。ブラウザが無ければ入れるところから 1 コマンドで走る。対象のページは `docs/` のファイルから作るので、記事を足してもテストは直さなくてよい。

```sh
$ pnpm e2e
$ pnpm exec playwright show-report # 結果を見る
```

## docs配下

VitePressのドキュメントを配置しています。

```sh
docs
|-- about.md # Aboutページ
|-- index.md # トップページ
|-- posts    # 記事一覧ページ
|-- public   # 静的ファイルを配置する場所
|-- src      # ソースファイルを配置する場所
`-- tags     # タグ一覧ページ
```

## 記事の書き方

`docs/posts/` 配下に `YYYY-MM-DD.md` の形式でファイルを作成する。<br>
このとき記事本編以外の情報も記載する

|項目|説明|例|
|---|---|---|
|title|記事のタイトル|ブログ爆誕|
|tags|記事に付けたいタグ、複数指定可能|[web開発, 雑記]|
|thumbnail|記事のサムネイル画像、`docs/public/images/` 配下に配置した画像を指定する|/images/thumbnail.png|

コマンド

```sh
$ pnpm new 2025-03-07
```

### リンクカード

URL だけの行を書くと、ビルドのときにそのページの OGP を取ってリンクカードにする。取った結果は `docs/.vitepress/ogp-cache.json` に保存され、そこにある URL は取りに行かない。

URL を足したら `pnpm build` を流し、`ogp-cache.json` の変更も記事と一緒にコミットする。x.com のように題名が「X」だけの空のページを返すこともあるので、コミット前に差分の title などを見て、違っていたらその項目を直すか消す。取り直すときは項目を消して `pnpm build` を流す。

コミットを忘れていないかは次のコマンドで確かめられる (CI でも走る)。題名を取れなかった URL は保存されないので `pnpm build` を流し直し、それでも取れないときだけ、落ちたときに出る形で手で足す。

```sh
$ node scripts/check-ogp-cache.ts
```
