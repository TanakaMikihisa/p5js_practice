# プロジェクトルール

- 作業開始時に、まず `.agent/rules/**/*.mdc` のフロントマター（`alwaysApply`・`description`・`globs`）を確認する。
- `alwaysApply: true` のルールは、本文を必ず読み、すべての作業で従う。
- それ以外は `description` と `globs` から関連性を判断し、依頼内容や対象ファイルに該当するルールの本文を作業前に読んで従う。明示的に指定されたルールも読む。
- 作業範囲が変わった場合は、適用するルールを再確認する。

## プロジェクト構成

サンプルと作品の配置、パラメータ、保存先は [.agent/rules/project_base_rule.mdc](.agent/rules/project_base_rule.mdc) に従う。

作品を追加・移動したら、この図と [作品一覧](projects/README.md) の入口を更新する。矢印はブラウザが読み込む順序を表す。

```text
ルート                         README.md（共通の起動手順・円の軌跡）
  index.html                → sketch.js
projects/
  README.md                   作品一覧
  iridescent-fields/          README.md（波の描き方・再現条件）
    index.html              → sketch.js・viewer-project.js → samples/index.json → サンプル設定 → 描画
    samples/<sample-id>/      work.json（配布時の設定）
    works/<work-id>/          work.json（保存した作品の設定。月の潮汐・硝子の蘭・極夜の絹など）
  archive/                    README.md（過去作品の選び方・各作品の式）
    一時コピーの index.html → 選んだ1本を sketch.js として読み込む
                              ascii.js / movingcircle.js / null2.js /
                              painting.js / takkyu.js
viewer/
  index.html                → viewer.js → プロジェクトのサンプル設定・保存作品 → 描画
```

## 作品READMEの書き方

独立したプロジェクトには、そのフォルダ直下に `README.md` を置く。短いスケッチをまとめた保存庫では、同じREADME内に全作品の項目を設ける。次の順で、読者が作品を開き、仕組みを確かめられるように書く。

| 項目 | 書くこと | 読者ができること |
|---|---|---|
| 作品名・目的 | 何を描き、どこを見るかを冒頭に1〜2文で書く | 見たい作品を選ぶ |
| 起動・操作 | 共通手順へのリンク、入口、必要な素材・依存、操作を書く | 手元で同じ入口を開く |
| 描画のしくみ | 見た目を決める式か更新則を選び、記号・単位・対応する関数を添える | どの値を変えると何が変わるか予測する |
| 再現・確認 | 観察に効く寸法・時間・プリセット・乱数条件と、期待する見え方を1例示す | 同じ条件で結果を比較する |

共通の起動手順はルートに一度だけ書く。数式の導出や定数の全列挙は省き、実装へ相対リンクを張る。入力やシードが未固定なら差が出る条件を明記する。入口・式・既定値を変えたPRでは、該当READMEの例を実行し、記述とリンクも更新する。

Git運用は `.agent/rules/github_rules.mdc` に従う。
スケッチの変更時は `.agent/rules/p5js_rules.mdc` も参照する。
