<p align="center">Bevor ich schlafen gehe, sage ich meinen Agenten:</p>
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
      alt="Plattform"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <strong>Deutsch</strong> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf – Gute Nacht, viel Spaß" width="640">
</p>

Wach nie mit leeren Händen auf.

Gib deinem Agenten vor dem Schlafengehen ein Ziel.
gnhf lässt ihn die ganze Nacht in einer Schleife arbeiten: In jeder Runde nimmt er eine kleine Änderung vor, committet sie bei Erfolg und macht sie bei einem Fehlschlag rückgängig.
Am Morgen findest du einen Branch mit sauberen Commits und ein Protokoll über den gesamten Lauf vor.

Funktioniert mit Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode und jedem ACP-Agenten auf macOS, Linux und Windows.

## Installation

```sh
npm install -g gnhf
```

Führe dann in einem Git-Repository ohne uncommittete Änderungen Folgendes aus:

```sh
gnhf "verringere die Komplexität des Codes, ohne sein Verhalten zu ändern"
# schlaf gut
```

Oder lass deinen Agenten den Lauf für die Nacht vorbereiten:

```text
Installiere gnhf mit `npm install -g gnhf`, lies `gnhf --help` und gib mir einen einzigen Befehl, der in diesem Repository über Nacht mit einem Tokenlimit an <Ziel> arbeitet.
```

## Limits setzen

```sh
gnhf "..." --max-run-time 8h          # nach 8 Stunden keine neue Runde starten
gnhf "..." --max-tokens 5000000       # beim Erreichen des Tokenbudgets stoppen
gnhf "..." --stop-when "Tests bestehen"   # stoppen, wenn das Ziel erreicht ist
gnhf --worktree "..." &               # mehrere Agenten im selben Repository
```

Drücke einmal Strg+C, um nach der aktuellen Runde anzuhalten, und führe `gnhf` erneut aus, um fortzufahren.
Wenn das Nutzungskontingent deines Claude-Tarifs erschöpft ist, wartet gnhf auf die Rücksetzung und macht dann weiter.

## Was gnhf mit deinem Repository macht

- Arbeitet auf einem eigenen `gnhf/`-Branch mit einem Commit pro Runde. Du kannst jede Änderung behalten, verwerfen oder rückgängig machen.
- Macht fehlgeschlagene Runden mit `git reset --hard` rückgängig und benötigt daher einen sauberen Arbeitsbaum.
- Pusht nur mit `--push` und verwendet nie einen Force-Push.
- Sendet anonyme Nutzungszahlen, aber keine Prompts, Pfade oder Branch-Namen. `GNHF_TELEMETRY=0` schaltet das ab.

## So funktioniert es

```
Ziel → Agent ändert eine Sache → Erfolg? Commit : zurücksetzen → notes.md informiert die nächste Runde → wiederholen
```

Drei fehlgeschlagene Runden in Folge beenden den Lauf.
gnhf gehört zur selben Familie wie [ralph](https://ghuntley.com/ralph/) und [autoresearch](https://github.com/karpathy/autoresearch).

[Referenz](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): alle Optionen, die Konfigurationsdatei, die Einrichtung der Agenten, Worktrees und Debug-Protokolle

## Mitwirken

[CONTRIBUTING.md](CONTRIBUTING.md)

## Sternverlauf

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Verlauf der GitHub-Sterne" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
