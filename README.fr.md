<p align="center">Avant d’aller dormir, je dis à mes agents :</p>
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
      alt="Version"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="Plateforme"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <strong>Français</strong> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf – Bonne nuit, amusez-vous bien" width="640">
</p>

Ne te réveille pas les mains vides.

Donne un objectif à ton agent avant de te coucher.
gnhf le fait tourner en boucle toute la nuit : à chaque tour, l’agent fait une petite modification, crée un commit si elle fonctionne et l’annule sinon.
Au réveil, tu retrouves une branche avec des commits propres et un journal de tout ce qui s’est passé.

Fonctionne avec Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode et tout agent ACP, sur macOS, Linux et Windows.

## Installation

```sh
npm install -g gnhf
```

Puis, dans un dépôt Git sans changements non commités :

```sh
gnhf "réduis la complexité du code sans changer son fonctionnement"
# dors bien
```

Ou demande à ton agent de préparer l’exécution pour la nuit :

```text
Installe gnhf avec `npm install -g gnhf`, lis `gnhf --help` et donne-moi une seule commande pour travailler sur <objectif> cette nuit dans ce dépôt, avec une limite de jetons.
```

## Fixer les limites

```sh
gnhf "..." --max-run-time 8h          # ne plus démarrer de tour après 8 heures
gnhf "..." --max-tokens 5000000       # s’arrêter au budget de jetons
gnhf "..." --stop-when "les tests passent"   # s’arrêter quand l’objectif est atteint
gnhf --worktree "..." &               # plusieurs agents dans un même dépôt
```

Appuie une fois sur Ctrl+C pour t’arrêter après le tour en cours, puis relance `gnhf` pour reprendre.
Quand le quota d’utilisation de ton forfait Claude est épuisé, gnhf attend sa réinitialisation puis reprend.

## Ce que gnhf fait dans ton dépôt

- Travaille sur sa propre branche `gnhf/`, avec un commit par tour. Tu peux garder, écarter ou annuler chaque modification.
- Annule un tour qui échoue avec `git reset --hard`. C’est pourquoi il exige un arbre de travail propre.
- Ne fait de push qu’avec `--push` et ne fait jamais de push forcé.
- Envoie des compteurs d’utilisation anonymes, jamais tes instructions, chemins ni noms de branches. `GNHF_TELEMETRY=0` les désactive.

## Fonctionnement

```
objectif → l’agent fait une modification → réussite ? commit : annuler → notes.md informe le tour suivant → recommencer
```

Trois tours ratés d’affilée mettent fin à l’exécution.
gnhf est de la même famille que [ralph](https://ghuntley.com/ralph/) et [autoresearch](https://github.com/karpathy/autoresearch).

[Référence](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md) : toutes les options, le fichier de configuration, la configuration de chaque agent, les worktrees et les journaux de débogage

## Contribuer

[CONTRIBUTING.md](CONTRIBUTING.md)

## Historique des étoiles

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Historique des étoiles GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
