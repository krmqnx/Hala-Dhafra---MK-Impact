ALTER TABLE users DROP CONSTRAINT users_via_check;
ALTER TABLE users ADD CONSTRAINT users_via_check CHECK (via IN ('uaepass','phone','email','guest','demo'));
