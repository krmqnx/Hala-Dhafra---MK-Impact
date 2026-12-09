CREATE FUNCTION require_youth_consent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE applicant youth_applications%ROWTYPE;
DECLARE applicant_id uuid;
BEGIN
 IF TG_TABLE_NAME = 'youth_tasks' THEN
   applicant_id := NEW.youth_id;
 ELSE
   applicant_id := NEW.youth_lead_id;
 END IF;
 IF applicant_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO applicant FROM youth_applications WHERE id=applicant_id FOR SHARE;
 IF NOT FOUND OR NOT applicant.consent OR
   (applicant.age < 18 AND applicant.guardian_consent_status <> 'approved') THEN
   RAISE EXCEPTION 'Youth consent required' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_consent BEFORE INSERT OR UPDATE ON youth_tasks FOR EACH ROW EXECUTE FUNCTION require_youth_consent();
CREATE TRIGGER run_consent BEFORE INSERT OR UPDATE OF youth_lead_id ON qafila_runs FOR EACH ROW EXECUTE FUNCTION require_youth_consent();
