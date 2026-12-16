<p align="center">睡覺前，我會對代理程式們說：</p>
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
      alt="發行版本"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="平台"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <strong>繁體中文</strong></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf - 晚安，玩得開心" width="640">
</p>

醒來不再兩手空空。

睡前給你的代理程式一個目標。
gnhf 讓它循環工作一整晚：每輪做一個小修改，成功就提交，失敗就回復。
醒來時，你會看到一個包含整齊提交紀錄的分支，以及記錄整個過程的日誌。

支援 Claude Code、Codex、GitHub Copilot CLI、Pi、Cursor、Rovo Dev、OpenCode 和任何 ACP 代理程式，可在 macOS、Linux 及 Windows 上執行。

## 安裝

```sh
npm install -g gnhf
```

接著在沒有未提交變更的 Git 儲存庫中執行：

```sh
gnhf "在不更動功能的前提下降低程式碼的複雜度"
# 睡個好覺
```

也可以請代理程式幫你安排夜間工作：

```text
用 `npm install -g gnhf` 安裝 gnhf，閱讀 `gnhf --help`，然後給我一條指令，讓它在這個儲存庫裡通宵處理 <目標>，並設定 token 上限。
```

## 設定限制

```sh
gnhf "..." --max-run-time 8h          # 8 小時後不再開始新一輪
gnhf "..." --max-tokens 5000000       # 達到 token 預算時停止
gnhf "..." --stop-when "測試通過"   # 達到目標時停止
gnhf --worktree "..." &               # 多個代理程式在同一個儲存庫中工作
```

按一次 Ctrl+C，等目前這一輪結束後停止。再次執行 `gnhf` 即可繼續。
Claude 方案的用量額度用罄時，gnhf 會等額度重設後繼續執行。

## 它會如何處理你的儲存庫

- 在獨立的 `gnhf/` 分支上工作，每輪提交一次，方便保留、捨棄或復原個別修改。
- 用 `git reset --hard` 回復失敗的輪次，因此需要乾淨的工作樹。
- 只在指定 `--push` 時推送，絕不強制推送。
- 傳送匿名用量統計，不傳送提示詞、路徑或分支名稱。用 `GNHF_TELEMETRY=0` 即可停用。

## 運作原理

```
目標 → 代理程式做一個修改 → 成功就提交，否則回復 → notes.md 把資訊傳給下一輪 → 重複
```

連續三輪失敗後結束執行。
gnhf 和 [ralph](https://ghuntley.com/ralph/) 及 [autoresearch](https://github.com/karpathy/autoresearch) 屬於同一類工具。

[參考文件](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md)：所有命令列選項、設定檔、各代理程式的設定、工作樹和除錯日誌

## 參與貢獻

[CONTRIBUTING.md](CONTRIBUTING.md)

## 星號紀錄

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="GitHub 星號紀錄" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
