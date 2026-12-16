<p align="center">잠들기 전에 에이전트에게 이렇게 말합니다.</p>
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
      alt="릴리스"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="지원 플랫폼"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <strong>한국어</strong> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf - 잘 자, 재미있게 보내" width="640">
</p>

아침에 일어나면 작업 결과가 기다립니다.

잠들기 전에 에이전트에게 목표 하나를 주세요.
gnhf는 밤새 에이전트를 반복 실행합니다. 매 라운드에서 작은 변경 하나를 만들고, 성공하면 커밋하고 실패하면 되돌립니다.
아침에는 정리된 커밋이 담긴 브랜치와 작업 기록이 남습니다.

macOS, Linux, Windows에서 Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode 및 모든 ACP 에이전트와 함께 사용할 수 있습니다.

## 설치

```sh
npm install -g gnhf
```

그런 다음 커밋하지 않은 변경 사항이 없는 Git 저장소에서 실행하세요.

```sh
gnhf "동작을 바꾸지 않고 코드베이스의 복잡성 줄이기"
# 잘 자요
```

또는 에이전트에게 야간 작업 준비를 맡기세요.

```text
`npm install -g gnhf`로 gnhf를 설치하고 `gnhf --help`를 읽어. 이 저장소에서 토큰 제한을 두고 밤새 <목표>를 수행할 명령어 하나를 알려 줘.
```

## 제한 설정

```sh
gnhf "..." --max-run-time 8h          # 8시간이 지나면 새 라운드를 시작하지 않음
gnhf "..." --max-tokens 5000000       # 토큰 한도에 도달하면 멈춤
gnhf "..." --stop-when "테스트 통과"   # 목표를 달성하면 멈춤
gnhf --worktree "..." &               # 하나의 저장소에서 여러 에이전트 실행
```

Ctrl+C를 한 번 누르면 현재 라운드가 끝난 뒤 멈춥니다. 다시 시작하려면 `gnhf`를 한 번 더 실행하세요.
Claude 요금제의 사용량 한도에 도달하면 gnhf는 한도가 초기화될 때까지 기다렸다가 작업을 이어갑니다.

## 저장소에서 하는 일

- 전용 `gnhf/` 브랜치에서 라운드마다 커밋 하나를 만듭니다. 각 변경을 유지하거나, 버리거나, 되돌릴 수 있습니다.
- 실패한 라운드는 `git reset --hard`로 되돌리므로 작업 트리가 깨끗해야 합니다.
- `--push`를 추가한 경우에만 푸시하며 강제 푸시는 하지 않습니다.
- 익명 사용량 집계만 보내며 프롬프트, 경로, 브랜치 이름은 보내지 않습니다. `GNHF_TELEMETRY=0`으로 끌 수 있습니다.

## 작동 방식

```
목표 → 에이전트가 변경 하나 수행 → 성공하면 커밋, 실패하면 되돌리기 → notes.md에서 다음 라운드로 인계 → 반복
```

세 라운드가 연속으로 실패하면 실행을 종료합니다.
gnhf는 [ralph](https://ghuntley.com/ralph/), [autoresearch](https://github.com/karpathy/autoresearch)와 같은 계열의 도구입니다.

[참조 문서](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): 모든 옵션, 설정 파일, 에이전트별 설정, 워크트리 및 디버그 로그

## 기여하기

[CONTRIBUTING.md](CONTRIBUTING.md)

## 스타 추이

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="GitHub 스타 추이" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
