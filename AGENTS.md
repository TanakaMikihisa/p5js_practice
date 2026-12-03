# プロジェクトルール

- 作業開始時に、まず `.agent/rules/**/*.mdc` のフロントマター（`alwaysApply`・`description`・`globs`）を確認する。
- `alwaysApply: true` のルールは、本文を必ず読み、すべての作業で従う。
- それ以外は `description` と `globs` から関連性を判断し、依頼内容や対象ファイルに該当するルールの本文を作業前に読んで従う。明示的に指定されたルールも読む。
- 作業範囲が変わった場合は、適用するルールを再確認する。

## プロジェクト構成

p5.js を用いたデジタルアート・アニメーションの実験用リポジトリ。

- `index.html`: ブラウザでのエントリポイント。p5.js と p5.createloop を読み込む。
- `sketch.js`: 現在のスケッチ。
- `projects/iridescent-fields/`: 波と雲のスケッチ。入口は同フォルダの `index.html`。
- `projects/archive/`: 過去のスケッチ。依頼がない限り既存作品を変更しない。

Git運用は `.agent/rules/github_rules.mdc` に従う。
スケッチの変更時は `.agent/rules/p5js_rules.mdc` も参照する。
