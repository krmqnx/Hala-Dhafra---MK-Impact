CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT '', phone text UNIQUE, email text UNIQUE,
 via text NOT NULL CHECK (via IN ('uaepass','phone','email')),
 role text NOT NULL DEFAULT 'visitor' CHECK (role IN ('visitor','family','partner','youth','admin')),
 org text, lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en','ar')),
 demo_key uuid UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE profiles (
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, interests text[] NOT NULL DEFAULT '{}',
 visit_from date, visit_to date, group_type text NOT NULL DEFAULT 'family', area text,
 CHECK (visit_from <= visit_to)
);
CREATE TABLE producers (
 id text PRIMARY KEY, name_en text NOT NULL, name_ar text NOT NULL,
 type text NOT NULL CHECK (type IN ('elder','family','partner','farm')), area text, since int,
 rating numeric(2,1) CHECK (rating BETWEEN 0 AND 5), telegram_chat_id bigint UNIQUE
);
CREATE TABLE products (
 id text PRIMARY KEY, producer_id text NOT NULL REFERENCES producers,
 name_en text NOT NULL, name_ar text NOT NULL, desc_en text NOT NULL, desc_ar text NOT NULL,
 price_aed numeric(10,2) NOT NULL CHECK (price_aed > 0), category text NOT NULL,
 chilled boolean NOT NULL DEFAULT false, in_season boolean NOT NULL DEFAULT false,
 story_audio_url text, image_url text, stock int NOT NULL CHECK (stock >= 0)
);
CREATE TABLE experiences (
 id text PRIMARY KEY, host_producer_id text NOT NULL REFERENCES producers,
 title_en text NOT NULL, title_ar text NOT NULL, price_adult numeric(10,2) NOT NULL, price_child numeric(10,2) NOT NULL,
 duration text NOT NULL, times text[] NOT NULL, includes jsonb NOT NULL, image_url text
);
CREATE TABLE partners (
 id text PRIMARY KEY, name text NOT NULL, type text NOT NULL CHECK (type IN ('tour','hotel','producer')),
 commission_pct numeric(5,2) NOT NULL CHECK (commission_pct BETWEEN 0 AND 100), logo_url text
);
CREATE TABLE bookings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users,
 experience_id text REFERENCES experiences, custom_plan jsonb, date date NOT NULL, time time NOT NULL,
 adults int NOT NULL CHECK (adults > 0), children int NOT NULL CHECK (children >= 0), pickup text,
 total_aed numeric(10,2) NOT NULL, points int NOT NULL, status text NOT NULL DEFAULT 'confirmed',
 partner_id text REFERENCES partners, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((experience_id IS NULL) <> (custom_plan IS NULL))
);
CREATE TABLE orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users,
 items jsonb NOT NULL, subtotal numeric(10,2) NOT NULL, delivery_fee numeric(10,2) NOT NULL, total numeric(10,2) NOT NULL,
 ship text NOT NULL CHECK (ship IN ('qafila','hotel','farm')), chilled boolean NOT NULL,
 visit_date date, pickup_place text, pay_method text NOT NULL CHECK (pay_method IN ('card','cash','points')),
 points_used int NOT NULL, points_earned int NOT NULL, eta timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT chilled OR ship = 'qafila')
);
CREATE TABLE order_events (
 order_id uuid REFERENCES orders ON DELETE CASCADE,
 stage text CHECK (stage IN ('placed','paid','packing','collected','on_qafila','delivered','ready','picked_up')),
 at timestamptz NOT NULL DEFAULT now(), by_user uuid REFERENCES users, PRIMARY KEY(order_id,stage)
);
CREATE TABLE order_producer_ready (
 order_id uuid REFERENCES orders ON DELETE CASCADE, producer_id text REFERENCES producers,
 PRIMARY KEY (order_id,producer_id)
);
CREATE TABLE points_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users,
 delta int NOT NULL, reason text NOT NULL CHECK (reason IN ('purchase','booking','welcome','redeem','donate','return_ticket')),
 ref text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,reason,ref)
);
CREATE TABLE youth_applications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid REFERENCES users,
 name text NOT NULL, age int NOT NULL CHECK(age BETWEEN 13 AND 35), phone text NOT NULL, area text NOT NULL,
 roles text[] NOT NULL, skill text, langs text[] NOT NULL, has_farm boolean NOT NULL, can_drive boolean NOT NULL,
 days text[] NOT NULL, hours_per_week int NOT NULL, guardian_name text, guardian_phone text,
 guardian_consent_status text NOT NULL CHECK (guardian_consent_status IN ('not_needed','pending','approved','declined')),
 consent boolean NOT NULL CHECK (consent), status text NOT NULL DEFAULT 'submitted', created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((age >= 18 AND guardian_consent_status = 'not_needed') OR
    (age < 18 AND guardian_consent_status <> 'not_needed' AND length(trim(guardian_name)) > 0 AND
     length(trim(guardian_phone)) > 0 AND guardian_name IS NOT NULL AND guardian_phone IS NOT NULL AND NOT can_drive))
);
CREATE TABLE youth_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), youth_id uuid NOT NULL REFERENCES youth_applications,
 type text NOT NULL, producer_id text REFERENCES producers, booking_id uuid REFERENCES bookings, order_id uuid REFERENCES orders,
 hours numeric(6,2) NOT NULL CHECK (hours > 0), pay_aed numeric(10,2) NOT NULL DEFAULT 0,
 rating numeric(2,1) CHECK(rating BETWEEN 0 AND 5), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE qafila_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), date date NOT NULL, area text NOT NULL, chilled boolean NOT NULL,
 courier text, youth_lead_id uuid REFERENCES youth_applications, status text NOT NULL DEFAULT 'scheduled'
);
CREATE TABLE qafila_run_orders (
 run_id uuid REFERENCES qafila_runs ON DELETE CASCADE, order_id uuid REFERENCES orders ON DELETE CASCADE,
 PRIMARY KEY (run_id,order_id), UNIQUE(order_id)
);
CREATE TABLE funding_programmes (
 id text PRIMARY KEY, name_en text NOT NULL, name_ar text NOT NULL, desc_en text NOT NULL, desc_ar text NOT NULL,
 url text, rules jsonb NOT NULL
);
CREATE TABLE otp_challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact text NOT NULL, via text NOT NULL CHECK(via IN ('phone','email')),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE TABLE mutations (
 user_id uuid REFERENCES users ON DELETE CASCADE, route text NOT NULL, key uuid NOT NULL, request_hash text NOT NULL,
 response jsonb, PRIMARY KEY(user_id,route,key)
);
CREATE TABLE telegram_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), producer_id text NOT NULL REFERENCES producers,
 listing jsonb NOT NULL, status text NOT NULL DEFAULT 'draft', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE telegram_updates (id bigint PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE telegram_outbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, dedupe text UNIQUE NOT NULL, chat_id bigint NOT NULL,
 text text NOT NULL, reply_markup jsonb, voice boolean NOT NULL DEFAULT false, sent_at timestamptz
);
CREATE INDEX ON orders(user_id,created_at);
CREATE INDEX ON bookings(user_id,created_at);
CREATE INDEX ON youth_tasks(youth_id);
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE producers ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_producer_ready ENABLE ROW LEVEL SECURITY;
ALTER TABLE qafila_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE qafila_run_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE points_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE youth_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE youth_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE funding_programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE mutations ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_outbox ENABLE ROW LEVEL SECURITY;
