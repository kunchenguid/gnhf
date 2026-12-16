<p align="center">Trước khi đi ngủ, tôi nói với các tác tử của mình:</p>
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
      alt="Bản phát hành"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="Nền tảng"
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

<p align="center"><a href="README.md">English</a> · <a href="README.ar.md">العربية</a> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <strong>Tiếng Việt</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf – Ngủ ngon, chúc vui vẻ" width="640">
</p>

Đừng thức dậy với hai bàn tay trắng.

Hãy giao cho tác tử một mục tiêu trước khi đi ngủ.
gnhf chạy tác tử theo vòng lặp suốt đêm: mỗi vòng thực hiện một thay đổi nhỏ, tạo commit nếu thành công và hoàn tác nếu thất bại.
Khi thức dậy, bạn có một nhánh với các commit gọn gàng và nhật ký ghi lại mọi việc đã diễn ra.

Hoạt động với Claude Code, Codex, GitHub Copilot CLI, Pi, Cursor, Rovo Dev, OpenCode và mọi tác tử ACP trên macOS, Linux và Windows.

## Cài đặt

```sh
npm install -g gnhf
```

Sau đó, chạy lệnh sau trong một kho Git không có thay đổi chưa commit:

```sh
gnhf "giảm độ phức tạp của mã nguồn mà không thay đổi chức năng"
# chúc ngủ ngon
```

Hoặc nhờ tác tử chuẩn bị lượt chạy qua đêm:

```text
Cài gnhf bằng `npm install -g gnhf`, đọc `gnhf --help` và cho tôi một lệnh duy nhất để làm việc với <mục tiêu> suốt đêm trong kho này, có giới hạn token.
```

## Đặt giới hạn

```sh
gnhf "..." --max-run-time 8h          # không bắt đầu vòng mới sau 8 giờ
gnhf "..." --max-tokens 5000000       # dừng khi chạm giới hạn token
gnhf "..." --stop-when "các bài kiểm thử đều đạt"   # dừng khi đạt mục tiêu
gnhf --worktree "..." &               # nhiều tác tử trong cùng một kho
```

Nhấn Ctrl+C một lần để dừng sau vòng hiện tại, rồi chạy lại `gnhf` để tiếp tục.
Khi hết hạn mức sử dụng của gói Claude, gnhf đợi hạn mức được đặt lại rồi tiếp tục.

## Cách gnhf xử lý kho mã của bạn

- Làm việc trên nhánh `gnhf/` riêng, mỗi vòng một commit, để bạn có thể giữ, bỏ hoặc hoàn tác từng thay đổi.
- Hoàn tác vòng thất bại bằng `git reset --hard`, nên cần cây làm việc sạch.
- Chỉ đẩy commit khi có `--push` và không bao giờ đẩy cưỡng bức.
- Gửi số liệu sử dụng ẩn danh, không bao giờ gửi lời nhắc, đường dẫn hay tên nhánh. Tắt bằng `GNHF_TELEMETRY=0`.

## Cách hoạt động

```
mục tiêu → tác tử thực hiện một thay đổi → thành công? commit : hoàn tác → notes.md cung cấp thông tin cho vòng sau → lặp lại
```

Ba vòng thất bại liên tiếp sẽ kết thúc lượt chạy.
gnhf cùng nhóm công cụ với [ralph](https://ghuntley.com/ralph/) và [autoresearch](https://github.com/karpathy/autoresearch).

[Tài liệu tham khảo](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): mọi tùy chọn, tệp cấu hình, cách thiết lập từng tác tử, worktree và nhật ký gỡ lỗi

## Đóng góp

[CONTRIBUTING.md](CONTRIBUTING.md)

## Lịch sử sao

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="Lịch sử sao GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
