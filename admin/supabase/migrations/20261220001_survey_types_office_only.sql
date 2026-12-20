-- Only office logins (users table, role admin/user, active) may change
-- survey_types. The original policy (001_create_survey_types.sql) let ANY
-- authenticated login update it, which includes surveyor app logins. That
-- table holds hours_on_site / hours_per_band / report_hours, which drive
-- surveyor pay in claim_job, so a surveyor could raise their own pay.
-- Settings > Quote prices (admin/settings.html) is the only writer; reads stay
-- public (the quote form and the app read it). Same check as custom_services.
-- Safe to run more than once.

DROP POLICY IF EXISTS "Allow authenticated update" ON public.survey_types;
DROP POLICY IF EXISTS "survey_types crm update" ON public.survey_types;

CREATE POLICY "survey_types crm update" ON public.survey_types
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true));

-- Check: expect "Allow public read" (SELECT) and "survey_types crm update"
-- (UPDATE) only. Any other INSERT/UPDATE/DELETE policy listed here was added
-- outside the repo and should be reviewed.
SELECT policyname, cmd, roles, qual
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'survey_types'
ORDER BY cmd, policyname;
