# pandam-blog

ブログ管理のやつです<br>
https://blog.pandam.dev で公開しています

## 技術スタック

| 技術スタック | 説明 |
| --- | --- |
| mise | Node.js と pnpm のバージョンを揃えて、開発環境を構築 |
| Vue 3 + TypeScript + Vite + VitePress | VitePress でmarkdown管理 |
| Cloudflare Workers | 静的サイトの配信に使用、圧倒的無料うれしみ |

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
|thumbnail|記事のサムネイル画像、`docs/public/images/` 配下に配置した画像を指定する。画像が無ければ行ごと書かない|/images/20261231/ogp.png|

`thumbnail` は SNS に URL を貼ったときのカードの画像にもなる。推奨は 1200x630 px。`pnpm new` のひな形には入っていないので、付けるときに `thumbnail: /images/YYYYMMDD/ogp.png` の形で足す。書いたファイルが無いとビルドが止まる。行が無ければサイト共通のアイコンになる。<br>
カードの説明は本文の冒頭から作る。変えたいときは `description` を書く。

コマンド

```sh
$ pnpm new 2025-03-07
```

### リンクカード

URL だけの行を書くと、ビルドのときにそのページの OGP を取ってリンクカードにする。取った結果は `docs/.vitepress/ogp-cache.json` に保存され、そこにある URL は取りに行かない。

URL を足したら `pnpm build` を実行し、`ogp-cache.json` の変更も記事と一緒にコミットする。題名がサイト名だけの空のページが返ることもあるので、コミット前に差分の title などを見て、違っていたらその項目を直すか消す。取り直すときは項目を消して `pnpm build` を実行する。

コミットを忘れていないかは次のコマンドで確かめられる (CI でも実行される)。題名を取れなかった URL は保存されないので、`pnpm build` を再実行する。それでも取れないときだけ、このコマンドが失敗したときに表示される形で、項目を手で足す。

```sh
$ node scripts/check-ogp-cache.ts
```

### X のポスト

X (Twitter) のポストの URL だけの行を書くと、X 公式の埋め込みになる。ビルドのときに oEmbed から本文・日付・投稿者を取って HTML に入れておき、画面に近づいたポストから埋め込みに変わる。スクリプトが遮断されたときや、ポストが消えたあとも、本文とリンクは読める。

取った結果は `docs/.vitepress/x-posts.json` に保存され、そこにあるポストは取りに行かない。リンクカードと同じように、`pnpm build` を実行して差分も記事と一緒にコミットする (コミット忘れは上の `check-ogp-cache.ts` で分かる)。取れなかったポストは保存されず、ただのリンクになる。

`ogp-cache.json` に X のポストの項目が残っていたら、`pnpm build` が消す。
