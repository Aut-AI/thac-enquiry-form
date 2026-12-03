-- Trevor's notes of 1-2 Dec 2026 and the approved P1-P3 work (8 hours).
-- Run this BEFORE pushing: the CRM pages, the public form, the Edge
-- Functions and the next app build all read the new columns.
-- Safe to run twice.

-- ============================================================
-- 1. New columns
-- ============================================================

-- Jobs
--   not_before            Can't be done before this date (budgets etc.). Hidden
--                         from surveyors until not_before_reveal_days before it.
--   requested_survey_date The date the client asked for.
--   po_number             The client's purchase order number for this job.
--   decay_tree_count / decay_option  Decay detection jobs (see 4).
--   quote_link_id         The quote link the customer came in through (see 5).
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS not_before date;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS requested_survey_date date;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS po_number text;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS decay_tree_count int CHECK (decay_tree_count IS NULL OR decay_tree_count > 0);
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS decay_option text CHECK (decay_option IS NULL OR decay_option IN ('testing', 'readings', 'report'));
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS quote_link_id uuid;

ALTER TABLE public.enquiries ADD COLUMN IF NOT EXISTS decay_tree_count int CHECK (decay_tree_count IS NULL OR decay_tree_count > 0);
ALTER TABLE public.enquiries ADD COLUMN IF NOT EXISTS decay_option text CHECK (decay_option IS NULL OR decay_option IN ('testing', 'readings', 'report'));
ALTER TABLE public.enquiries ADD COLUMN IF NOT EXISTS quote_link_id uuid;

-- Clients: where their invoices go (Plus Rooms, Trinity) and a standing PO.
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS invoice_email text;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS po_number text;

-- Surveyors who do decay detection (only Trevor for now; tick on their page).
ALTER TABLE public.surveyors ADD COLUMN IF NOT EXISTS does_decay_detection boolean NOT NULL DEFAULT false;

