ALTER TABLE youth_applications ADD COLUMN emirates_id_last4 text CHECK (emirates_id_last4 ~ '^[0-9]{4}$');
