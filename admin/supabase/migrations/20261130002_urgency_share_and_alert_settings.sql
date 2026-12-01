-- Trevor's answers, 30 Nov 2026. Run BEFORE pushing the CRM pages and
-- Edge Functions that use these.
--
-- 1. Surveyors get a share of the urgency fee ("LETS START WITH 25%").
--    Editable in Settings. Added to the pay worked out when a surveyor claims
--    a job; a figure the office typed by hand (surveyor_pay_override) still wins.
ALTER TABLE public.pricing_settings
  ADD COLUMN IF NOT EXISTS surveyor_urgency_share_pct NUMERIC NOT NULL DEFAULT 25
  CHECK (surveyor_urgency_share_pct >= 0 AND surveyor_urgency_share_pct <= 100);

-- claim_job: as 20261130001 plus the urgency share, and the job's own tree
-- band is used again (see below).
-- Jobs typed into the CRM carry their urgency fee in jobs.urgency_surcharge;
-- website jobs don't, so fall back to the fee for the job's deadline option.
CREATE OR REPLACE FUNCTION claim_job(p_job_id uuid, p_surveyor_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_survey_type TEXT;
  v_enquiry_id UUID;
  v_hourly_rate NUMERIC;
  v_tree_count_band TEXT;
  v_hours_per_band NUMERIC;
  v_hours_on_site NUMERIC;
  v_band_index INT;
  v_survey_hours NUMERIC;
  v_base_pay NUMERIC;
  v_override NUMERIC;
  v_urgency NUMERIC;
  v_deadline_tier TEXT;
  v_share_pct NUMERIC;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM surveyors s
    WHERE s.id = p_surveyor_id AND s.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized to claim jobs as this surveyor';
  END IF;

  IF first_pick_blocks(p_job_id, p_surveyor_id) THEN
    RAISE EXCEPTION 'This job is being offered to a first-pick surveyor first. Try again later.';
  END IF;

  SELECT j.survey_type, j.enquiry_id, s.hourly_rate, j.surveyor_pay_override,
         j.urgency_surcharge, j.deadline_tier, j.tree_count_band
  INTO v_survey_type, v_enquiry_id, v_hourly_rate, v_override, v_urgency, v_deadline_tier, v_tree_count_band
  FROM jobs j
  JOIN surveyors s ON s.id = p_surveyor_id
  WHERE j.id = p_job_id
    AND j.dispatch_state = 'red'
    AND j.surveyor_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job is no longer available or surveyor not found';
  END IF;

  -- The job's own tree band first (set on CRM-entered jobs and editable on
  -- the job page), then the website enquiry's. 20260909003 did this; the
  -- 20261116004 rewrite dropped it, so CRM jobs fell back to flat pay.
  IF v_tree_count_band IS NULL AND v_enquiry_id IS NOT NULL THEN
    SELECT tree_count_band INTO v_tree_count_band
    FROM enquiries WHERE id = v_enquiry_id;
  END IF;

  SELECT hours_per_band, hours_on_site
  INTO v_hours_per_band, v_hours_on_site
  FROM survey_types
  WHERE survey_type = v_survey_type;

  v_band_index := band_index_from_tree_count(v_tree_count_band);
  v_survey_hours := COALESCE(v_hours_per_band * v_band_index, v_hours_on_site, 1);
  v_base_pay := (1 + v_survey_hours) * COALESCE(v_hourly_rate, 0);

  IF v_urgency IS NULL AND v_deadline_tier IS NOT NULL THEN
    SELECT surcharge INTO v_urgency FROM deadline_surcharges WHERE tier = v_deadline_tier;
  END IF;
  SELECT surveyor_urgency_share_pct INTO v_share_pct FROM pricing_settings LIMIT 1;
  v_base_pay := v_base_pay + ROUND(COALESCE(v_urgency, 0) * COALESCE(v_share_pct, 0) / 100, 2);

  UPDATE public.jobs
  SET
    surveyor_id         = p_surveyor_id,
    surveyor_pay_amount = COALESCE(v_override, v_base_pay),
    dispatch_state      = 'orange',
    claimed_at          = now(),
    handed_back_at      = NULL,
    handed_back_note    = NULL
  WHERE id = p_job_id;
END;
$$;

-- 2. Who gets the CRM alert emails, editable in Settings (Trevor: "30 MINUTES
--    FINE"). alert_emails gets every alert. extra_email (Trevor's Gmail) also
--    gets the alerts ticked in extra_alerts: by default the two "accepted"
--    ones (customer accepts a quote, surveyor accepts a job).
--    Admin only: no public read, unlike pricing_settings. Edge Functions read
--    it with the service key and fall back to the built-in address.
CREATE TABLE IF NOT EXISTS public.alert_settings (
  id           INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  alert_emails TEXT NOT NULL DEFAULT 'trevor@heapsarboriculture.co.uk',
  extra_email  TEXT,
  extra_alerts TEXT[] NOT NULL DEFAULT ARRAY['quote_accepted', 'surveyor_claimed'],
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.alert_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.alert_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "alert_settings admin" ON public.alert_settings;
CREATE POLICY "alert_settings admin" ON public.alert_settings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin' AND u.is_active = true))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin' AND u.is_active = true));