-- Settings (pricing_settings is publicly readable; these aren't secret)
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS not_before_reveal_days int NOT NULL DEFAULT 14
  CHECK (not_before_reveal_days >= 0);
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS decay_first_tree numeric NOT NULL DEFAULT 100;
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS decay_extra_tree numeric NOT NULL DEFAULT 50;
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS decay_readings_per_tree numeric NOT NULL DEFAULT 50;
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS decay_report_first numeric NOT NULL DEFAULT 200;
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS decay_report_extra numeric NOT NULL DEFAULT 50;
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS quote_valid_months int NOT NULL DEFAULT 12
  CHECK (quote_valid_months > 0);

-- ============================================================
-- 2. Database options (Trevor, 2 Dec 2026):
--    To do / N/A / Done with JPEG / Done with JPEG and DXF.
--    'digital' (built from the digital plan) becomes 'jpeg_dxf';
--    'jpeg' keeps its value and now counts as done.
-- ============================================================
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.jobs'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%database_plan%'
  LOOP
    EXECUTE format('ALTER TABLE public.jobs DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
UPDATE public.jobs SET database_plan = 'jpeg_dxf' WHERE database_plan = 'digital';
ALTER TABLE public.jobs ADD CONSTRAINT jobs_database_plan_check
  CHECK (database_plan IS NULL OR database_plan IN ('na', 'jpeg', 'jpeg_dxf'));

-- ============================================================
-- 3. Survey type row for decay detection: only used for surveyor pay
--    (claim_job). Customers are priced from the decay settings above.
-- ============================================================
INSERT INTO public.survey_types (survey_type, label, hours_on_site, hours_per_band, report_hours)
VALUES ('decay_detection', 'Decay detection', 1, 1, 0)
ON CONFLICT (survey_type) DO NOTHING;

-- ============================================================
-- 4. Who can see a red job: first_pick_blocks() is called by the surveyor
--    RLS policies and by claim_job, so extending it covers both.
--    New: decay detection jobs only for surveyors who do it, and "not
--    before" jobs hidden until not_before_reveal_days before the date.
--    A job allocated to a surveyor is always visible to them.
-- ============================================================
CREATE OR REPLACE FUNCTION first_pick_blocks(p_job_id uuid, p_surveyor_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE
  v_hours NUMERIC;
  v_reveal INT;
  j RECORD;
BEGIN
  SELECT dispatch_state, deadline_tier, red_at, site_lat, site_lng,
         surveyor_id, allocated_surveyor_id, allocated_at,
         allocation_rejected_at, allocation_timeout_hours,
         survey_type, not_before
    INTO j FROM jobs WHERE id = p_job_id;
  IF NOT FOUND OR j.dispatch_state <> 'red' THEN RETURN false; END IF;

  -- Allocated and still live: only the allocated surveyor sees it.
  IF j.allocated_surveyor_id IS NOT NULL
     AND j.surveyor_id IS NULL
     AND j.allocation_rejected_at IS NULL
     AND j.allocated_at IS NOT NULL
     AND j.allocated_at + make_interval(hours => COALESCE(j.allocation_timeout_hours, 48)) > now() THEN
    RETURN j.allocated_surveyor_id <> p_surveyor_id;
  END IF;

  -- Decay detection: only surveyors with the tick (Trevor, 30 Nov 2026).
  IF j.survey_type = 'decay_detection'
     AND NOT EXISTS (SELECT 1 FROM surveyors WHERE id = p_surveyor_id AND does_decay_detection) THEN
    RETURN true;
  END IF;

  -- Not before: hidden until N days before (Trevor, 1 Dec 2026: option a).
  SELECT COALESCE(first_pick_hours, 0), COALESCE(not_before_reveal_days, 14)
    INTO v_hours, v_reveal FROM pricing_settings LIMIT 1;
  IF j.not_before IS NOT NULL AND j.not_before - COALESCE(v_reveal, 14) > current_date THEN
    RETURN true;
  END IF;

  -- First pick window.
  IF COALESCE(v_hours, 0) <= 0 THEN RETURN false; END IF;
  IF j.deadline_tier = '1day' THEN RETURN false; END IF;
  IF j.red_at IS NULL OR j.red_at + make_interval(secs => v_hours * 3600) <= now() THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM surveyors WHERE id = p_surveyor_id AND first_pick = true) THEN RETURN false; END IF;

  RETURN EXISTS (
    SELECT 1 FROM surveyors fp
    WHERE fp.first_pick = true AND fp.is_active = true AND fp.is_paused = false
      AND j.site_lat IS NOT NULL AND j.site_lng IS NOT NULL
      AND fp.home_lat IS NOT NULL AND fp.home_lng IS NOT NULL
      AND (earth_distance(
             ll_to_earth(fp.home_lat::double precision, fp.home_lng::double precision),
             ll_to_earth(j.site_lat::double precision, j.site_lng::double precision)
           ) / 1609.34) <= fp.radius_miles::double precision
  );
END;
$$;

-- ============================================================
-- 5. claim_job: as 20261130002, plus an admin may accept an allocated job
--    on the surveyor's behalf (job page: Stage -> Allocated, when the
--    surveyor can't accept in the app). Pay is worked out the same way.
-- ============================================================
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
  v_is_admin BOOLEAN;
BEGIN
  v_is_admin := EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin' AND u.is_active = true);

  IF NOT v_is_admin AND NOT EXISTS (
    SELECT 1 FROM surveyors s
    WHERE s.id = p_surveyor_id AND s.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized to claim jobs as this surveyor';
  END IF;

  IF NOT v_is_admin AND first_pick_blocks(p_job_id, p_surveyor_id) THEN
    RAISE EXCEPTION 'This job is not available to you yet.';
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

-- ============================================================
-- 6. Merge two surveyor records for the same person (two surveyors had one
--    record per email). Called by the manage-surveyor-login Edge Function.
--    Everything pointing at p_from moves to p_into, blank details on p_into
--    are filled from p_from, then p_from is deleted. If only p_from had a
--    login, p_into takes it over. If both had one, p_from's login id is
--    returned so the function can remove it.
-- ============================================================
CREATE OR REPLACE FUNCTION public.merge_surveyors(p_from uuid, p_into uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f surveyors%ROWTYPE;
  t surveyors%ROWTYPE;
  fk RECORD;
  v_orphan uuid := NULL;
BEGIN
  IF auth.role() <> 'service_role' AND NOT EXISTS (
    SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin' AND u.is_active
  ) THEN
    RAISE EXCEPTION 'Only admins can merge surveyors';
  END IF;
  IF p_from = p_into THEN RAISE EXCEPTION 'Pick two different records'; END IF;
  SELECT * INTO f FROM surveyors WHERE id = p_from;
  IF NOT FOUND THEN RAISE EXCEPTION 'Record to merge in not found'; END IF;
  SELECT * INTO t FROM surveyors WHERE id = p_into;
  IF NOT FOUND THEN RAISE EXCEPTION 'Record to keep not found'; END IF;

  UPDATE jobs SET surveyor_id = p_into WHERE surveyor_id = p_from;
  UPDATE jobs SET allocated_surveyor_id = p_into WHERE allocated_surveyor_id = p_from;

  -- Every other table pointing at surveyors. Where p_into already has the
  -- same row (unique clash, e.g. a coverage outcode), p_from's copy goes.
  FOR fk IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.surveyors'::regclass
      AND NOT (c.conrelid = 'public.jobs'::regclass AND a.attname IN ('surveyor_id', 'allocated_surveyor_id'))
  LOOP
    BEGIN
      EXECUTE format('UPDATE %s SET %I = $1 WHERE %I = $2', fk.tbl, fk.col, fk.col) USING p_into, p_from;
    EXCEPTION WHEN unique_violation THEN
      EXECUTE format('DELETE FROM %s WHERE %I = $1', fk.tbl, fk.col) USING p_from;
    END;
  END LOOP;

  IF t.user_id IS NOT NULL AND f.user_id IS NOT NULL AND f.user_id <> t.user_id THEN
    v_orphan := f.user_id;
  END IF;

  -- Delete first, so unique values (login, email) can move across.
  DELETE FROM surveyors WHERE id = p_from;

  UPDATE surveyors s SET
    user_id              = COALESCE(t.user_id, f.user_id),
    full_name            = COALESCE(NULLIF(t.full_name, ''), f.full_name),
    email                = COALESCE(NULLIF(t.email, ''), f.email),
    phone                = COALESCE(NULLIF(t.phone, ''), f.phone),
    home_postcode        = COALESCE(NULLIF(t.home_postcode, ''), f.home_postcode),
    home_lat             = COALESCE(t.home_lat, f.home_lat),
    home_lng             = COALESCE(t.home_lng, f.home_lng),
    radius_miles         = COALESCE(t.radius_miles, f.radius_miles),
    hourly_rate          = COALESCE(t.hourly_rate, f.hourly_rate),
    pi_policy_number     = COALESCE(NULLIF(t.pi_policy_number, ''), f.pi_policy_number),
    pi_expiry_date       = COALESCE(t.pi_expiry_date, f.pi_expiry_date),
    pi_certificate_path  = COALESCE(t.pi_certificate_path, f.pi_certificate_path),
    pi_cover_amount      = COALESCE(t.pi_cover_amount, f.pi_cover_amount),
    pl_policy_number     = COALESCE(NULLIF(t.pl_policy_number, ''), f.pl_policy_number),
    pl_expiry_date       = COALESCE(t.pl_expiry_date, f.pl_expiry_date),
    pl_certificate_path  = COALESCE(t.pl_certificate_path, f.pl_certificate_path),
    pl_cover_amount      = COALESCE(t.pl_cover_amount, f.pl_cover_amount),
    dbs_number           = COALESCE(NULLIF(t.dbs_number, ''), f.dbs_number),
    dbs_expiry_date      = COALESCE(t.dbs_expiry_date, f.dbs_expiry_date),
    dbs_certificate_path = COALESCE(t.dbs_certificate_path, f.dbs_certificate_path),
    qualifications       = COALESCE(NULLIF(t.qualifications, ''), f.qualifications),
    notes                = NULLIF(concat_ws(E'\n', NULLIF(t.notes, ''), NULLIF(f.notes, '')), ''),
    profile_submitted_at = COALESCE(t.profile_submitted_at, f.profile_submitted_at),
    first_pick           = t.first_pick OR f.first_pick,
    does_decay_detection = t.does_decay_detection OR f.does_decay_detection,
    status               = CASE WHEN 'active' IN (t.status, f.status) THEN 'active' ELSE t.status END,
    is_active            = t.is_active OR f.is_active OR 'active' IN (t.status, f.status)
  WHERE s.id = p_into;

  RETURN v_orphan;
END;
$$;
REVOKE ALL ON FUNCTION public.merge_surveyors(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_surveyors(uuid, uuid) TO authenticated, service_role;

-- ============================================================
-- 7. Quote links (Trevor, 28-30 Nov 2026). Trevor picks the survey type,
--    tree count and postcode in the CRM; the customer gets a link that opens
--    the quote form at the urgency step, can change the tree count, fills in
--    their details and submits as a normal enquiry. Prices are fixed when
--    the link is made ("they should still pay the original price") and the
--    link lasts quote_valid_months (12).
--    prices: what the customer sees, travel already included, e.g.
--      survey: {"bands": {"1-20": 650, ...}, "surcharges": {"15days": 0, ...}, "unavailable": []}
--      decay:  {"decay": {"testing": [t1..t30], "readings": [...], "report": [...]}, "surcharges": {...}}
--    travel_cost is kept for the office only and never sent to the customer.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.quote_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid,
  survey_type      text NOT NULL,
  tree_count_band  text,
  decay_tree_count int,
  decay_option     text CHECK (decay_option IS NULL OR decay_option IN ('testing', 'readings', 'report')),
  site_postcode    text NOT NULL,
  customer_name    text,
  customer_email   text,
  customer_company text,
  note             text,
  prices           jsonb NOT NULL,
  travel_cost      numeric,
  price_override   numeric,
  expires_at       timestamptz NOT NULL,
  sent_at          timestamptz,
  sent_to          text,
  opened_at        timestamptz,
  enquiry_id       uuid REFERENCES public.enquiries(id) ON DELETE SET NULL,
  submitted_at     timestamptz,
  cancelled_at     timestamptz
);
CREATE INDEX IF NOT EXISTS quote_links_created_at_idx ON public.quote_links (created_at DESC);

ALTER TABLE public.quote_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "quote_links crm" ON public.quote_links;
CREATE POLICY "quote_links crm" ON public.quote_links FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true))
  WITH CHECK (EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin', 'user') AND u.is_active = true));

-- What the public form reads for ?quote=<id>. Never returns travel_cost.
-- Marks the link opened the first time.
CREATE OR REPLACE FUNCTION public.get_quote_link(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q quote_links%ROWTYPE;
BEGIN
  SELECT * INTO q FROM quote_links WHERE id = p_id;
  IF NOT FOUND OR q.cancelled_at IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;
  IF q.expires_at < now() THEN
    RETURN jsonb_build_object('status', 'expired', 'expires_at', q.expires_at);
  END IF;
  IF q.opened_at IS NULL THEN
    UPDATE quote_links SET opened_at = now() WHERE id = p_id;
  END IF;
  RETURN jsonb_build_object(
    'status', 'ok',
    'id', q.id,
    'survey_type', q.survey_type,
    'tree_count_band', q.tree_count_band,
    'decay_tree_count', q.decay_tree_count,
    'decay_option', q.decay_option,
    'site_postcode', q.site_postcode,
    'customer_name', q.customer_name,
    'customer_email', q.customer_email,
    'customer_company', q.customer_company,
    'note', q.note,
    'prices', q.prices,
    'fixed_price', q.price_override IS NOT NULL,
    'expires_at', q.expires_at,
    'submitted', q.submitted_at IS NOT NULL
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_quote_link(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quote_link(uuid) TO anon, authenticated;
