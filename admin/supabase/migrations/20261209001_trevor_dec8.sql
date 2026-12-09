-- Trevor's emails of 8 Dec 2026. Run in the SQL editor BEFORE pushing the
-- CRM changes: New job writes jobs.time_minutes for amendments, and the
-- insert fails while the column is missing. Safe to run more than once.

-- ============================================================
-- 1. Amendments are a timed record of office work
--    ("just a record of work done, timed in minutes @ £1.67 per minute";
--    no map, no survey, no data). Minutes worked, written by New job and the
--    job page's Financial edit. The fee itself stays in agreed_amount.
-- ============================================================
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS time_minutes integer;
ALTER TABLE public.jobs DROP CONSTRAINT IF EXISTS jobs_time_minutes_check;
ALTER TABLE public.jobs ADD CONSTRAINT jobs_time_minutes_check CHECK (time_minutes IS NULL OR time_minutes > 0);

-- Amendments already on the map (TH 5100 B went on as an ordinary job) come
-- off it and become office work: Data received stage, no database needed.
-- Only ones no surveyor has claimed or been allocated.
UPDATE public.jobs
SET job_type         = 'amendment',
    dispatch_state   = 'data_received',
    plans_outstanding = false,
    database_plan    = CASE WHEN axi_prepared THEN database_plan ELSE 'na' END,
    axi_prepared_at  = coalesce(axi_prepared_at, now()),
    axi_prepared     = true
WHERE survey_type = 'amendment'
  AND dispatch_state IN ('red', 'waiting_for_plans')
  AND surveyor_id IS NULL
  AND allocated_surveyor_id IS NULL
  AND coalesce(is_archived, false) = false;

-- ============================================================
-- 2. Names in brackets: "Plus Rooms (Plus Rooms)"
--    Imported firms have the firm's name in both the company and the contact
--    name. The CRM now hides the repeat; this tidies the records too.
-- ============================================================
-- Firms and introducers: keep the company name, drop the repeated contact name.
UPDATE public.clients
SET full_name = NULL
WHERE company_name IS NOT NULL AND full_name IS NOT NULL
  AND lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(company_name), '\s+', ' ', 'g'))
  AND client_type IS DISTINCT FROM 'individual';

-- People: keep their name, drop the "company" that just repeats it.
UPDATE public.clients
SET company_name = NULL
WHERE company_name IS NOT NULL AND full_name IS NOT NULL
  AND lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(company_name), '\s+', ' ', 'g'))
  AND client_type = 'individual';

-- New job saved the doubled label as the job's billing name
-- ("X (X)" becomes "X").
UPDATE public.jobs
SET billing_contact_name = left(billing_contact_name, (length(billing_contact_name) - 3) / 2)
WHERE lower(billing_contact_name) ~ '^(.+) \(\1\)$';
