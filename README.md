<p align="center">Before I go to bed, I tell my agents:</p>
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
      alt="Release"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="Platform"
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

<p align="center"><strong>English</strong> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf - Good Night, Have Fun" width="640">
</p>

Never wake up empty-handed.

Give your agent one goal before bed.
gnhf runs it in a loop all night: each round makes one small change, commits it when it works and rolls it back when it does not.
You wake up to a branch of clean commits and a log of everything that happened.

Works with Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode and any ACP agent, on macOS, Linux and Windows.

## Install

```sh
npm install -g gnhf
```

Then, in a git repository with nothing uncommitted:

```sh
gnhf "reduce complexity of the codebase without changing functionality"
# have a good sleep
```

Or have your agent set up the night:

```text
Install gnhf with `npm install -g gnhf`, read `gnhf --help`, and give me one command that works on <goal> overnight in this repository, with a token limit.
```

## Set the limits

```sh
gnhf "..." --max-run-time 8h          # start no new round after 8 hours
gnhf "..." --max-tokens 5000000       # stop at a token budget
gnhf "..." --stop-when "tests pass"   # stop when the goal is met
gnhf --worktree "..." &               # several agents on one repository
```

Press Ctrl+C once to stop after the current round, and run `gnhf` again to resume.
When your Claude plan's window runs out, gnhf waits for the reset and carries on.

## What it does to your repository

- Works on its own `gnhf/` branch, one commit a round, so you can keep, drop or revert each change.
- Rolls back a failed round with `git reset --hard`, which is why it asks for a clean working tree.
- Pushes only when you add `--push`, and never force-pushes.
- Sends anonymous usage counts, never prompts, paths or branch names; `GNHF_TELEMETRY=0` turns that off.

## How it works

```
goal  →  agent makes one change  →  works? commit : roll back  →  notes.md tells the next round  →  repeat
```

Three failed rounds in a row end the run.
gnhf is in the family of [ralph](https://ghuntley.com/ralph/) and [autoresearch](https://github.com/karpathy/autoresearch).

[Reference](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): every flag, the config file, each agent's setup, worktrees and debug logs

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md)

## Star history

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
