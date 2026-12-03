import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { supabase } from '../lib/supabase';
import { fetchServiceOutcodes, extractOutcode } from '../lib/outcode';
import { Job, RootStackParamList } from '../types';
import { loadPayContext, payFor, PayContext } from '../lib/pay';
import StatusDot from '../components/StatusDot';
import { Ionicons } from '@expo/vector-icons';

const URGENCY_COLORS: Record<string, string> = {
  red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', grey: '#9ca3af',
};

const SURVEY_LABELS: Record<string, string> = {
  bs5837: 'BS5837 Tree Survey', vta: 'VTA', bc: 'BS5837 Stage 2',
  subs: 'Subsidence', mortgage: 'Mortgage', amendment: 'Amendment', other: 'Other',
  // enquiry-form keys
  planning_stage1: 'Planning — Stage 1 (BS5837)',
  planning_stage2: 'Planning — Stage 2 (AIA/AMS/TPP)',
  health_safety: 'Tree Condition / Risk Survey',
  insurer_mortgage: 'Insurer / Mortgage Lender',
  subsidence: 'Building Damage / Subsidence',
  nhbc: 'Foundation Depths (NHBC)',
  site_visit: 'Site Visit & Advice',
  resistograph: 'Resistograph Testing',
  decay_detection: 'Decay Detection (Resistograph)',
  bs_survey: 'BS Survey',
  supervision: 'Site Supervision',
  lscp: 'Landscaping Plans',
  tpo: 'TPO Application',
};

type Filter = 'available' | 'mine';

// What the surveyor does next on each of their jobs (Trevor's process, 19 Oct 2026)
const MINE_NEXT_STEP: Record<string, string> = {
  waiting_for_plans: 'Waiting for plans from the client',
  orange: 'Next: visit site, then tap Survey Done',
  yellow: 'Survey done. Next: put the data in SharePoint, tap Data Sent',
};

