# p5.js のスケッチ集

色の帯、円の軌跡、ノイズなどをブラウザで描く実験集です。動く作品から見るなら「光の波」、過去の実験を探すなら作品一覧を開いてください。[光の波](projects/iridescent-fields/README.md) ／ [作品一覧](projects/README.md)

作品を追加するときのフォルダ構成、パラメータ、サンプル編集時の保存先は [.agent/rules/project_base_rule.mdc](.agent/rules/project_base_rule.mdc) にまとめています。

## ローカルビューア

Python 3とNode.js（20系は20.19以上、22系以降は22.12以上）が使える環境で `./deploy.sh` を実行すると、既定のブラウザで[ビューア](viewer/index.html)が開きます。
初回はnpmがViteを取得します。HTML、CSS、JavaScriptやサンプルの設定を編集すると、Viteがブラウザに自動で反映します。
作品の読み込みと保存には、同時に起動するローカルサーバーを使います。
ポートを変える場合は `PORT=8001 ./deploy.sh` と指定します。
ターミナルでCtrl+Cを押すとサーバーが終了します。

サンプルを編集して初めて「保存」を押すと、プロジェクト内の `works/<work-id>/work.json` に作品が作られ、ビューアがその作品に切り替わります。
保存済みの作品は次回起動時に作品一覧に並び、名前を変えても同じフォルダに保存されます。
操作と設定の詳細は作品のREADMEを参照してください。[光の波](projects/iridescent-fields/README.md)

## ブラウザで開く

リポジトリのルートで次を実行し、各READMEにあるパスを `http://localhost:8000` に続けて開きます。Python 3 と、HTMLに指定されたライブラリをCDNから取得できる接続を使います。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## ルートの作品「円の軌跡」

`/index.html` は p5.js 1.9.0 と p5.createloop 0.3.1 を読み込みます。**現在は白いキャンバスまで表示されます。** `const end =` の直後にある `function draw()` が代入式として解釈され、p5.js の描画コールバックが登録されません。[入口](index.html) ／ [実装](sketch.js)

描画関数が意図する動きは、3秒の位相 $θ$（ラジアン）で円を左右に送り、ループノイズ $N$ で上下に揺らすものです。1000 × 1000 px の画面中央を原点とすると、円の中心は $x=200(\cos θ-1),\ y=200N$。直径は40 pxで、横方向には原点から左へ最大400 px移動します。過去版の [movingcircle.js](projects/archive/movingcircle.js) も同じ内容です。
