<p align="center">قبل أن أنام، أقول لوكلائي:</p>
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
      alt="الإصدار"
      src="https://img.shields.io/github/actions/workflow/status/kunchenguid/gnhf/release-please.yml?style=flat-square&label=release"
  /></a>
  <a
    href="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-blue?style=flat-square"
    ><img
      alt="المنصة"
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

<p align="center"><a href="README.md">English</a> · <strong>العربية</strong> · <a href="README.de.md">Deutsch</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.ru.md">Русский</a> · <a href="README.vi.md">Tiếng Việt</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-Hant.md">繁體中文</a></p>

<p align="center">
  <img src="docs/splash.png" alt="gnhf: تصبحون على خير، واستمتعوا بوقتكم" width="640">
</p>

لا تستيقظ خالي الوفاض.

أعطِ وكيلك هدفًا واحدًا قبل النوم.
يشغّله gnhf في حلقة طوال الليل: في كل جولة يجري الوكيل تغييرًا صغيرًا، ويسجّله في التزام إذا نجح، ويتراجع عنه إذا فشل.
حين تستيقظ، تجد فرعًا فيه التزامات مرتّبة وسجلًا بكل ما حدث.

يعمل مع Claude Code وCodex وGitHub Copilot CLI وPi وCursor وRovo Dev وOpenCode وأي وكيل ACP، على macOS وLinux وWindows.

## التثبيت

```sh
npm install -g gnhf
```

ثم نفّذ الأمر التالي في مستودع Git لا يحتوي على تغييرات غير ملتزم بها:

```sh
gnhf "قلّل تعقيد الشيفرة من دون تغيير وظائفها"
# نومًا هنيئًا
```

أو اطلب من وكيلك إعداد التشغيل الليلي:

```text
ثبّت gnhf باستخدام `npm install -g gnhf`، واقرأ `gnhf --help`، وأعطني أمرًا واحدًا يعمل على <الهدف> طوال الليل في هذا المستودع، مع حد لعدد الرموز.
```

## ضبط الحدود

```sh
gnhf "..." --max-run-time 8h          # لا تبدأ جولة جديدة بعد 8 ساعات
gnhf "..." --max-tokens 5000000       # توقّف عند بلوغ ميزانية الرموز
gnhf "..." --stop-when "نجحت الاختبارات"   # توقّف عند تحقيق الهدف
gnhf --worktree "..." &               # عدة وكلاء في مستودع واحد
```

اضغط على Ctrl+C مرة واحدة للتوقف بعد الجولة الحالية، ثم شغّل `gnhf` مرة أخرى للمتابعة.
عند نفاد حصة الاستخدام في خطة Claude، ينتظر gnhf تجديدها ثم يتابع.

## ما يفعله في مستودعك

- يعمل على فرع `gnhf/` خاص به، بالتزام واحد في كل جولة، لتتمكن من الإبقاء على كل تغيير أو استبعاده أو التراجع عنه.
- يتراجع عن الجولة الفاشلة باستخدام `git reset --hard`، ولهذا يتطلب شجرة عمل نظيفة.
- لا يدفع التغييرات إلا مع `--push`، ولا يستخدم الدفع القسري أبدًا.
- يرسل أعدادًا مجهولة الهوية عن الاستخدام، ولا يرسل المطالبات أو المسارات أو أسماء الفروع. لتعطيل الإرسال، استخدم `GNHF_TELEMETRY=0`.

## كيف يعمل

```
الهدف ← الوكيل يجري تغييرًا واحدًا ← هل نجح؟ التزام أو تراجع ← notes.md ينقل المعلومات إلى الجولة التالية ← تكرار
```

ينتهي التشغيل بعد ثلاث جولات فاشلة متتالية.
ينتمي gnhf إلى الفئة نفسها التي ينتمي إليها [ralph](https://ghuntley.com/ralph/) و[autoresearch](https://github.com/karpathy/autoresearch).

[المرجع](https://github.com/kunchenguid/gnhf/blob/main/docs/reference.md): جميع خيارات سطر الأوامر، وملف الإعدادات، وإعداد كل وكيل، وأشجار العمل، وسجلات التصحيح

## المساهمة

[CONTRIBUTING.md](CONTRIBUTING.md)

## سجل النجوم

<a href="https://www.star-history.com/?repos=kunchenguid%2Fgnhf&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
   <img alt="سجل نجوم GitHub" src="https://api.star-history.com/chart?repos=kunchenguid/gnhf&type=date&legend=top-left" />
 </picture>
</a>
