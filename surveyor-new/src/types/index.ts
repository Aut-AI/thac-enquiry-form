export type DispatchState =
  | 'pending_approval' | 'waiting_for_plans'
  | 'red' | 'orange' | 'yellow' | 'data_received' | 'awaiting_client'
  | 'green' | 'archived';

export type UrgencyState = 'red' | 'orange' | 'yellow' | 'grey' | 'green';

export interface Surveyor {
  id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  home_postcode: string | null;
  home_lat: number | null;
  home_lng: number | null;
  radius_miles: number;
  hourly_rate: number | null;
  is_active: boolean;
  status: string;
  pi_policy_number: string | null;
  pi_expiry_date: string | null;
  pi_certificate_path: string | null;
  pl_policy_number: string | null;
  pl_expiry_date: string | null;
  pl_certificate_path: string | null;
  dbs_number: string | null;
  dbs_expiry_date: string | null;
  dbs_certificate_path: string | null;
  pi_cover_amount: number | null;
  pl_cover_amount: number | null;
  qualifications: string | null;
  expo_push_token?: string | null;
  profile_submitted_at: string | null;
}

export interface Job {
  // CRM-entered jobs keep site/contact here (no enquiry); allocation fields
  // from the 16 Nov two-stage allocation.
  site_street?: string | null;
  site_city?: string | null;
  end_client_name?: string | null;
  end_client_phone?: string | null;
  end_client_email?: string | null;
  parking_details?: string | null;
  allocated_surveyor_id?: string | null;
  allocation_rejected_at?: string | null;
  allocated_at?: string | null;
  allocation_timeout_hours?: number | null;
  id: string;
  reference: string | null;
  survey_type: string;
  site_postcode: string | null;
  site_lat: number | null;
  site_lng: number | null;
  parking_lat: number | null;
  parking_lng: number | null;
  urgency_state: UrgencyState;
  dispatch_state: DispatchState;
  sla_deadline: string | null;
  surveyor_id: string | null;
  surveyor_pay_amount: number | null;
  tree_count_band: string | null;
  not_before?: string | null;        // hidden from surveyors until shortly before (Trevor, 2 Dec 2026)
  decay_tree_count?: number | null;  // decay detection jobs
  decay_option?: string | null;      // testing | readings | report
  survey_date: string | null;
  survey_date_confirmed: boolean;
  site_access_notes: string | null;
  site_location_tag: string | null;
  doc_block_plan_url: string | null;
  doc_topo_survey_url: string | null;
  doc_other_urls: string | null;
  field_data_uploaded: boolean;
  surveyor_notes: string | null;
  claimed_at: string | null;
  internal_notes: string | null;
}

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  PendingApproval: undefined;
  SubmitProfile: undefined;
  CompleteProfile: undefined;
  Main: undefined;
  JobDetail: { jobId: string };
  CoverageArea: undefined;
  Insurance: undefined;
  Availability: undefined;
};

export type BottomTabParamList = {
  Map: undefined;
  Jobs: undefined;
  Profile: undefined;
};
