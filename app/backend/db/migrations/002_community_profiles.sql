ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('visitor','family','maker','partner','youth','admin'));

ALTER TABLE youth_applications ADD COLUMN email text;
ALTER TABLE youth_applications ADD COLUMN preferred_contact text CHECK (preferred_contact IN ('email','phone'));
ALTER TABLE youth_applications ADD COLUMN motivation text;

UPDATE products SET image_url='assets/p-samar.webp' WHERE id='samar' AND image_url='assets/p-sidr.webp';
UPDATE products SET image_url='assets/p-rutab.webp' WHERE id='rutab' AND image_url='assets/farm.webp';
