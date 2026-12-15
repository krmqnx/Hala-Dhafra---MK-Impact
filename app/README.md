# Hala Dhafra store: source code

This folder is the full source of the live store **[hala-dhafra-store.netlify.app](https://hala-dhafra-store.netlify.app)** (frontend on Netlify, backend on Render, PostgreSQL database). It is copied here so judges can read the code; the live site is deployed from our private deployment repository.

- `frontend/`: the website (HTML, CSS, JavaScript, English and Arabic).
- `backend/`: Express + TypeScript API, database migrations, tests, and the Bot API used by the Telegram seller bot.
- No passwords, keys or database data are included. Settings are read from environment variables (see `backend/.env.example`).

---

# هلا ظفرة | Hala Dhafra
# هلا ظفرة | Hala Dhafra

## تشغيل النسخة التجريبية محليًا

على Linux مع Node.js 20 أو أحدث وnpm، فك ضغط الأرشيف، ثم نفّذ من مجلد المشروع:

```sh
mkdir -p work
cd backend
npm ci --include=dev
npm run local
```

افتح http://localhost:3000/#login، واختر الدور ثم اضغط «دخول بحساب تجريبي».
يجهّز أمر التشغيل قاعدة بيانات PostgreSQL محلية ببيانات تجريبية. راجع
`backend/README.md` للتشغيل باستخدام قاعدة PostgreSQL مستقلة ولإعدادات النشر.

يحتوي الأرشيف على الواجهة والخادم وترحيلات قاعدة البيانات وملفات الأصول وخطط PDF الإنجليزية.
لا يتضمّن البيانات المسجّلة في بيئة المعاينة أو مفاتيح الوصول أو الاعتماديات المثبّتة.


## Demo accounts

Judges need no password. These links open each role directly:

| Link | Role |
|---|---|
| https://hala-dhafra-store.netlify.app/?demo=family | Seller, Umm Salem's kitchen |
| https://hala-dhafra-store.netlify.app/?demo=visitor | Visitor / buyer |
| https://hala-dhafra-store.netlify.app/?demo=youth | Dhafra Youth volunteer |
| https://hala-dhafra-store.netlify.app/?demo=partner | Partner, Arabiers Holidays |

Umm Salem's store is shared. Anyone can link Telegram to it with https://t.me/HalaBilDhafrabot?start=552026, and products published there or in the dashboard appear in the public shop, labelled as added in the demo. Her original products are read-only. No real payment is taken.

The team's email sign-in is hidden: open https://hala-dhafra-store.netlify.app/?staff#login. Those accounts are created by the seed script when DEMO_ACCOUNTS_PASSWORD and ADMIN_ACCOUNTS_PASSWORD are set.

Judges demo page: https://hala-dhafra-store.netlify.app/judges
