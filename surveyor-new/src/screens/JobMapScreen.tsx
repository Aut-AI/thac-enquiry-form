import React, { useEffect, useState, useCallback, useRef } from 'react';
import { View, StyleSheet, ActivityIndicator, Text, TouchableOpacity, Alert, Modal, ScrollView } from 'react-native';
import MapView, { Marker, Callout, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { supabase } from '../lib/supabase';
import { loadPayContext, payFor } from '../lib/pay';
import { fetchServiceOutcodes, extractOutcode } from '../lib/outcode';
import { clusterJobs, sameSpot, zoomTarget, MapRegion, MapSize } from '../lib/cluster';
import { Job, RootStackParamList } from '../types';

const URGENCY_COLORS: Record<string, string> = {
  red: '#dc2626', orange: '#ea580c', yellow: '#ca8a04', grey: '#9ca3af', green: '#16a34a',
};

const SURVEY_LABELS: Record<string, string> = {
  bs5837: 'BS5837', vta: 'VTA', bc: 'BS5837 Stage 2', subs: 'Subsidence',
  mortgage: 'Mortgage', amendment: 'Amendment', other: 'Other',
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

const URGENCY_LABELS: Record<string, string> = {
  red: 'Urgent', orange: 'Elevated', yellow: 'Standard', grey: 'Low', green: 'On Track',
};

// Trevor's map colours (19 Oct 2026): red pin = unallocated, green pin =
// allocated. A job leaves the map once the survey is done. Urgency still
// shows on the preview card of an available job.
const AVAILABLE_COLOR = '#dc2626';
const MINE_COLOR = '#16a34a';
// Allocated to me by the office, not accepted yet (amber, like the CRM map).
const PENDING_COLOR = '#f59e0b';
const MINE_STATE_LABELS: Record<string, string> = { orange: 'Allocated to you' };
const START_REGION: MapRegion = { latitude: 51.5, longitude: -1.5, latitudeDelta: 3, longitudeDelta: 3 };

function isPendingMine(job: any, me: string | null | undefined): boolean {
  return !!me && job.dispatch_state === 'red' && job.allocated_surveyor_id === me
    && !job.surveyor_id && !job.allocation_rejected_at;
}

export default function JobMapScreen() {
  const [jobs,    setJobs]    = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<Job | null>(null);
  const [myId,    setMyId]    = useState<string | null>(null);
  // Jobs at one spot that zooming can't separate: picked from a list.
  const [group,   setGroup]   = useState<Job[] | null>(null);
  const [region,  setRegion]  = useState<MapRegion>(START_REGION);
  const [mapSize, setMapSize] = useState<MapSize | null>(null);
  // Map or aerial view (Trevor, 15 Dec 2026). Hybrid keeps the road names.
  const [aerial,  setAerial]  = useState(false);
  const mapRef = useRef<MapView>(null);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useFocusEffect(useCallback(() => { loadJobs(); }, []));

  // showsUserLocation below only draws the blue dot once this has been
  // granted -- without requesting it, iOS/Android just never show it, no
  // error either way, so this was silently doing nothing before.
  useEffect(() => { Location.requestForegroundPermissionsAsync(); }, []);

  async function loadJobs() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    // Get surveyor ID and their service coverage
    const { data: surveyorData } = await supabase
      .from('surveyors')
      .select('id')
      .eq('user_id', user.id)
      .single();

    const surveyorId = surveyorData?.id;
    setMyId(surveyorId || null);
    const serviceOutcodes = surveyorId ? await fetchServiceOutcodes(surveyorId) : new Set<string>();
    const payCtx = await loadPayContext(surveyorId || null);

    const JOB_FIELDS = 'id,reference,survey_type,site_postcode,site_lat,site_lng,urgency_state,dispatch_state,sla_deadline,surveyor_pay_amount,enquiry_id,tree_count_band,urgency_surcharge,deadline_tier,surveyor_id,allocated_surveyor_id,allocation_rejected_at,enquiries(tree_count_band)';

    // Available jobs (unclaimed, within this surveyor's coverage area) and
    // this surveyor's own allocated jobs not yet surveyed (no
    // coverage filter needed -- they're already assigned regardless of
    // current coverage) load together, so a surveyor can see how new
    // available work sits relative to jobs they're already committed to.
    const availableQuery = supabase
      .from('jobs')
      .select(JOB_FIELDS)
      .eq('dispatch_state', 'red')
      .not('site_lat', 'is', null)
      .not('site_lng', 'is', null);

    const mineQuery = surveyorId
      ? supabase
          .from('jobs')
          .select(JOB_FIELDS)
          .eq('surveyor_id', surveyorId)
          .eq('dispatch_state', 'orange')
          .not('site_lat', 'is', null)
          .not('site_lng', 'is', null)
      : null;

    const [availableResult, mineResult] = await Promise.all([
      availableQuery,
      mineQuery ?? Promise.resolve({ data: [], error: null }),
    ]);

    if (availableResult.error) Alert.alert('Error', availableResult.error.message);
    else if (mineResult.error) Alert.alert('Error', mineResult.error.message);
    else {
      // Filter available jobs: only show those within surveyor's service area,
      // except a job the office has allocated to me, which always shows (it
      // was hidden when outside my area: Kipa, 5 Dec 2026).
      const filteredAvailable = (availableResult.data || []).filter((job: any) => {
        if (isPendingMine(job, surveyorId)) return true;
        const jobOutcode = extractOutcode(job.site_postcode);
        return serviceOutcodes.has(jobOutcode);
      });

      const combined = [...filteredAvailable, ...(mineResult.data || [])];
      const jobsWithTreeCount = combined.map((job: any) => ({
        ...job,
        tree_count_band: job.tree_count_band || job.enquiries?.tree_count_band || null,
        surveyor_pay_amount: payFor(job, job.tree_count_band || job.enquiries?.tree_count_band, payCtx),
      }));
      setJobs(jobsWithTreeCount);
    }
    setLoading(false);
  }

  if (loading) {
    return <View style={s.center}><ActivityIndicator size="large" color="#1a3c2e" /></View>;
  }

  const pendingCount = jobs.filter(j => isPendingMine(j, myId)).length;
  const availableCount = jobs.filter(j => j.dispatch_state === 'red').length - pendingCount;
  const mineCount = jobs.length - availableCount - pendingCount;
  const pinColor = (job: Job) => isPendingMine(job, myId) ? PENDING_COLOR
    : job.dispatch_state === 'red' ? AVAILABLE_COLOR : MINE_COLOR;
  // A bubble takes the colour that most needs attention among its jobs.
  const groupColor = (members: Job[]) =>
    members.some(j => pinColor(j) === AVAILABLE_COLOR) ? AVAILABLE_COLOR
    : members.some(j => pinColor(j) === PENDING_COLOR) ? PENDING_COLOR : MINE_COLOR;
  const clusters = clusterJobs(jobs, region, mapSize);

  function openCluster(members: Job[]) {
    const pts = members.map(j => ({ latitude: j.site_lat!, longitude: j.site_lng! }));
    if (sameSpot(pts) || !mapSize) {
      setGroup(members);
      return;
    }
    const { region: target, splits } = zoomTarget(members, mapSize, region);
    if (!splits) { setGroup(members); return; }
    mapRef.current?.animateToRegion(target, 400);
  }

  return (
    <View style={s.container}>
      <MapView
        ref={mapRef}
        style={s.map}
        initialRegion={region}
        showsUserLocation
        mapType={aerial ? 'hybrid' : 'standard'}
        onLayout={e => setMapSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        onRegionChangeComplete={r => setRegion(r)}
      >
        {clusters.map(c => c.members.length === 1 ? (
          <Marker
            key={c.key}
            coordinate={c.coordinate}
            pinColor={pinColor(c.members[0])}
            onPress={() => setPreview(c.members[0])}
          />
        ) : (
          // A custom view, not a native pin, so MapKit never hides it.
          <Marker
            key={c.key}
            coordinate={c.coordinate}
            anchor={{ x: 0.5, y: 0.5 }}
            onPress={() => openCluster(c.members)}
          >
            <View style={[s.cluster, { backgroundColor: groupColor(c.members) }]}>
              <Text style={s.clusterText}>{c.members.length}</Text>
            </View>
          </Marker>
        ))}
      </MapView>

      <View style={s.badgeStack}>
        <View style={s.badge}>
          <Text style={s.badgeText}>{availableCount} available job{availableCount !== 1 ? 's' : ''}</Text>
        </View>
        {pendingCount > 0 && (
          <View style={[s.badge, { backgroundColor: PENDING_COLOR }]}>
            <Text style={s.badgeText}>{pendingCount} allocated to you, to accept</Text>
          </View>
        )}
        {mineCount > 0 && (
          <View style={[s.badge, s.badgeMine]}>
            <Text style={s.badgeText}>{mineCount} of yours</Text>
          </View>
        )}
      </View>

      <TouchableOpacity style={s.layerBtn} onPress={() => setAerial(a => !a)} accessibilityLabel={aerial ? 'Show the map' : 'Show the aerial view'}>
        <Text style={s.layerText}>{aerial ? 'Map' : 'Aerial'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.refresh} onPress={loadJobs}>
        <Text style={s.refreshText}>↻</Text>
      </TouchableOpacity>

      <Modal transparent visible={!!group} animationType="fade" onRequestClose={() => setGroup(null)}>
        <TouchableOpacity style={s.modalOverlay} onPress={() => setGroup(null)} activeOpacity={1}>
          <View style={s.previewCard} onStartShouldSetResponder={() => true}>
            <Text style={s.groupTitle}>{group?.length} jobs close together</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {(group || []).map(job => (
                <TouchableOpacity
                  key={job.id}
                  style={[s.groupRow, { borderLeftColor: pinColor(job) }]}
                  onPress={() => { setGroup(null); setPreview(job); }}
                >
                  <Text style={s.groupRef}>{job.reference || job.site_postcode || 'Job'}</Text>
                  <Text style={s.previewType}>{SURVEY_LABELS[job.survey_type] || job.survey_type}</Text>
                  {job.surveyor_pay_amount ? <Text style={s.previewPay}>£{job.surveyor_pay_amount.toFixed(0)}</Text> : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal transparent visible={!!preview} animationType="fade" onRequestClose={() => setPreview(null)}>
        <TouchableOpacity style={s.modalOverlay} onPress={() => setPreview(null)} activeOpacity={1}>
          <View
            style={[
              s.previewCard,
              preview && {
                borderLeftWidth: 6,
                borderLeftColor: isPendingMine(preview, myId) ? PENDING_COLOR
                  : preview.dispatch_state === 'red'
                  ? (URGENCY_COLORS[preview.urgency_state] || '#9ca3af')
                  : MINE_COLOR,
              },
            ]}
            onStartShouldSetResponder={() => true}
          >
            {preview && (
              <>
                <View style={s.previewHeaderRow}>
                  {isPendingMine(preview, myId) ? (
                    <View style={[s.statusBadge, { backgroundColor: PENDING_COLOR }]}>
                      <Text style={s.statusBadgeText}>Allocated to you: accept or reject</Text>
                    </View>
                  ) : preview.dispatch_state === 'red' ? (
                    <View style={[s.statusBadge, { backgroundColor: URGENCY_COLORS[preview.urgency_state] || '#9ca3af' }]}>
                      <Text style={s.statusBadgeText}>{URGENCY_LABELS[preview.urgency_state] || preview.urgency_state}</Text>
                    </View>
                  ) : (
                    <View style={[s.statusBadge, { backgroundColor: MINE_COLOR }]}>
                      <Text style={s.statusBadgeText}>{MINE_STATE_LABELS[preview.dispatch_state] || 'Yours'}</Text>
                    </View>
                  )}
                </View>
                <Text style={s.previewType}>{SURVEY_LABELS[preview.survey_type] || preview.survey_type}</Text>
                <View style={s.previewDivider} />
                <Text style={s.previewLabel}>Postcode</Text>
                <Text style={s.previewValue}>{preview.site_postcode || '—'}</Text>
                <Text style={s.previewLabel}>Tree Count</Text>
                <Text style={s.previewValue}>{preview.tree_count_band || '—'}</Text>
                <Text style={s.previewLabel}>SLA Deadline</Text>
                <Text style={s.previewValue}>{preview.sla_deadline ? new Date(preview.sla_deadline).toLocaleDateString() : '—'}</Text>
                {preview.surveyor_pay_amount ? (
                  <>
                    <Text style={s.previewLabel}>Surveyor Pay</Text>
                    <Text style={s.previewPay}>£{preview.surveyor_pay_amount.toFixed(0)}</Text>
                  </>
                ) : null}
                <TouchableOpacity style={s.previewButton} onPress={() => {
                  setPreview(null);
                  nav.navigate('JobDetail', { jobId: preview.id });
                }}>
                  <Text style={s.previewButtonText}>View Full Details →</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  map:       { flex: 1 },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  callout:   { width: 240, padding: 12, backgroundColor: '#fff', borderRadius: 8 },
  calloutRef:      { fontWeight: '700', fontSize: 15, color: '#1a3c2e' },
  calloutType:     { fontSize: 13, color: '#374151', marginTop: 4 },
  calloutPostcode: { fontSize: 13, color: '#6b7280' },
  calloutPay:      { fontSize: 13, fontWeight: '600', color: '#16a34a', marginTop: 6 },
  calloutTap:      { fontSize: 12, color: '#9ca3af', marginTop: 8, fontWeight: '500' },
  badgeStack: {
    position: 'absolute', top: 16, left: 16, gap: 8,
  },
  badge: {
    backgroundColor: '#1a3c2e', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  badgeMine: {
    backgroundColor: MINE_COLOR,
  },
  badgeText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  refresh: {
    position: 'absolute', bottom: 24, right: 24,
    backgroundColor: '#1a3c2e', width: 48, height: 48, borderRadius: 24,
    justifyContent: 'center', alignItems: 'center', elevation: 4,
  },
  refreshText: { color: '#fff', fontSize: 22 },
  layerBtn: {
    position: 'absolute', bottom: 84, right: 24,
    backgroundColor: '#fff', minWidth: 48, height: 36, borderRadius: 18, paddingHorizontal: 12,
    justifyContent: 'center', alignItems: 'center', elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  layerText: { color: '#1a3c2e', fontSize: 13, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  previewCard: { backgroundColor: '#fff', borderRadius: 12, padding: 20, width: '85%', maxWidth: 320, elevation: 8 },
  previewHeaderRow: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', gap: 8 },
  statusBadge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  statusBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  previewType: { fontSize: 14, color: '#6b7280', marginTop: 4 },
  previewDivider: { height: 1, backgroundColor: '#e5e7eb', marginVertical: 12 },
  previewLabel: { fontSize: 11, fontWeight: '600', color: '#9ca3af', textTransform: 'uppercase', marginTop: 8 },
  previewValue: { fontSize: 14, color: '#374151', marginTop: 2 },
  previewPay: { fontSize: 16, fontWeight: '700', color: '#16a34a', marginTop: 2 },
  previewButton: { marginTop: 16, backgroundColor: '#1a3c2e', borderRadius: 6, paddingVertical: 10, alignItems: 'center' },
  previewButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  cluster: {
    minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 8,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 3, borderColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 4,
  },
  clusterText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  groupTitle: { fontSize: 16, fontWeight: '700', color: '#1a3c2e', marginBottom: 10 },
  groupRow: { borderLeftWidth: 5, paddingLeft: 10, paddingVertical: 8, marginBottom: 8, backgroundColor: '#f9fafb', borderRadius: 6 },
  groupRef: { fontSize: 15, fontWeight: '700', color: '#1a3c2e' },
});
