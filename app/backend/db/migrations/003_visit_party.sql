ALTER TABLE profiles ADD COLUMN adults integer CHECK (adults BETWEEN 1 AND 24);
ALTER TABLE profiles ADD COLUMN children integer CHECK (children BETWEEN 0 AND 24);
