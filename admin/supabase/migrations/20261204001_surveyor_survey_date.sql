-- Surveyors set the survey date in the app (Trevor, 4 Dec 2026: "is there no
-- way, from the surveyors app, that you can fill in the survey date?").
-- Same guard as 20261019001_job_process.sql, plus: on their own Allocated job
-- a surveyor may write survey_date and survey_date_confirmed. Needs app 1.0.11.
-- Safe to run twice.

CREATE OR REPLACE FUNCTION public.guard_surveyor_job_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid;
  v_allowed jsonb;
  v_now text := to_jsonb(now())#>>'{}';
BEGIN
  -- Only direct API calls by signed-in non-admins (not service role, not SECURITY DEFINER RPCs)
  IF current_user <> 'authenticated' THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM users u WHERE u.id = auth.uid() AND u.role IN ('admin','user') AND u.is_active) THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_me FROM surveyors WHERE user_id = auth.uid();

  v_allowed := jsonb_build_object('updated_at', NEW.updated_at);
  IF OLD.surveyor_id = v_me THEN
    v_allowed := v_allowed || jsonb_build_object('surveyor_notes', NEW.surveyor_notes);

    -- Survey date agreed with the client (app 1.0.11), until Survey Done
    IF OLD.dispatch_state = 'orange' THEN
      v_allowed := v_allowed || jsonb_build_object(
        'survey_date',           NEW.survey_date,
        'survey_date_confirmed', NEW.survey_date_confirmed);
    END IF;

    IF OLD.dispatch_state = 'orange' AND NEW.dispatch_state = 'yellow' THEN
      IF NEW.field_data_uploaded THEN
        -- Old app: survey done and data sent in one tap
        v_allowed := v_allowed || jsonb_build_object(
          'dispatch_state',         'data_received',
          'survey_done_at',         coalesce(to_jsonb(NEW.field_data_uploaded_at)#>>'{}', v_now),
          'field_data_uploaded',    true,
          'field_data_uploaded_at', coalesce(to_jsonb(NEW.field_data_uploaded_at)#>>'{}', v_now));
      ELSE
        -- Survey Done
        v_allowed := v_allowed || jsonb_build_object(
          'dispatch_state', 'yellow',
          'survey_done_at', coalesce(to_jsonb(NEW.survey_done_at)#>>'{}', v_now));
      END IF;
    END IF;

    IF OLD.dispatch_state = 'yellow' AND NEW.dispatch_state = 'data_received' THEN
      -- Data Sent (fires notify-field-data-uploaded via field_data_uploaded)
      v_allowed := v_allowed || jsonb_build_object(
        'dispatch_state',         'data_received',
        'field_data_uploaded',    true,
        'field_data_uploaded_at', coalesce(to_jsonb(NEW.field_data_uploaded_at)#>>'{}', v_now));
    END IF;
  END IF;
  IF OLD.allocated_surveyor_id = v_me AND NEW.allocated_surveyor_id IS NULL THEN
    v_allowed := v_allowed || jsonb_build_object(
      'allocated_surveyor_id',  NULL,
      'allocation_rejected_at', NEW.allocation_rejected_at);
  END IF;

  NEW := jsonb_populate_record(OLD, v_allowed);
  RETURN NEW;
END;
$$;
