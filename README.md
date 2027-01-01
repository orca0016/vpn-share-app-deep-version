# VpnShare — اشتراک اینترنت با پروکسی مقید به VPN

اپ شخصی اندروید که اینترنت گوشی میزبان را از طریق **پروکسی محلی HTTP/SOCKS5 + PAC** در اختیار دستگاه‌های دیگر
(ویندوز، لینوکس، مک، اندروید) می‌گذارد. کلاینت‌ها به هیچ اپی نیاز ندارند و فقط از تنظیمات پروکسی سیستم‌عامل یا
فایل PAC استفاده می‌کنند.

دو مسیر برای اینترنت خروجی وجود دارد:

| حالت | توضیح |
| --- | --- |
| **اشتراک VPN** (`shareVpn`) | اگر روی گوشی VPN فعال باشد، سوکت‌های خروجی با `Network.socketFactory` به همان شبکه VPN بایند می‌شوند؛ پس ترافیک کلاینت‌ها از تونل VPN بیرون می‌رود. |
| **پروکسی بالادستی** (`manual`) | اطلاعات یک پروکسی HTTP یا SOCKS5 به‌صورت دستی وارد یا با QR اسکن می‌شود و اپ ترافیک را از آن عبور می‌دهد. |

> **محدودیت اصلی:** بدون Root نمی‌توان ترافیک دستگاه‌های هات‌اسپات را مستقیماً داخل VPN فرستاد. راه‌حل این اپ
> «پروکسی مقید به VPN + PAC» است. فایل PAC هم استاندارد است و **نمی‌تواند نام کاربری/گذرواژه حمل کند**؛ با فعال
> بودن احراز هویت باید پروکسی را دستی در سیستم‌عامل تنظیم کرد. اگر VPN شما Split Tunneling دارد، این اپ را از
> فهرست مستثنی‌ها خارج کنید.

---

## ۱) معماری

```
┌────────────────────────── گوشی میزبان (اندروید) ──────────────────────────┐
│                                                                          │
│  WebView (Next.js static export)          Capacitor Bridge               │
│  ├─ صفحه اصلی / QR / لاگ / تنظیمات  ◄────►  VpnSharePlugin.kt            │
│  ├─ Zustand stores (تنظیمات، پروفایل، لاگ)        │                       │
│  └─ qrcode (نمایش QR) + RHF/Zod (فرم‌ها)          ▼                       │
│                                        VpnShareService (Foreground)      │
│                                          ├─ ProxyServer.kt  HTTP + SOCKS5│
│                                          ├─ PacServer.kt    /proxy.pac   │
│                                          ├─ NetworkBinder.kt (VPN bind)  │
│                                          ├─ QrManager.kt (ZXing encode/decode)
│                                          ├─ ShareManager.kt (FileProvider)│
│                                          └─ Watchdog → Kill Switch       │
└──────────────────────────────────────────────────────────────────────────┘
            ▲ پروکسی سیستم‌عامل یا PAC (شبکه محلی / هات‌اسپات)
            │
   ویندوز · لینوکس · مک · اندروید  (بدون نصب اپ)
```

* **UI**: Next.js App Router (client components) + Tailwind CSS v4 + کامپوننت‌های سبک به سبک shadcn/ui +
  Lucide + Framer Motion + Zustand + React Hook Form + Zod.
* **Native**: Kotlin؛ تمام منطق شبکه، پروکسی، PAC، Kill Switch، QR و اشتراک‌گذاری در Kotlin است، نه در JS/WebView.
* **کلاینت‌ها**: تنظیم پروکسی سیستم‌عامل یا PAC.

### دو هدف بیلد از یک کدبیس

| دستور | خروجی | کاربرد |
| --- | --- | --- |
| `npm run build` | بیلد معمولی Next.js (شامل `/api/*`) | پیش‌نمایش وب / توسعه |
| `npm run build:mobile` | `output: "export"` → پوشه `out/` | بسته‌ی WebView برای Capacitor |

`scripts/build-mobile.mjs` هنگام export مسیر `src/app/api` را موقتاً کنار می‌گذارد (API Routeها با
`output: "export"` سازگار نیستند) و بعد از بیلد آن را برمی‌گرداند. روت‌های API فقط برای پیش‌نمایش وب‌اند
(پشتیبان اختیاری پروفایل‌ها در PostgreSQL) و اپ اندروید کاملاً آفلاین کار می‌کند.

---

## ۲) ساختار پروژه

