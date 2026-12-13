-- Trevor's emails of 10-11 Dec 2026. Run in the SQL editor BEFORE pushing:
-- the CRM selects jobs.office_seen_at and quote_links.site_address, and
-- pages fail while those columns are missing. Safe to run more than once.

-- ============================================================
-- 1. New jobs from outside stand out until Trevor opens them
--    ("external ones like this (that I haven't done) come through as red").
--    Null = nobody in the office has opened it yet. The CRM's own New job
--    sets it on insert; website, quote-link and report-request jobs don't.
-- ============================================================
-- Everything already on the system counts as seen, so only new arrivals
-- flag. The backfill runs only when the column is first added, so running
-- this file again never clears the flag on genuinely new jobs.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'jobs' AND column_name = 'office_seen_at') THEN
    ALTER TABLE public.jobs ADD COLUMN office_seen_at timestamptz;
    UPDATE public.jobs SET office_seen_at = now();
  END IF;
END $$;

-- ============================================================
-- 2. Quote links: site address ("please can we add a site address to the
--    link / quote")
-- ============================================================
ALTER TABLE public.quote_links ADD COLUMN IF NOT EXISTS site_address text;

-- ============================================================
-- 3. Standard quote wording, one text per survey type, edited in
--    Settings > Quote wording. Shown on the quote link page and in the
--    quote email. Keyed by survey type (planning_stage2, nhbc, ...).
-- ============================================================
ALTER TABLE public.pricing_settings ADD COLUMN IF NOT EXISTS quote_wording jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Trevor's Stage 2 wording (11 Dec). The "price is held until..." line is
-- left out: the quote page writes that itself with the real date.
UPDATE public.pricing_settings
SET quote_wording = quote_wording || jsonb_build_object('planning_stage2', $wording$This is your quote for a Stage 2 tree survey and report.

The Council will need this to show which trees are being retained (and how they are to be protected from harm during work) and which (if any) trees need to be removed (they might want re-planting proposals if this is the case).

This quote includes travelling time; the tree survey (where all trees within your site and any trees in the neighbouring sites will be assessed); and a final report containing an arboricultural impact assessment, arboricultural method statement and tree protection plan (all in accordance with BS 5837). The quote also includes providing informal advice (via e-mail) throughout the process.

When comparing other quotes, please check they include an arboricultural impact assessment, arboricultural method statement and tree protection plan, because some companies charge extra for doing all of these (which we include for a one-off cost).

If, for whatever reason, there is a delay between the tree survey and the need for the final report (maybe where plans are not yet finalised), or if it transpires that development is not possible (and so the tree report is not needed), we will invoice part of the agreed amount after the tree survey and then the remaining part if / when the report is required.

If 2nd or 3rd reports are needed (perhaps for different schemes being applied for at the same time) then there is a £100+VAT charge for each extra report.

Note: We require a digital proposed block plan at the very least. To ensure accuracy, it is also recommended that a topographical survey (topo) be carried out before the tree survey. If a topo is not provided, we will use a Google Earth image overlay to plot the trees as accurately as possible (but this may introduce errors further down the line).

If instructed, please provide the following information in the upcoming webform.

1) Name and address of the person / company who will be responsible for paying the invoice (otherwise, we will assume you / your company are responsible - in the unlikely event of non-payment)

2) The site / property address and access details (and please advise if the trees are freely accessible or if an appointment is needed).

3) When the tree survey data / tree report is needed (to help us prioritise work).

If you wish us to survey your trees and prepare your report, we'll try to visit and return your report within your requested timescales. If you have requested an express service, and if for whatever reason we can't fulfil this, the price will revert to the minimum shown.

If, for whatever reason, the tree report and/or tree protection plan need to be amended (normally due to proposed plans being changed) or planning conditions need to be discharged at a later date, this extra work will be charged at £100+VAT per hour (with a minimum of £25+VAT). We won't be able to provide a quote for this work and will just proceed once requested; we will record the time taken and charge accordingly. Other unforeseen extra work (such as zoom meetings and re-plotting trees due to a topo being provided) will also be charged at this same rate.

Depending on the site conditions, we may need to add a requirement in the report for site monitoring as part of the arboricultural method statement. This is a normal requirement by Councils, but is rarely followed up on. If your Council does require site monitoring, then you / your site manager should be able to provide enough information (via photographs to the Council). If this is not possible, then we can provide this service, which will be charged at £100+VAT per hour (and needs to cover travel, time on site and the time taken to write a short report).

Payment will be due 30 days after the invoice date; small (reasonable) charges will be added if there is a need to chase payment after 30 days.

Although we will do our best to ensure your proposals are considered acceptable, payment will be due - irrespective of whether planning permission is granted or not.

Your acceptance of this quote assumes you have read through our terms and conditions.

We look forward to hearing from you soon.$wording$)
WHERE NOT (quote_wording ? 'planning_stage2');

-- ============================================================
-- 4. The public quote link page gets the site address and its survey
--    type's wording in the one call it already makes.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_quote_link(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE q quote_links%ROWTYPE;
        w text;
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
  SELECT quote_wording ->> q.survey_type INTO w FROM pricing_settings LIMIT 1;
  RETURN jsonb_build_object(
    'status', 'ok',
    'id', q.id,
    'survey_type', q.survey_type,
    'tree_count_band', q.tree_count_band,
    'decay_tree_count', q.decay_tree_count,
    'decay_option', q.decay_option,
    'site_postcode', q.site_postcode,
    'site_address', q.site_address,
    'customer_name', q.customer_name,
    'customer_email', q.customer_email,
    'customer_company', q.customer_company,
    'note', q.note,
    'wording', w,
    'prices', q.prices,
    'fixed_price', q.price_override IS NOT NULL,
    'expires_at', q.expires_at,
    'submitted', q.submitted_at IS NOT NULL
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_quote_link(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quote_link(uuid) TO anon, authenticated;
