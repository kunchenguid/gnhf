<p align="center">Antes de dormir, digo aos meus agentes:</p>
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
      alt="Versão"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <strong>Português (Brasil)</strong> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf – Boa noite, divirtam-se" width="640">
</p>

Não acorde de mãos vazias.

Dê um objetivo ao seu agente antes de dormir.
O gnhf o executa em loop a noite toda: a cada rodada, o agente faz uma pequena mudança, cria um commit se funcionar e a desfaz caso contrário.
Ao acordar, você encontra uma branch com commits limpos e um registro de tudo o que aconteceu.

Funciona com Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode e qualquer agente ACP, no macOS, Linux e Windows.

## Instalação

```sh
npm install -g gnhf
```

Em seguida, em um repositório Git sem alterações pendentes de commit:

```sh
gnhf "reduza a complexidade do código sem alterar o funcionamento"
# durma bem
```

Ou peça ao seu agente para preparar a execução noturna:

```text
Instale o gnhf com `npm install -g gnhf`, leia `gnhf --help` e me dê um único comando para trabalhar em <objetivo> durante a noite neste repositório, com um limite de tokens.
```

## Defina os limites

```sh
gnhf "..." --max-run-time 8h          # não iniciar outra rodada depois de 8 horas
gnhf "..." --max-tokens 5000000       # parar ao atingir o orçamento de tokens
gnhf "..." --stop-when "os testes passam"   # parar quando o objetivo for atingido
gnhf --worktree "..." &               # vários agentes no mesmo repositório
```

Pressione Ctrl+C uma vez para parar depois da rodada atual e execute `gnhf` de novo para retomar.
Quando a cota de uso do seu plano Claude se esgota, o gnhf espera a renovação e continua.

## O que o gnhf faz no seu repositório

- Trabalha em sua própria branch `gnhf/`, com um commit por rodada. Você pode manter, descartar ou reverter cada mudança.
- Desfaz uma rodada que falhou com `git reset --hard`, por isso exige uma árvore de trabalho limpa.
- Só envia commits com `--push` e nunca faz push forçado.
- Envia contagens de uso anônimas, nunca prompts, caminhos ou nomes de branches. `GNHF_TELEMETRY=0` desativa o envio.

## Como funciona

```
objetivo → o agente faz uma mudança → funcionou? commit : desfazer → notes.md informa a próxima rodada → repetir
```

Três rodadas com falha seguidas encerram a execução.
O gnhf faz parte da mesma família que [ralph](https://ghuntley.com/ralph/) e [autoresearch](https://github.com/karpathy/autoresearch).

[Referência](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): todas as opções, o arquivo de configuração, a configuração de cada agente, worktrees e logs de depuração

## Como contribuir

[CONTRIBUTING.md](CONTRIBUTING.md)

## Histórico de estrelas

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Histórico de estrelas do GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
