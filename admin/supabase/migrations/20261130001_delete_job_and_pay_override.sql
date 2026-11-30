-- Trevor's replies, 29 Nov 2026. Run BEFORE pushing the CRM pages that use these.
--
-- 1. Surveyor pay set by hand (New job / Edit). claim_job used to overwrite
--    surveyor_pay_amount with rate x hours on every claim; now a hand-set
--    figure in surveyor_pay_override wins.
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS surveyor_pay_override NUMERIC;

-- claim_job: unchanged from 20261116004 except the pay line.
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

  SELECT j.survey_type, j.enquiry_id, s.hourly_rate, j.surveyor_pay_override
  INTO v_survey_type, v_enquiry_id, v_hourly_rate, v_override
  FROM jobs j
  JOIN surveyors s ON s.id = p_surveyor_id
  WHERE j.id = p_job_id
    AND j.dispatch_state = 'red'
    AND j.surveyor_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job is no longer available or surveyor not found';
  END IF;

  IF v_enquiry_id IS NOT NULL THEN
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

-- 2. Delete a job completely (Trevor: "an easy way to delete jobs entirely,
--    i.e. when I'm testing"). Admin only. Removes rows that would block the
--    delete (found from the foreign keys, like wipe-jobs-keep-clients.sql),
--    then the job, then its enquiry if no other job uses it. Customers are kept.
CREATE OR REPLACE FUNCTION public.delete_job(p_job_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE fk RECORD; v_enq uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role = 'admin' AND u.is_active) THEN
    RAISE EXCEPTION 'Only admins can delete jobs';
  END IF;
  SELECT enquiry_id INTO v_enq FROM jobs WHERE id = p_job_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job not found'; END IF;

  -- Child jobs (stage 2 etc.) lose their parent link rather than being deleted.
  UPDATE jobs SET parent_job_id = NULL WHERE parent_job_id = p_job_id;

  FOR fk IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.confrelid = 'public.jobs'::regclass
      AND c.conrelid <> 'public.jobs'::regclass AND c.confdeltype IN ('a', 'r')
  LOOP
    EXECUTE format('DELETE FROM %s WHERE %I = $1', fk.tbl, fk.col) USING p_job_id;
  END LOOP;
  DELETE FROM jobs WHERE id = p_job_id;

  IF v_enq IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jobs WHERE enquiry_id = v_enq) THEN
    FOR fk IN
      SELECT c.conrelid::regclass AS tbl, a.attname AS col
      FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND c.confrelid = 'public.enquiries'::regclass
        AND c.conrelid <> 'public.enquiries'::regclass AND c.confdeltype IN ('a', 'r')
    LOOP
      EXECUTE format('DELETE FROM %s WHERE %I = $1', fk.tbl, fk.col) USING v_enq;
    END LOOP;
    DELETE FROM enquiries WHERE id = v_enq;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.delete_job(uuid) TO authenticated;