```
src/
  app/
    page.tsx                 صفحه اصلی (وضعیت، Start/Stop، حالت اتصال، پروفایل‌ها)
    qr/page.tsx              نمایش QR پروفایل + لینک PAC + راهنمای کلاینت‌ها
    logs/page.tsx            لاگ رویدادها (شامل لاگ موتور Kotlin) + کپی
    settings/page.tsx        تم/رنگ، پورت‌ها، احراز هویت، محدودیت‌ها، باتری
    api/health, api/profiles روت‌های اختیاری پیش‌نمایش وب (Drizzle + PostgreSQL)
  components/                AppShell، StatusCard، ModePicker، UpstreamForm، ProfileList، ui/*
  lib/
    engine/index.ts          پل Capacitor + موتور شبیه‌سازی‌شده برای مرورگر
    stores/settings.ts       Zustand + persist (تم، رنگ، پورت‌ها، Auth، پروفایل‌ها)
    stores/runtime.ts        وضعیت موتور، لاگ‌ها، start/stop/refresh
    pac.ts · share.ts · schemas.ts · format.ts · types.ts · hooks.ts
  db/                        schema.ts (جدول profiles) + index.ts
android/app/src/main/java/ir/vpnshare/app/
  MainActivity.kt            ثبت پلاگین
  vpnshare/
    VpnSharePlugin.kt        start/stop/status/getConnectionInfo/scanQr/shareProfile
    VpnShareService.kt       Foreground Service + نوتیفیکیشن + Watchdog/Kill Switch
    ProxyServer.kt           HTTP CONNECT/Forwarding + SOCKS5 (no-auth & user/pass)
    PacServer.kt             /proxy.pac با MIME: application/x-ns-proxy-autoconfig
    NetworkBinder.kt         تشخیص VPN، بایند سوکت، DNS، انتخاب IP هات‌اسپات
    QrManager.kt             تولید/دیکد QR با ZXing
    ShareManager.kt          Share Sheet با FileProvider
    EngineConfig.kt / EngineState.kt
.github/workflows/android-build.yml   بیلد APK دیباگ + artifact
```

---

## ۳) پیش‌نیازها و بیلد

* Node.js **≥ 22** (Capacitor CLI 8.x نیاز دارد؛ Capacitor 9 به Node ≥ 24 نیاز دارد و به همین دلیل روی ۸ pin شده است)
* JDK **21** (یا ۱۷) · Android SDK با `platforms;android-36` و `build-tools;36.0.0`

```bash
npm ci

# ۱) پیش‌نمایش وب (با API و PostgreSQL)
npm run dev

# ۲) بسته‌ی استاتیک برای Capacitor
npm run build:mobile          # خروجی: out/

# ۳) پروژه اندروید
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

میان‌برها: `npm run cap:sync` (export + sync) و `npm run android:apk` (export + sync + gradlew).
پوشه‌ی `android/app/src/main/assets/public` توسط `cap sync` ساخته می‌شود و در مخزن نگه داشته نمی‌شود.

### GitHub Actions

`.github/workflows/android-build.yml` روی `push` به `main`، `pull_request` و `workflow_dispatch` اجرا می‌شود و
`app-debug-apk` را به‌عنوان artifact آپلود می‌کند. نسخه‌ی همه‌ی actionها pin شده است
(`checkout@v4`, `setup-node@v4`, `setup-java@v4`, `android-actions/setup-android@v3`,
`gradle/actions/setup-gradle@v4`, `upload-artifact@v4`).

برای بیلد Release با keystore: keystore را commit **نکنید**؛ آن را به‌صورت secret (base64) نگه دارید و در یک
job مستقل با `signingConfigs` از متغیرهای محیطی استفاده کنید.

---

## ۴) نسخه‌های pin‌شده

همه‌ی نسخه‌ها دقیق (بدون `^`/`latest`) و `package-lock.json` در مخزن است:

| بسته | نسخه |
| --- | --- |
| next / react / react-dom | 16.4.6 / 19.2.6 / 19.2.6 |
| @capacitor/core · android · cli | 8.7.2 (هم‌نسخه) |
| tailwindcss | 4.1.17 |
| zustand · zod · react-hook-form | 5.1.1 · 4.6.7 · 7.95.0 |
| framer-motion · lucide-react | 15.1.0 · 1.98.0 |
| qrcode · sonner | 1.5.4 · 2.0.8 |
| AGP · Gradle · Kotlin | 8.13.0 · 8.14.3 · 2.3.21 |
| com.google.zxing:core | 3.5.4 |
| compileSdk / targetSdk / minSdk | 36 / 36 / 26 (Android 8+) |

`--legacy-peer-deps` لازم نشد. برای بررسی سلامت: `npx cap doctor` و `npm ls @capacitor/core`.

---

## ۵) استفاده

1. اپ را باز کنید؛ کارت وضعیت VPN، IP هات‌اسپات و پورت‌ها را نشان می‌دهد.
2. یکی از سه حالت را انتخاب کنید: **پروکسی دستی**، **اسکن QR**، یا **اشتراک VPN**.
3. دکمه‌ی بزرگ «راه‌اندازی سرور پروکسی» را بزنید. سرویس پیش‌زمینه با نوتیفیکیشن دائمی (دکمه‌ی توقف) اجرا می‌شود.
4. در صفحه‌ی QR، پروفایل را ببینید و با Share Sheet به اشتراک بگذارید (تصویر QR + متن + JSON).
5. روی کلاینت‌ها:
   * **ویندوز**: Settings → Network & Internet → Proxy → Manual → `IP:8080` یا Use setup script با `PAC URL`.
   * **لینوکس/مک**: GNOME → Proxy → Manual / Automatic با `http://IP:8081/proxy.pac`، یا
     `export https_proxy=http://IP:8080`.
   * **اندروید**: Wi-Fi → Modify network → Advanced → Proxy → Manual.

