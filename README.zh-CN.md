<p align="center">睡觉前，我会对智能体们说：</p>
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
      alt="发行版本"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <strong>简体中文</strong> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf - 晚安，玩得开心" width="640">
</p>

醒来不再两手空空。

睡前给你的智能体一个目标。
gnhf 让它循环工作一整晚：每轮做一个小改动，成功就提交，失败就回滚。
醒来时，你会看到一个包含整洁提交记录的分支，以及记录整个过程的日志。

支持 Claude Code、Codex、GitHub Copilot CLI、Pi、Cursor、Rovo Dev、OpenCode 和任意 ACP 智能体，可在 macOS、Linux 和 Windows 上运行。

## 安装

```sh
npm install -g gnhf
```

然后在没有未提交改动的 Git 仓库中运行：

```sh
gnhf "在不改变功能的前提下降低代码库的复杂度"
# 睡个好觉
```

也可以让智能体帮你安排夜间任务：

```text
用 `npm install -g gnhf` 安装 gnhf，阅读 `gnhf --help`，然后给我一条命令，让它在这个仓库里通宵处理 <目标>，并设置 token 上限。
```

## 设置限制

```sh
gnhf "..." --max-run-time 8h          # 8 小时后不再开始新一轮
gnhf "..." --max-tokens 5000000       # 达到 token 预算时停止
gnhf "..." --stop-when "测试通过"   # 达到目标时停止
gnhf --worktree "..." &               # 多个智能体在同一个仓库中工作
```

按一次 Ctrl+C，等当前轮次结束后停止。再次运行 `gnhf` 即可继续。
Claude 套餐的用量额度耗尽时，gnhf 会等待额度重置后继续运行。

## 它会如何处理你的仓库

- 在独立的 `gnhf/` 分支上工作，每轮一次提交，方便保留、丢弃或撤销每个改动。
- 用 `git reset --hard` 回滚失败的轮次，因此需要干净的工作树。
- 仅在指定 `--push` 时推送，绝不强制推送。
- 发送匿名用量统计，不发送提示词、路径或分支名。用 `GNHF_TELEMETRY=0` 即可关闭。

## 工作原理

```
目标 → 智能体做一个改动 → 成功就提交，否则回滚 → notes.md 把信息传给下一轮 → 重复
```

连续三轮失败后结束运行。
gnhf 和 [ralph](https://ghuntley.com/ralph/) 及 [autoresearch](https://github.com/karpathy/autoresearch) 属于同一类工具。

[参考文档](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md)：所有命令行选项、配置文件、各智能体的设置、工作树和调试日志

## 参与贡献

[CONTRIBUTING.md](CONTRIBUTING.md)

## 星标历史

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="GitHub 星标历史" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
