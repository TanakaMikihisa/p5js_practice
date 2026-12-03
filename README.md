# p5.js のスケッチ集

色の帯、円の軌跡、ノイズなどをブラウザで描く実験集です。動く作品から見るなら「光の波」、過去の実験を探すなら作品一覧を開いてください。[光の波](projects/iridescent-fields/README.md) ／ [作品一覧](projects/README.md)

## ブラウザで開く

リポジトリのルートで次を実行し、各READMEにあるパスを `http://localhost:8000` に続けて開きます。Python 3 と、HTMLに指定されたライブラリをCDNから取得できる接続を使います。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## ルートの作品「円の軌跡」

`/index.html` は p5.js 1.9.0 と p5.createloop 0.3.1 を読み込みます。**現在は白いキャンバスまで表示されます。** `const end =` の直後にある `function draw()` が代入式として解釈され、p5.js の描画コールバックが登録されません。[入口](index.html) ／ [実装](sketch.js)

描画関数が意図する動きは、3秒の位相 $θ$（ラジアン）で円を左右に送り、ループノイズ $N$ で上下に揺らすものです。1000 × 1000 px の画面中央を原点とすると、円の中心は $x=200(\cos θ-1),\ y=200N$。直径は40 pxで、横方向には原点から左へ最大400 px移動します。過去版の [movingcircle.js](projects/archive/movingcircle.js) も同じ内容です。
