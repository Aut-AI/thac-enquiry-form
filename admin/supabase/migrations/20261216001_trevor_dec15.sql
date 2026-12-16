-- Trevor's requests of 15 Dec 2026. Run before pushing the CRM.

-- 1. Chasing emails (send-chase function): when each was last sent.
ALTER TABLE public.jobs        ADD COLUMN IF NOT EXISTS quote_chased_at    timestamptz;
ALTER TABLE public.jobs        ADD COLUMN IF NOT EXISTS surveyor_chased_at timestamptz;
ALTER TABLE public.quote_links ADD COLUMN IF NOT EXISTS chased_at          timestamptz;

-- 2. Trevor's own services for the New job / Edit job pick lists ("like
-- QuickBooks": remote tree survey, remote tree identification). A job's
-- survey_type is the service's label itself, so every screen, email and
-- app build already shows it as written. Not linked to quoting; the fee and
-- any surveyor pay are typed in. site_visit = false makes it office work
-- (never on the map), like an amendment. Hidden ones stay on old jobs.
CREATE TABLE IF NOT EXISTS public.custom_services (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label       text NOT NULL UNIQUE CHECK (length(btrim(label)) BETWEEN 2 AND 80),
  site_visit  boolean NOT NULL DEFAULT false,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.custom_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "custom_services read" ON public.custom_services;
CREATE POLICY "custom_services read" ON public.custom_services FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "custom_services crm" ON public.custom_services;
CREATE POLICY "custom_services crm" ON public.custom_services FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true));

-- The two Trevor named. Remote = no site visit.
INSERT INTO public.custom_services (label, site_visit) VALUES
  ('Remote tree survey', false),
  ('Remote tree identification', false)
ON CONFLICT (label) DO NOTHING;