export default function JobListScreen() {
  const [jobs,      setJobs]      = useState<Job[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [filter,    setFilter]    = useState<Filter>('available');
  const [surveyorId, setSurveyorId] = useState<string | null>(null);
  const [payCtx, setPayCtx] = useState<PayContext | null>(null);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useFocusEffect(useCallback(() => {
    loadSurveyorAndJobs();
  }, [filter]));

  async function loadSurveyorAndJobs() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: surveyorData } = await supabase
      .from('surveyors')
      .select('id')
      .eq('user_id', user.id)
      .single();

    const sid = surveyorData?.id || null;
    setSurveyorId(sid);
    setPayCtx(await loadPayContext(sid));

    const FIELDS = 'id,reference,survey_type,site_postcode,urgency_state,dispatch_state,sla_deadline,surveyor_pay_amount,claimed_at,tree_count_band,urgency_surcharge,deadline_tier,allocated_surveyor_id,allocation_rejected_at,surveyor_id,not_before,enquiries(tree_count_band)';
    let query = supabase
      .from('jobs')
      .select(FIELDS)
      .order('sla_deadline', { ascending: true });

    if (filter === 'available') {
      query = query.eq('dispatch_state', 'red');
    } else if (sid) {
      // My Jobs = jobs I have accepted, plus jobs the office has allocated to me
      // that I still need to accept. Allocated jobs used to show only under
      // Available, and only inside my coverage area (Trevor, 2 Dec 2026).
      query = query
        .or(`surveyor_id.eq.${sid},and(allocated_surveyor_id.eq.${sid},surveyor_id.is.null,allocation_rejected_at.is.null)`)
        .in('dispatch_state', ['waiting_for_plans', 'red', 'orange', 'yellow']);
    }

    const { data, error } = await query;
    if (error) {
      Alert.alert('Error', error.message);
      setJobs([]);
    } else {
      let filtered = data || [];

      // For available tab, filter by surveyor's coverage area
      if (filter === 'available' && sid) {
        const serviceOutcodes = await fetchServiceOutcodes(sid);
        filtered = filtered.filter((job: any) => {
          // A job allocated to me is always listed (even outside my area).
          if (job.allocated_surveyor_id === sid && !job.allocation_rejected_at) return true;
          const jobOutcode = extractOutcode(job.site_postcode);
          return serviceOutcodes.has(jobOutcode);
        });
      }

      setJobs(filtered as any);
    }
    setLoading(false);
  }

  function renderJob({ item: job }: { item: Job }) {
    const urgencyColor = URGENCY_COLORS[job.urgency_state] || '#9ca3af';
    const daysLeft = job.sla_deadline
      ? Math.ceil((new Date(job.sla_deadline).getTime() - Date.now()) / 86400000)
      : null;

    const band = ((job as any).tree_count_band || (job as any).enquiries?.tree_count_band) as string | undefined;
    const pay = payCtx ? payFor(job, band, payCtx) : (job.surveyor_pay_amount ?? null);

    return (
      <TouchableOpacity style={s.card} onPress={() => nav.navigate('JobDetail', { jobId: job.id })}>
        <View style={[s.urgencyBar, { backgroundColor: urgencyColor }]} />
        <View style={s.cardBody}>
          <View style={s.cardHeader}>
            <Text style={s.ref}>{job.reference || 'No ref'}</Text>
            {pay != null ? <Text style={s.pay}>£{pay.toFixed(0)}</Text> : null}
          </View>
          <Text style={s.type}>{SURVEY_LABELS[job.survey_type] || job.survey_type}{band ? ` · ${band} trees` : ''}</Text>
          <Text style={s.postcode}>{job.site_postcode || '—'}</Text>
          {(job as any).allocated_surveyor_id === surveyorId && !(job as any).surveyor_id && !(job as any).allocation_rejected_at ? (
            <Text style={[s.nextStep, { color: '#b45309', fontWeight: '700' }]}>Allocated to you: open it to accept or decline</Text>
          ) : filter === 'mine' && MINE_NEXT_STEP[job.dispatch_state] ? (
            <Text style={s.nextStep}>{MINE_NEXT_STEP[job.dispatch_state]}</Text>
          ) : null}
          {(job as any).not_before ? (
            <Text style={[s.nextStep, { color: '#b91c1c' }]}>Not before {new Date((job as any).not_before).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
          ) : null}
          {daysLeft !== null && (
            <Text style={[s.sla, { color: daysLeft < 2 ? '#dc2626' : daysLeft < 4 ? '#ea580c' : '#6b7280' }]}>
              {daysLeft <= 0 ? <><Ionicons name="warning-outline" size={13} color="#dc2626" /> Overdue</> : `${daysLeft}d remaining`}
            </Text>
          )}
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={s.container}>
      <View style={s.tabs}>
        {(['available', 'mine'] as Filter[]).map(f => (
          <TouchableOpacity key={f} style={[s.tab, filter === f && s.tabActive]} onPress={() => setFilter(f)}>
            <Text style={[s.tabText, filter === f && s.tabTextActive]}>
              {f === 'available' ? <><StatusDot color="red" size={11} /> Available</> : <><StatusDot color="green" size={11} /> My Jobs</>}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading
        ? <View style={s.center}><ActivityIndicator size="large" color="#1a3c2e" /></View>
        : <FlatList
            data={jobs}
            keyExtractor={j => j.id}
            renderItem={renderJob}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={loadSurveyorAndJobs} />}
            ListEmptyComponent={
              <View style={s.empty}>
                <Ionicons name={filter === 'available' ? 'checkmark-circle-outline' : 'clipboard-outline'} size={44} color="#9ca3af" style={{ marginBottom: 12 }} />
                <Text style={s.emptyText}>
                  {filter === 'available' ? 'No available jobs right now' : 'No active jobs assigned to you'}
                </Text>
              </View>
            }
          />}
    </View>
  );
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#f5f5f5' },
  tabs:         { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  tab:          { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabActive:    { borderBottomWidth: 2, borderBottomColor: '#1a3c2e' },
  tabText:      { fontSize: 14, color: '#6b7280', fontWeight: '500' },
  tabTextActive:{ color: '#1a3c2e', fontWeight: '700' },
  card:         { backgroundColor: '#fff', borderRadius: 12, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', elevation: 2 },
  urgencyBar:   { width: 4, alignSelf: 'stretch' },
  cardBody:     { flex: 1, padding: 14 },
  cardHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  ref:          { fontSize: 15, fontWeight: '700', color: '#1a3c2e' },
  pay:          { fontSize: 14, fontWeight: '700', color: '#16a34a' },
  type:         { fontSize: 13, color: '#374151', marginBottom: 2 },
  postcode:     { fontSize: 12, color: '#6b7280' },
  nextStep:     { fontSize: 12, color: '#1a3c2e', fontWeight: '600', marginTop: 3 },
  sla:          { fontSize: 12, fontWeight: '600', marginTop: 4 },
  arrow:        { fontSize: 24, color: '#d1d5db', paddingHorizontal: 14 },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty:        { alignItems: 'center', paddingTop: 60 },
  emptyIcon:    { fontSize: 40, marginBottom: 12 },
  emptyText:    { fontSize: 15, color: '#6b7280', textAlign: 'center' },
});
