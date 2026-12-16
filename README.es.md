<p align="center">Antes de acostarme, les digo a mis agentes:</p>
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
      alt="Versión"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="Plataforma"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <strong>Español</strong> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf – Buenas noches, que se diviertan" width="640">
</p>

No te despiertes con las manos vacías.

Dale a tu agente un objetivo antes de acostarte.
gnhf lo ejecuta en bucle toda la noche: en cada ronda hace un pequeño cambio, crea un commit si funciona y lo revierte si falla.
Al despertar, tendrás una rama con commits limpios y un registro de todo lo que pasó.

Funciona con Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode y cualquier agente ACP, en macOS, Linux y Windows.

## Instalación

```sh
npm install -g gnhf
```

Luego, desde un repositorio Git sin cambios pendientes de commit:

```sh
gnhf "reduce la complejidad del código sin cambiar su funcionamiento"
# que duermas bien
```

O pide a tu agente que prepare la ejecución nocturna:

```text
Instala gnhf con `npm install -g gnhf`, lee `gnhf --help` y dame un solo comando para trabajar en <objetivo> durante la noche en este repositorio, con un límite de tokens.
```

## Configura los límites

```sh
gnhf "..." --max-run-time 8h          # no iniciar otra ronda después de 8 horas
gnhf "..." --max-tokens 5000000       # parar al alcanzar el presupuesto de tokens
gnhf "..." --stop-when "las pruebas pasan"   # parar al cumplir el objetivo
gnhf --worktree "..." &               # varios agentes en el mismo repositorio
```

Pulsa Ctrl+C una vez para parar después de la ronda actual y vuelve a ejecutar `gnhf` para reanudarla.
Cuando se agota la cuota de tu plan de Claude, gnhf espera a que se restablezca y continúa.

## Qué hace en tu repositorio

- Trabaja en su propia rama `gnhf/`, con un commit por ronda. Puedes conservar, descartar o revertir cada cambio.
- Revierte las rondas fallidas con `git reset --hard`; por eso exige un árbol de trabajo limpio.
- Solo hace push si añades `--push` y nunca lo hace de forma forzada.
- Envía recuentos de uso anónimos, nunca instrucciones, rutas ni nombres de ramas. `GNHF_TELEMETRY=0` los desactiva.

## Cómo funciona

```
objetivo → el agente hace un cambio → ¿funciona? commit : revertir → notes.md informa a la siguiente ronda → repetir
```

Tres rondas fallidas seguidas terminan la ejecución.
gnhf es de la misma familia que [ralph](https://ghuntley.com/ralph/) y [autoresearch](https://github.com/karpathy/autoresearch).

[Referencia](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): todas las opciones, el archivo de configuración, cómo configurar cada agente, los worktrees y los registros de depuración

## Contribuciones

[CONTRIBUTING.md](CONTRIBUTING.md)

## Historial de estrellas

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Historial de estrellas de GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
