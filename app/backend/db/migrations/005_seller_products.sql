ALTER TABLE products ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN manager_user_id uuid REFERENCES users(id);
CREATE INDEX products_manager_idx ON products(manager_user_id) WHERE manager_user_id IS NOT NULL;
