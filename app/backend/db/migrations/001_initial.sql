CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT '', phone text UNIQUE, email text UNIQUE,
 via text NOT NULL CHECK(via IN ('uaepass','phone','email','guest')), role text NOT NULL DEFAULT 'visitor' CHECK(role IN ('visitor','family','partner','youth','admin')),
 org text, lang text NOT NULL DEFAULT 'en', created_at timestamptz NOT NULL DEFAULT now(), last_visit timestamptz, demo boolean NOT NULL DEFAULT false
);
CREATE TABLE profiles (user_id uuid PRIMARY KEY REFERENCES users, interests text[] NOT NULL DEFAULT '{}', visit_from date, visit_to date, group_type text, area text);
CREATE TABLE producers (id text PRIMARY KEY, name_en text NOT NULL, name_ar text NOT NULL, type text NOT NULL CHECK(type IN ('elder','family','partner','farm')), area text NOT NULL, since integer, rating numeric(2,1), telegram_chat_id bigint UNIQUE);
CREATE TABLE partners (id text PRIMARY KEY, name text NOT NULL, type text NOT NULL CHECK(type IN ('tour','hotel','producer')), commission_pct numeric NOT NULL, logo_url text);
CREATE TABLE products (id text PRIMARY KEY, producer_id text NOT NULL REFERENCES producers, name_en text NOT NULL, name_ar text NOT NULL, desc_en text NOT NULL, desc_ar text NOT NULL, price_aed numeric(10,2) NOT NULL CHECK(price_aed>0), category text NOT NULL, chilled boolean NOT NULL DEFAULT false, in_season boolean NOT NULL DEFAULT false, story_audio_url text, image_url text, stock integer CHECK(stock>=0));
CREATE TABLE experiences (id text PRIMARY KEY, host_producer_id text REFERENCES producers, partner_id text REFERENCES partners, title_en text NOT NULL, title_ar text NOT NULL, price_adult numeric NOT NULL, price_child numeric NOT NULL, duration text NOT NULL, times text[] NOT NULL, includes jsonb NOT NULL, image_url text);
CREATE TABLE bookings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users, experience_id text REFERENCES experiences, custom_plan jsonb, date date NOT NULL, time text NOT NULL, adults int NOT NULL, children int NOT NULL, pickup text, total_aed numeric NOT NULL, points int NOT NULL, status text NOT NULL DEFAULT 'confirmed', request_id uuid, UNIQUE(user_id, request_id), CHECK((experience_id IS NULL) <> (custom_plan IS NULL)));
CREATE TABLE orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users, items jsonb NOT NULL, subtotal numeric NOT NULL, delivery_fee numeric NOT NULL, total numeric NOT NULL, ship text NOT NULL CHECK(ship IN ('qafila','hotel','farm')), chilled boolean NOT NULL, visit_date date, pickup_place text, pay_method text NOT NULL CHECK(pay_method IN ('card','cash','points')), points_used int NOT NULL, points_earned int NOT NULL, eta timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), request_id uuid, UNIQUE(user_id, request_id));
CREATE TABLE order_events (order_id uuid NOT NULL REFERENCES orders, stage text NOT NULL CHECK(stage IN ('placed','paid','packing','collected','on_qafila','delivered','ready','picked_up')), at timestamptz NOT NULL DEFAULT now(), by_user uuid REFERENCES users, PRIMARY KEY(order_id,stage));
CREATE TABLE youth_applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text UNIQUE NOT NULL, user_id uuid NOT NULL REFERENCES users, name text NOT NULL, age int NOT NULL, phone text NOT NULL, area text NOT NULL, roles text[] NOT NULL, skill text, langs text[] NOT NULL, has_farm bool NOT NULL, can_drive bool NOT NULL, days text[] NOT NULL, hours_per_week int NOT NULL, guardian_name text, guardian_phone text, guardian_consent_status text NOT NULL CHECK(guardian_consent_status IN ('not_needed','pending','approved','declined')), consent bool NOT NULL CHECK(consent), status text NOT NULL DEFAULT 'submitted', created_at timestamptz NOT NULL DEFAULT now(), request_id uuid, UNIQUE(user_id,request_id), CHECK(age>=18 OR (guardian_name IS NOT NULL AND guardian_phone IS NOT NULL AND guardian_consent_status<>'not_needed')));
CREATE TABLE youth_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), youth_id uuid NOT NULL REFERENCES youth_applications, type text NOT NULL, producer_id text REFERENCES producers, booking_id uuid REFERENCES bookings, order_id uuid REFERENCES orders, hours numeric NOT NULL CHECK(hours>=0), pay_aed numeric NOT NULL CHECK(pay_aed>=0), rating numeric CHECK(rating BETWEEN 0 AND 5), created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION enforce_youth_consent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM youth_applications WHERE id=NEW.youth_id AND guardian_consent_status IN ('approved','not_needed')) THEN RAISE EXCEPTION 'Youth consent required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER youth_task_consent BEFORE INSERT OR UPDATE ON youth_tasks FOR EACH ROW EXECUTE FUNCTION enforce_youth_consent();
CREATE TABLE qafila_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), date date NOT NULL, area text NOT NULL, chilled bool NOT NULL, courier text, youth_lead_id uuid REFERENCES youth_applications, status text NOT NULL);
CREATE TABLE qafila_run_orders (run_id uuid REFERENCES qafila_runs, order_id uuid REFERENCES orders, PRIMARY KEY(run_id,order_id));
CREATE TABLE points_ledger (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users, delta int NOT NULL CHECK(delta<>0), reason text NOT NULL CHECK(reason IN ('purchase','booking','welcome','redeem','donate','return_ticket')), ref text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,reason,ref));
CREATE TABLE funding_programmes (id text PRIMARY KEY, name_en text NOT NULL, name_ar text NOT NULL, desc_en text NOT NULL, desc_ar text NOT NULL, url text, rules jsonb NOT NULL);
CREATE TABLE otp_challenges (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users, via text NOT NULL, destination text, expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes');
CREATE TABLE telegram_drafts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), producer_id text NOT NULL REFERENCES producers, listing jsonb, status text NOT NULL DEFAULT 'draft', update_id bigint UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE order_readiness (order_id uuid REFERENCES orders, producer_id text REFERENCES producers, PRIMARY KEY(order_id,producer_id));
CREATE TABLE telegram_outbox (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), producer_id text NOT NULL REFERENCES producers, kind text NOT NULL CHECK(kind IN ('order','weekly')), ref text NOT NULL, body jsonb NOT NULL, attempts int NOT NULL DEFAULT 0, sent_at timestamptz, available_at timestamptz NOT NULL DEFAULT now(), UNIQUE(producer_id,kind,ref));
CREATE INDEX orders_owner ON orders(user_id,created_at);
CREATE INDEX bookings_owner ON bookings(user_id);
CREATE INDEX youth_owner ON youth_applications(user_id);
-- Keep the Supabase Data API roles away from the application tables.
DO $$
DECLARE
 api_role text;
 table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['users','profiles','producers','partners','products','experiences','bookings','orders',
    'order_events','youth_applications','youth_tasks','qafila_runs','qafila_run_orders','points_ledger','funding_programmes',
    'otp_challenges','telegram_drafts','order_readiness','telegram_outbox','hala_migrations'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',table_name);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC',table_name);
   FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
     IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
       EXECUTE format('REVOKE ALL ON public.%I FROM %I',table_name,api_role);
     END IF;
   END LOOP;
 END LOOP;
END $$;
