-- Trevor, 1 Dec 2026: he added a surveyor with "+ Add Surveyor" (a record
-- with no login), the surveyor then registered in the app, and the app made a
-- SECOND record (pending) for the login, so he was stuck on "Approval
-- Pending" while the CRM showed him Active.
--
-- Now, when someone registers in the app with the email of a surveyor the
-- office already added (no login yet, not archived), the login is attached
-- to that record instead of creating a duplicate. Blank fields are filled
-- from what they typed in the app; the office's own details win. The record
-- goes to pending with the profile not yet submitted, so they finish and
-- submit their profile in the app (which emails the office) and the office
-- approves with one click. It is not let straight in, because anyone who
-- registers first with that email would get the account.
--
-- Self-registration with a new email is unchanged. Works with app builds
-- already on phones (RegisterScreen and CompleteProfileScreen insert
-- without asking for the row back, so a skipped insert looks the same).

-- The self-approval guard reverts status/is_active on any non-admin update,
-- which would undo "pending" below. Let the link step (and only it) through.
CREATE OR REPLACE FUNCTION prevent_surveyor_self_approval()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF current_setting('thac.linking_surveyor', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM users u
    WHERE u.id = auth.uid()
      AND u.role IN ('admin', 'user')
      AND u.is_active = true
  ) THEN
    NEW.status := OLD.status;
    NEW.is_active := OLD.is_active;
    NEW.is_paused := OLD.is_paused;
    NEW.hourly_rate := OLD.hourly_rate;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION link_registration_to_existing_surveyor()
RETURNS TRIGGER AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NEW.user_id IS NULL OR NULLIF(trim(NEW.email), '') IS NULL THEN
    RETURN NEW;
  END IF;
  -- Only the person registering may attach their own login.
  IF auth.role() <> 'service_role' AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;
  -- Already has a record for this login: leave it to the normal rules.
  IF EXISTS (SELECT 1 FROM surveyors WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_id FROM surveyors
  WHERE lower(trim(email)) = lower(trim(NEW.email))
    AND user_id IS NULL
    AND status IS DISTINCT FROM 'archived'
  ORDER BY created_at
  LIMIT 1;
  IF v_id IS NULL THEN
    RETURN NEW;   -- no office record: ordinary self-registration
  END IF;

  PERFORM set_config('thac.linking_surveyor', 'on', true);
  UPDATE surveyors s SET
    user_id              = NEW.user_id,
    status               = 'pending',
    is_active            = false,
    profile_submitted_at = NULL,
    full_name            = COALESCE(NULLIF(s.full_name, ''), NEW.full_name),
    phone                = COALESCE(NULLIF(s.phone, ''), NEW.phone),
    home_postcode        = COALESCE(NULLIF(s.home_postcode, ''), NEW.home_postcode),
    pi_policy_number     = COALESCE(NULLIF(s.pi_policy_number, ''), NEW.pi_policy_number),
    pi_expiry_date       = COALESCE(s.pi_expiry_date, NEW.pi_expiry_date),
    pl_policy_number     = COALESCE(NULLIF(s.pl_policy_number, ''), NEW.pl_policy_number),
    pl_expiry_date       = COALESCE(s.pl_expiry_date, NEW.pl_expiry_date),
    dbs_number           = COALESCE(NULLIF(s.dbs_number, ''), NEW.dbs_number),
    dbs_expiry_date      = COALESCE(s.dbs_expiry_date, NEW.dbs_expiry_date),
    qualifications       = COALESCE(NULLIF(s.qualifications, ''), NEW.qualifications)
  WHERE s.id = v_id;
  PERFORM set_config('thac.linking_surveyor', 'off', true);

  RETURN NULL;   -- linked: skip the duplicate insert
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- "aaa_" so it runs before the other BEFORE INSERT triggers (alphabetical).
DROP TRIGGER IF EXISTS aaa_link_registration_to_existing_surveyor ON public.surveyors;
CREATE TRIGGER aaa_link_registration_to_existing_surveyor
  BEFORE INSERT ON public.surveyors
  FOR EACH ROW EXECUTE FUNCTION link_registration_to_existing_surveyor();