### قالب QR پروفایل

```json
{
  "v": 1,
  "name": "Home VPN Share",
  "host": "192.168.43.1",
  "httpPort": 8080,
  "socksPort": 1080,
  "pacUrl": "http://192.168.43.1:8081/proxy.pac",
  "mode": "shareVpn",
  "auth": { "user": "optional", "pass": "optional" }
}
```

اسکنر QR علاوه بر این قالب، این‌ها را هم می‌پذیرد:

```json
{ "v": 1, "name": "My Proxy", "protocol": "socks5", "host": "1.2.3.4", "port": 1080, "username": "u", "password": "p" }
```
```
socks5://user:pass@1.2.3.4:1080        http://1.2.3.4:8080
```

اگر متن QR قابل خواندن نبود، همان محتوا را می‌توانید در بخش «چسباندن محتوا» وارد کنید.

---

## ۶) مدل امنیتی

* سرورها همیشه روی آدرس محلی گوش می‌دهند و **هر اتصال از IP عمومی در Kotlin رد می‌شود**
  (`NetworkBinder.isPrivateIpv4`): فقط RFC1918 و loopback پذیرفته می‌شوند. این محدودیت قابل خاموش کردن نیست.
* احراز هویت اختیاری برای HTTP Proxy (`Proxy-Authorization: Basic` → 407) و SOCKS5 (RFC 1929).
* `android:allowBackup="false"` تا پروفایل‌ها و گذرواژه‌ها در بکاپ ابری نیفتند.
* PAC استاندارد است و یوزر/پس ندارد؛ در UI هشدار داده می‌شود.
* **Kill Switch**: در حالت `shareVpn` یک watchdog هر ۲ ثانیه `TRANSPORT_VPN` را بررسی می‌کند؛ با قطع شدن VPN
  همه‌ی سوکت‌ها بسته و سرویس متوقف می‌شود.
* مجوز `CAMERA` درخواست نشده چون اسکن QR با اپ دوربین سیستم (`ACTION_IMAGE_CAPTURE`) انجام می‌شود؛ فقط
  `INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`,
  `POST_NOTIFICATIONS`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` گرفته می‌شوند.

---

## ۷) پیش‌نمایش وب

در مرورگر، موتور پروکسی **شبیه‌سازی** می‌شود (هیچ سوکتی باز نمی‌شود) تا UI و جریان‌ها قابل تست باشند:
شمارنده‌ها افزایش می‌یابند و دکمه‌ی «شبیه‌سازی قطع VPN» رفتار Kill Switch را نشان می‌دهد. اسکن دوربین فقط در
اندروید فعال است. پروفایل‌ها در `localStorage` ذخیره و در صورت دسترسی به `/api/profiles` با PostgreSQL همگام
می‌شوند.

---

## ۸) محدودیت‌ها و فاز ۲

* بدون Root، ترافیک هات‌اسپات مستقیماً داخل VPN نمی‌رود → پروکسی + PAC.
* PAC با احراز هویت کار نمی‌کند.
* Split Tunneling ممکن است این اپ را دور بزند.
* SOCKS5 فقط `CONNECT` را پشتیبانی می‌کند؛ `BIND`/`UDP ASSOCIATE` در فاز ۲.
* iOS پیاده‌سازی نشده (اولویت اندروید بود).
* HTTP بالادستی برای درخواست‌های ساده به‌صورت absolute-form و برای CONNECT به‌صورت تونل عبور می‌کند؛
  SOCKS5 بالادستی از remote DNS استفاده می‌کند.
* درخواست مجوز `POST_NOTIFICATIONS` به‌صورت دستی انجام نمی‌شود؛ بدون آن سرویس کار می‌کند ولی نوتیفیکیشن
  دیده نمی‌شود.

---

## ۹) عیب‌یابی

| نشانه | راه‌حل |
| --- | --- |
| «هیچ VPN فعالی پیدا نشد» | ابتدا VPN را روشن کنید؛ اگر Split Tunneling فعال است اپ را از آن خارج کنید. |
| کلاینت وصل می‌شود ولی اینترنت ندارد | پروتکل را عوض کنید (HTTP↔SOCKS5)، پورت‌ها را در فایروال ویندوز باز کنید، یا احراز هویت را بررسی کنید. |
| PAC کار نمی‌کند | با Auth فعال، PAC پشتیبانی نمی‌شود؛ پروکسی را دستی تنظیم کنید. |
| سرور بعد از مدتی می‌خوابد | «معافیت از بهینه‌سازی باتری» را در تنظیمات فعال کنید. |
| اسکن QR خطا می‌دهد | تصویر واضح‌تر بگیرید یا محتوای QR را دستی بچسبانید. |

لاگ‌ها در صفحه‌ی «لاگ» با دکمه‌ی کپی در دسترس‌اند (شامل لاگ‌های موتور Kotlin).
