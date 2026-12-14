# Hala Dhafra store: source code

This folder is the full source of the live store **[hala-dhafra-store.netlify.app](https://hala-dhafra-store.netlify.app)** (frontend on Netlify, backend on Render, PostgreSQL database). It is copied here so judges can read the code; the live site is deployed from our private deployment repository.

- `frontend/`: the website (HTML, CSS, JavaScript, English and Arabic).
- `backend/`: Express + TypeScript API, database migrations, tests, and the Bot API used by the Telegram seller bot.
- No passwords, keys or database data are included. Settings are read from environment variables (see `backend/.env.example`).

---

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

Run the seed script with DEMO_ACCOUNTS_PASSWORD set to provision the following real accounts for judges. Set a separate ADMIN_ACCOUNTS_PASSWORD to provision the judge admin. Credentials are configured by the operator.

| Email | Role | Password |
|---|---|---|
| seller@haladhafra.demo | Approved seller, Umm Hamdan Honey | Provided privately |
| maker@haladhafra.demo | Approved artisan, Liwa Sadu Studio | Provided privately |
| visitor@haladhafra.demo | Visitor | Provided privately |
| youth@haladhafra.demo | Dhafra Youth volunteer | Provided privately |
| partner@haladhafra.demo | Hospitality and tour partner | Provided privately |
| admin@haladhafra.demo | Administrator | Provided privately |

The password for these accounts is given to the judges privately in the submission form, never in this public repository. Judge accounts are sandboxed: products they add stay private to that account, live listings are read-only, and their test orders only reach the two demo stores.

Use the email and password form for these accounts. The dropdown separately opens sample dashboards.
