-- Feedback from testers and judges, sent from the judges page (judges.html).
-- New entries stay hidden until the team approves them (approved = true), so the public page shows only checked feedback.
CREATE TABLE tester_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  role text NOT NULL,
  dhafra_link text NOT NULL,
  tried text[] NOT NULL DEFAULT '{}',
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL,
  media_url text,
  lang text NOT NULL DEFAULT 'en',
  approved boolean NOT NULL DEFAULT false
);
ALTER TABLE tester_feedback ENABLE ROW LEVEL SECURITY;
