<p align="center">Перед сном я говорю своим агентам:</p>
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
      alt="Релиз"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="Платформа"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <strong>Русский</strong> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf — Спокойной ночи и удачной работы" width="640">
</p>

Не просыпайтесь с пустыми руками.

Перед сном поставьте агенту одну цель.
gnhf запускает его снова и снова всю ночь: за каждый раунд агент вносит одно небольшое изменение, сохраняет его коммитом при успехе и откатывает при неудаче.
Утром вас ждёт ветка с аккуратными коммитами и журнал всего, что произошло.

Работает с Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode и любым ACP-агентом на macOS, Linux и Windows.

## Установка

```sh
npm install -g gnhf
```

Затем в Git-репозитории без незакоммиченных изменений выполните:

```sh
gnhf "уменьши сложность кодовой базы, не меняя её поведение"
# спокойной ночи
```

Или попросите агента подготовить ночной запуск:

```text
Установи gnhf командой `npm install -g gnhf`, прочитай `gnhf --help` и предложи одну команду для ночной работы над <целью> в этом репозитории с лимитом токенов.
```

## Настройка лимитов

```sh
gnhf "..." --max-run-time 8h          # не начинать новый раунд спустя 8 часов
gnhf "..." --max-tokens 5000000       # остановиться при исчерпании бюджета токенов
gnhf "..." --stop-when "тесты проходят"   # остановиться при достижении цели
gnhf --worktree "..." &               # несколько агентов в одном репозитории
```

Нажмите Ctrl+C один раз, чтобы остановиться после текущего раунда, и снова запустите `gnhf`, чтобы продолжить.
Когда лимит использования по тарифу Claude исчерпан, gnhf ждёт его обновления, а затем продолжает работу.

## Что gnhf делает с вашим репозиторием

- Работает в своей ветке `gnhf/` и делает по одному коммиту за раунд, поэтому каждое изменение можно оставить, отбросить или отменить.
- Откатывает неудачный раунд командой `git reset --hard`, поэтому требует чистое рабочее дерево.
- Отправляет коммиты только с флагом `--push` и никогда не применяет принудительный push.
- Отправляет анонимные показатели использования, но не запросы, пути или имена веток. `GNHF_TELEMETRY=0` отключает отправку.

## Как это работает

```
цель → агент вносит одно изменение → сработало? коммит : откат → notes.md передаёт сведения следующему раунду → повтор
```

Три неудачных раунда подряд останавливают запуск.
gnhf относится к тому же семейству инструментов, что и [ralph](https://ghuntley.com/ralph/) и [autoresearch](https://github.com/karpathy/autoresearch).

[Справочник](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): все параметры, файл конфигурации, настройка каждого агента, рабочие деревья и журналы отладки

## Как внести вклад

[CONTRIBUTING.md](CONTRIBUTING.md)

## История звёзд

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="История звёзд на GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
