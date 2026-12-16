<p align="center">寝る前に、エージェントにこう声をかけます。</p>
<h1 align="center">good night, have fun</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/gnhf"
    ><img
      alt="npm"
      src="https://img.shields.io/npm/v/gnhf?style=flat-square"
  /></a>
  <a href="https://github.com/kunchenguid/gnhf/actions/workflows/ci.yml"
    ><img
      alt="CI"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/ci.yml?style=flat-square&label=ci"
  /></a>
  <a href="https://github.com/kunchenguid/gnhf/actions/workflows/release-please.yml"
    ><img
      alt="リリース"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="対応プラットフォーム"
      src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
  /></a>
  <a href="https://x.com/kunchenguid"
    ><img
      alt="X"
      src="https://img.shields.io/badge/X-@kunchenguid-black?style=flat-square"
  /></a>
  <a href="https://discord.gg/Wsy2NpnZDu"
    ><img
      alt="Discord"
      src="https://img.shields.io/discord/1439901831038763092?style=flat-square&label=discord"
  /></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <strong>日本語</strong> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf - おやすみ、楽しんで" width="640">
</p>

起きたら、成果が待っています。

寝る前にエージェントへ目標をひとつ伝えます。
gnhf は一晩中エージェントを繰り返し実行します。各ラウンドで小さな変更をひとつ加え、成功したらコミットし、失敗したら元に戻します。
朝には、整理されたコミットが並ぶブランチと、作業の全記録が残っています。

macOS、Linux、Windows で、Claude Code、Codex、GitHub Copilot CLI、Pi、Cursor、Rovo Dev、OpenCode、および任意の ACP エージェントを使えます。

## インストール

```sh
npm install -g gnhf
```

続いて、コミットしていない変更がない Git リポジトリで実行します。

```sh
gnhf "動作を変えずにコードベースの複雑さを減らす"
# おやすみなさい
```

夜間実行の準備をエージェントに頼むこともできます。

```text
gnhf を `npm install -g gnhf` でインストールし、`gnhf --help` を読んでください。このリポジトリでトークン上限を設けて一晩中 <目標> に取り組むコマンドをひとつ教えてください。
```

## 上限を設定する

```sh
gnhf "..." --max-run-time 8h          # 8 時間経過後は次のラウンドを始めない
gnhf "..." --max-tokens 5000000       # トークン予算に達したら停止
gnhf "..." --stop-when "テストが通る"   # 目標を達成したら停止
gnhf --worktree "..." &               # 同じリポジトリで複数のエージェントを実行
```

Ctrl+C を一度押すと、現在のラウンドを終えて停止します。再開するには `gnhf` をもう一度実行します。
Claude プランの利用枠を使い切った場合は、枠がリセットされるまで待ってから続行します。

## リポジトリに対して行うこと

- 専用の `gnhf/` ブランチで作業し、各ラウンドでひとつコミットするので、個々の変更を残す、取り除く、元に戻すといった判断ができます。
- 失敗したラウンドを `git reset --hard` で取り消すため、作業ツリーがクリーンであることが条件です。
- `--push` を付けたときだけプッシュし、強制プッシュは一切しません。
- 匿名の利用件数を送信します。プロンプト、パス、ブランチ名は送信しません。`GNHF_TELEMETRY=0` で無効化できます。

## 仕組み

```
目標 → エージェントがひとつ変更 → 成功ならコミット、失敗なら取り消し → notes.md で次のラウンドに引き継ぐ → 繰り返す
```

3 ラウンド続けて失敗すると実行を終了します。
gnhf は [ralph](https://ghuntley.com/ralph/) や [autoresearch](https://github.com/karpathy/autoresearch) と同系統のツールです。

[リファレンス](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md)：すべてのオプション、設定ファイル、各エージェントのセットアップ、worktree、デバッグログ

## コントリビュート

[CONTRIBUTING.md](CONTRIBUTING.md)

## スター数の推移

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="GitHub スター数の推移" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
