import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, Linking, TextInput, Clipboard, Dimensions, Platform,
} from 'react-native';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import * as Location from 'expo-location';
import { supabase } from '../lib/supabase';
import { Job, RootStackParamList } from '../types';
import { Ionicons } from '@expo/vector-icons';
import StatusDot from '../components/StatusDot';
import NDAModal from './NDAModal';
import { loadPayContext, payFor } from '../lib/pay';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

type RouteProps = RouteProp<RootStackParamList, 'JobDetail'>;

const DECAY_LABELS: Record<string, string> = {
  testing: 'Testing and verbal advice',
  readings: 'Testing, plus copies of the readings',
  report: 'Testing and a full report (includes the readings)',
};

const SURVEY_LABELS: Record<string, string> = {
  bs5837: 'BS5837 Tree Survey (Planning)', vta: 'Visual Tree Assessment',
  bc: 'BS5837 Stage 2 (AIA/AMS/TPP)', subs: 'Subsidence / Building Damage',
  mortgage: 'Mortgage / Insurer Report', amendment: 'Amendment', other: 'Other',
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

function ParkingLocationMap({ parkingLat, parkingLng }: { parkingLat: number; parkingLng: number }) {
  if (!parkingLat || !parkingLng) return null;

  if (Platform.OS === 'web') {
    return (
      <View style={{ height: 320, borderRadius: 8, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#666', fontSize: 14 }}>Parking location map (mobile only)</Text>
      </View>
    );
  }

  const MapView = require('react-native-maps').default;
  const Marker = require('react-native-maps').Marker;

  return (
    <MapView
      style={{ height: 320, borderRadius: 8, overflow: 'hidden' }}
      initialRegion={{
        latitude: parkingLat,
        longitude: parkingLng,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }}
      mapType="standard"
      zoomEnabled={true}
      scrollEnabled={true}
      showsUserLocation={true}
    >
      <Marker
        coordinate={{
          latitude: parkingLat,
          longitude: parkingLng,
        }}
        title="Parking Location"
      />
    </MapView>
  );
}

export default function JobDetailScreen() {
  const { params: { jobId } } = useRoute<RouteProps>();
  const nav = useNavigation();
  const [job,        setJob]        = useState<Job | null>(null);
  const [enquiry,    setEnquiry]    = useState<any>(null);
  const [surveyorId, setSurveyorId] = useState<string | null>(null);
  const [loading,    setLoading]    = useState(true);
  const [notes,      setNotes]      = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [files,      setFiles]      = useState<any[]>([]);
  const [uploading,  setUploading]  = useState(false);
  const [surveyor,   setSurveyor]   = useState<any>(null);
  const [payAmount,  setPayAmount]  = useState<number | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<string | null>(null);
  const [showNDA, setShowNDA] = useState(false);
  // iOS shows the calendar in the card; Android opens its own dialog.
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [pickerDate, setPickerDate] = useState<Date>(new Date());

  useEffect(() => { loadData(); }, []);

  // The parking map's showsUserLocation only draws the blue dot once this
  // has been granted.
  useEffect(() => { Location.requestForegroundPermissionsAsync(); }, []);

  useEffect(() => {
    if (!job?.allocated_surveyor_id || job?.allocation_rejected_at) return;

    const updateCountdown = () => {
      const allocatedAt = new Date(job.allocated_at).getTime();
      const timeoutMs = (job.allocation_timeout_hours || 48) * 60 * 60 * 1000;
      const expiresAt = allocatedAt + timeoutMs;
      const now = new Date().getTime();
      const remaining = expiresAt - now;

      if (remaining <= 0) {
        setTimeRemaining('Expired');
      } else {
        const hours = Math.floor(remaining / (60 * 60 * 1000));
        const minutes = Math.floor((remaining % (60 * 60 * 1000)) / (60 * 1000));
        setTimeRemaining(`${hours}h ${minutes}m`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 60000);
    return () => clearInterval(interval);
  }, [job]);

  async function loadData() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();

    const [{ data: jobData }, { data: survData }, { data: filesData }] = await Promise.all([
      supabase.from('jobs').select('*').eq('id', jobId).single(),
      supabase.from('surveyors').select('*').eq('user_id', user?.id || '').single(),
      supabase.from('job_files').select('*').eq('job_id', jobId).order('uploaded_at', { ascending: false }),
    ]);

    // Load enquiry acceptance details if job has enquiry_id
    let enqBand: string | null = null;
    if (jobData?.enquiry_id) {
      const { data: enqData } = await supabase
        .from('enquiries')
        .select('contact_name,contact_phone,access_details,parking_details,report_title,parking_lat,parking_lng,tree_count_band,site_street,site_city')
        .eq('id', jobData.enquiry_id)
        .single();
      setEnquiry(enqData);
      enqBand = (enqData as any)?.tree_count_band || null;
    }

    // Pay: the same figure as the job list (the office's figure on the job wins,
    // otherwise the claim_job maths). It used to show (1 + hours) x rate here
    // whatever the office had set, so a hand-set £80 never appeared (Trevor, 2 Dec 2026).
    const payCtx = await loadPayContext(survData?.id || null);
    setPayAmount(jobData ? payFor(jobData, jobData.tree_count_band || enqBand, payCtx) : null);

    setJob(jobData);
    setSurveyorId(survData?.id || null);
    setSurveyor(survData);
    setNotes(jobData?.surveyor_notes || '');
    setFiles(filesData || []);
    setLoading(false);
  }

  async function uploadFile() {
    Alert.alert('File Upload', 'Document picker will be enabled in the next release');
  }

  async function deleteFile(filePath: string) {
    Alert.alert('Delete', 'Remove this file?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', onPress: async () => {
        try {
          await supabase.storage.from('THAC-CRM_Bucket').remove([filePath]);
          await supabase.from('job_files').delete().eq('file_path', filePath);
          loadData();
        } catch (e: any) {
          Alert.alert('Error', e.message);
        }
      }, style: 'destructive' },
    ]);
  }

  function claimJob() {
    if (!surveyorId) { Alert.alert('Error', 'Surveyor profile not found.'); return; }
    setShowNDA(true);
  }

  async function acceptNDAAndClaim() {
    if (!surveyorId || !job?.id) return;

    try {
      // Record NDA acceptance
      const { error: ndaError } = await supabase
        .from('job_nda_acceptance')
        .insert([{
          job_id: job.id,
          surveyor_id: surveyorId,
        }]);

      if (ndaError) throw ndaError;

      // Claim the job
      const { error } = await supabase.rpc('claim_job', { p_job_id: jobId, p_surveyor_id: surveyorId });
      if (error) Alert.alert('Error', error.message);
      else {
        Alert.alert('Claimed!', 'Job is now assigned to you.');
        loadData();
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to claim job');
    }

    setShowNDA(false);
  }

  async function handBack() {
    Alert.alert('Hand Back Job', 'Are you sure? This will return the job to the map.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hand Back', style: 'destructive', onPress: async () => {
        try {
          Alert.alert('Processing', 'Updating job...');
          const { error } = await supabase.rpc('hand_back_job', { p_job_id: jobId });

          if (error) {
            Alert.alert('Update Error', error.message);
            return;
          }

          Alert.alert('Success', 'Job handed back. Returning to map.');
          setTimeout(() => nav.goBack(), 500);
        } catch (e: any) {
          Alert.alert('Error', e.message || 'Unknown error');
        }
      }},
    ]);
  }

  // Trevor's process (19 Oct 2026): two taps after the visit. Survey Done
  // takes the job off the map; Data Sent tells the office the database,
  // photos and site notes are in SharePoint.
  async function markSurveyDone() {
    Alert.alert('Survey Done', 'Have you been to site and finished the survey? The job leaves the map.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Survey Done', onPress: async () => {
        const { error } = await supabase.from('jobs').update({
          dispatch_state: 'yellow',
          survey_done_at: new Date().toISOString(),
        }).eq('id', jobId);
        if (error) Alert.alert('Error', error.message);
        else { Alert.alert('Done', 'Marked as surveyed. Tap Data Sent once the data is in SharePoint.'); loadData(); }
      }},
    ]);
  }

  async function markDataSent() {
    Alert.alert('Data Sent', 'Have you put the database, photos and site notes in SharePoint? This tells the office.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Data Sent', onPress: async () => {
        const { error } = await supabase.from('jobs').update({
          dispatch_state: 'data_received',
          field_data_uploaded: true,
          field_data_uploaded_at: new Date().toISOString(),
        }).eq('id', jobId);
        if (error) Alert.alert('Error', error.message);
        else { Alert.alert('Done', 'The office has been told your data is in SharePoint.'); loadData(); }
      }},
    ]);
  }

  function claimAllocatedJob() {
    if (!surveyorId) { Alert.alert('Error', 'Surveyor profile not found.'); return; }
    setShowNDA(true);
  }

  async function acceptNDAAndClaimAllocated() {
    if (!surveyorId || !job?.id) return;

    try {
      // Record NDA acceptance
      const { error: ndaError } = await supabase
        .from('job_nda_acceptance')
        .insert([{
          job_id: job.id,
          surveyor_id: surveyorId,
        }]);

      if (ndaError) throw ndaError;

      // Claim the allocated job
      // claim_job, like a normal claim: sets pay and claimed_at, and checks the job is still available
      const { error } = await supabase.rpc('claim_job', { p_job_id: jobId, p_surveyor_id: surveyorId });
      if (error) Alert.alert('Error', error.message);
      else { Alert.alert('Claimed', 'Job is assigned to you.'); loadData(); }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to claim job');
    }

    setShowNDA(false);
  }

  async function rejectAllocatedJob() {
    Alert.alert('Reject Job', 'This will release the job back to other surveyors.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', onPress: async () => {
        const { error } = await supabase.from('jobs').update({
          allocated_surveyor_id: null,
          allocation_rejected_at: new Date().toISOString(),
        }).eq('id', jobId);
        if (error) Alert.alert('Error', error.message);
        else { Alert.alert('Done', 'Job returned to available list.'); nav.goBack(); }
      }, style: 'destructive' },
    ]);
  }

  // Survey date (Trevor, 4 Dec 2026): the surveyor enters the date agreed
  // with the client, so the office doesn't have to. Stored as a plain date.
  function openDatePicker() {
    const initial = job?.survey_date ? new Date(job.survey_date.slice(0, 10) + 'T12:00:00') : new Date();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'date',
        onChange: (event, date) => { if (event.type === 'set' && date) askSurveyDateConfirmed(date); },
      });
    } else {
      setPickerDate(initial);
      setDatePickerOpen(true);
    }
  }

  function askSurveyDateConfirmed(date: Date) {
    const pretty = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    Alert.alert('Survey date', `${pretty}\n\nHas the client confirmed this date?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Not yet', onPress: () => saveSurveyDate(date, false) },
      { text: 'Confirmed', onPress: () => saveSurveyDate(date, true) },
    ]);
  }

  async function saveSurveyDate(date: Date, confirmed: boolean) {
    const ymd = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const { error } = await supabase.from('jobs')
      .update({ survey_date: ymd, survey_date_confirmed: confirmed })
      .eq('id', jobId);
    setDatePickerOpen(false);
    if (error) { Alert.alert('Error', error.message); return; }
    Alert.alert('Saved', confirmed ? 'Survey date saved as confirmed. The office can see it.' : 'Survey date saved as proposed. Set it again once the client confirms.');
    loadData();
  }

  async function saveNotes() {
    setSavingNotes(true);
    const { error } = await supabase.from('jobs').update({ surveyor_notes: notes }).eq('id', jobId);
    setSavingNotes(false);
    if (error) Alert.alert('Error', error.message);
    else Alert.alert('Saved', 'Notes saved.');
  }

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color="#1a3c2e" /></View>;
  if (!job) return <View style={s.center}><Text>Job not found.</Text></View>;

  const isMine = job.surveyor_id === surveyorId;
  const isAvailable = job.dispatch_state === 'red';
  const canSetSurveyDate = job.dispatch_state === 'orange';

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 16, gap: 12 }}>

      {/* Back Button */}
      <TouchableOpacity onPress={() => nav.goBack()} style={{ marginBottom: 8 }}>
        <Text style={{ fontSize: 18, color: '#1a3c2e', fontWeight: '700' }}>← Back</Text>
      </TouchableOpacity>

      {/* Allocated Job Alert */}
      {job.allocated_surveyor_id && !job.allocation_rejected_at && job.dispatch_state !== 'orange' && (
        <View style={s.allocatedBanner}>
          <Text style={s.allocatedTitle}><Ionicons name="alert-circle" size={16} color="#991b1b" /> ALLOCATED TO YOU - ACTION REQUIRED</Text>
          <Text style={s.allocatedText}>This job has been specifically assigned to you. You must claim or reject it.</Text>
          <Text style={s.allocatedCountdown}>⏱ Respond within: {timeRemaining || 'calculating...'}</Text>
          <View style={s.allocatedActions}>
            <TouchableOpacity style={s.allocatedClaimBtn} onPress={claimAllocatedJob}>
              <Text style={s.allocatedClaimText}><Ionicons name="checkmark-circle-outline" size={15} color="#fff" /> CLAIM JOB</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.allocatedRejectBtn} onPress={rejectAllocatedJob}>
              <Text style={s.allocatedRejectText}><Ionicons name="close-circle-outline" size={15} color="#dc2626" /> REJECT</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Header */}
      <View style={s.card}>
        <Text style={s.ref}>{job.reference || 'No reference'}</Text>
        <Text style={s.type}>{SURVEY_LABELS[job.survey_type] || job.survey_type}</Text>
        <Text style={s.postcode}>{job.site_postcode || '—'}</Text>

        {isMine && job.site_lat && job.site_lng ? (
          <View style={{marginVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <Text style={s.body}><Ionicons name="location-outline" size={14} color="#374151" /> {Number(job.site_lat).toFixed(5)}, {Number(job.site_lng).toFixed(5)}</Text>
            <TouchableOpacity
              onPress={() => {
                const coords = `${Number(job.site_lat).toFixed(5)}, ${Number(job.site_lng).toFixed(5)}`;
                Clipboard.setString(coords);
                Alert.alert('Copied', 'Coordinates copied to clipboard');
              }}
              style={{paddingVertical: 4, paddingHorizontal: 8, backgroundColor: '#dcfce7', borderRadius: 4}}
            >
              <Text style={{color: '#166534', fontSize: 12, fontWeight: '500'}}>Copy</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {job.survey_type === 'decay_detection' && job.decay_tree_count ? (
          <View style={s.treeCountBadge}>
            <Text style={s.treeCountText}><Ionicons name="leaf-outline" size={15} color="#15803d" /> {job.decay_tree_count} tree{job.decay_tree_count === 1 ? '' : 's'} to test</Text>
            {job.decay_option ? <Text style={{ fontSize: 13, color: '#166534', marginTop: 2 }}>{DECAY_LABELS[job.decay_option] || job.decay_option}</Text> : null}
          </View>
        ) : (job.tree_count_band || enquiry?.tree_count_band) ? (
          <View style={s.treeCountBadge}>
            <Text style={s.treeCountText}><Ionicons name="leaf-outline" size={15} color="#15803d" /> {job.tree_count_band || enquiry?.tree_count_band} trees</Text>
          </View>
        ) : null}

        {job.not_before ? (
          <View style={s.notBefore}>
            <Ionicons name="calendar-outline" size={15} color="#92400e" />
            <Text style={s.notBeforeText}>Not before {new Date(job.not_before).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}: the survey can't be done before this date.</Text>
          </View>
        ) : null}

        {payAmount != null && (
          <View style={s.payBreakdown}>
            <Text style={s.payLabel}>Your pay</Text>
            <Text style={s.payDetails}>£{payAmount.toFixed(2)}</Text>
          </View>
        )}

        {job.sla_deadline
          ? <Text style={s.sla}>SLA: {new Date(job.sla_deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
          : null}
      </View>

      {/* Site Access */}
      {isMine && job.site_access_notes ? (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Site Access</Text>
          <Text style={s.body}>{job.site_access_notes}</Text>
        </View>
      ) : null}

      {/* Client & Site Details. Website jobs carry these on the enquiry; jobs
          Trevor types into the CRM (New job) carry them on the job itself, so
          fall back to the job's fields (Trevor, 27 Nov 2026: surveyors saw no
          contact details on CRM jobs). */}
      {isMine && (() => {
        const street = enquiry?.site_street || job.site_street;
        const city = enquiry?.site_city || job.site_city;
        const contactName = enquiry?.contact_name || job.end_client_name;
        const phones = [enquiry?.contact_phone, job.end_client_phone]
          .filter(Boolean).join(', ').split(/[,;]+/).map((p: string) => p.trim()).filter(Boolean);
        const uniquePhones = [...new Set(phones)];
        const emails = String(job.end_client_email || '').split(/[,;\s]+/).filter(Boolean);
        const access = enquiry?.access_details;
        const parking = enquiry?.parking_details || job.parking_details;
        const reportTitle = enquiry?.report_title;
        if (!street && !city && !contactName && !uniquePhones.length && !emails.length && !access && !parking && !reportTitle) return null;
        return (
          <View style={s.card}>
            <Text style={s.sectionTitle}>Client & Site Details</Text>
            {(street || city) && (
              <View style={{marginBottom: 10}}>
                <Text style={s.label}>Site Address</Text>
                {street && <Text style={s.body}>{street}</Text>}
                {city && <Text style={s.body}>{city}</Text>}
                {job.site_postcode && <Text style={s.body}>{job.site_postcode}</Text>}
              </View>
            )}
            {(contactName || uniquePhones.length > 0 || emails.length > 0) && (
              <View style={{marginBottom: 10}}>
                <Text style={s.label}>Site Contact</Text>
                {contactName && <Text style={s.body}>{contactName}</Text>}
                {uniquePhones.map((p: string) => (
                  <Text key={p} style={[s.body, {color: '#1a3c2e', textDecorationLine: 'underline'}]} onPress={() => Linking.openURL(`tel:${p.replace(/\s/g, '')}`)}>{p}</Text>
                ))}
                {emails.map((e: string) => (
                  <Text key={e} style={[s.body, {color: '#1a3c2e', textDecorationLine: 'underline'}]} onPress={() => Linking.openURL(`mailto:${e}`)}>{e}</Text>
                ))}
              </View>
            )}
            {reportTitle && (
              <View style={{marginBottom: 10}}>
                <Text style={s.label}>Report Title</Text>
                <Text style={s.body}>{reportTitle}</Text>
              </View>
            )}
            {access && (
              <View style={{marginBottom: 10}}>
                <Text style={s.label}>Access Details</Text>
                <Text style={s.body}>{access}</Text>
              </View>
            )}
            {parking && (
              <View style={{marginBottom: 10}}>
                <Text style={s.label}>Parking</Text>
                <Text style={s.body}>{parking}</Text>
              </View>
            )}
          </View>
        );
      })()}

      {/* Parking Location Map */}
      {isMine && (job.parking_lat || enquiry?.parking_lat) ? (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Parking Location</Text>
          <ParkingLocationMap parkingLat={job.parking_lat || enquiry?.parking_lat} parkingLng={job.parking_lng || enquiry?.parking_lng} />
        </View>
      ) : isMine ? (
        <Text style={{padding: 16, color: '#999', fontSize: 12}}><Ionicons name="location-outline" size={13} color="#999" /> No parking location set</Text>
      ) : null}

      {/* Survey Date: the surveyor sets it on their own job until the survey is done */}
      {job.survey_date || (isMine && canSetSurveyDate) ? (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Survey Date</Text>
          {job.survey_date ? (
            <Text style={s.body}>
              {new Date(job.survey_date.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              {' '}{job.survey_date_confirmed ? <><Ionicons name="checkmark-circle-outline" size={13} color="#16a34a" /> Confirmed</> : <><StatusDot color="orange" size={11} /> Proposed</>}
            </Text>
          ) : (
            <Text style={[s.body, { color: '#6b7280' }]}>Not set yet. Add it once you've agreed a date with the client.</Text>
          )}
          {isMine && canSetSurveyDate && Platform.OS !== 'android' && datePickerOpen ? (
            <View style={{ marginTop: 8 }}>
              <DateTimePicker
                value={pickerDate}
                mode="date"
                display="inline"
                themeVariant="light"
                accentColor="#1a3c2e"
                onChange={(_e, d) => { if (d) setPickerDate(d); }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity style={[s.saveBtn, { flex: 1, backgroundColor: '#f3f4f6' }]} onPress={() => setDatePickerOpen(false)}>
                  <Text style={[s.saveBtnText, { color: '#374151' }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.saveBtn, { flex: 1 }]} onPress={() => askSurveyDateConfirmed(pickerDate)}>
                  <Text style={s.saveBtnText}>Use this date</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : isMine && canSetSurveyDate ? (
            <TouchableOpacity style={[s.saveBtn, { marginTop: 10 }]} onPress={openDatePicker}>
              <Text style={s.saveBtnText}><Ionicons name="calendar-outline" size={14} color="#1a3c2e" /> {job.survey_date ? 'Change survey date' : 'Set survey date'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Documents */}
      {(job.doc_block_plan_url || job.doc_topo_survey_url || job.doc_other_urls) ? (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Documents</Text>
          {job.doc_block_plan_url
            ? <TouchableOpacity style={s.docBtn} onPress={() => Linking.openURL(job.doc_block_plan_url!)}>
                <Text style={s.docBtnText}><Ionicons name="document-text-outline" size={15} color="#1a3c2e" /> Block Plan</Text>
              </TouchableOpacity>
            : null}
          {job.doc_topo_survey_url
            ? <TouchableOpacity style={s.docBtn} onPress={() => Linking.openURL(job.doc_topo_survey_url!)}>
                <Text style={s.docBtnText}><Ionicons name="document-text-outline" size={15} color="#1a3c2e" /> Topo Survey</Text>
              </TouchableOpacity>
            : null}
          {job.doc_other_urls
            ? <Text style={s.body}>{job.doc_other_urls}</Text>
            : null}
        </View>
      ) : null}

      {/* Surveyor notes */}
      {isMine && (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Field Notes</Text>
          <TextInput
            style={s.notesInput}
            multiline
            numberOfLines={4}
            placeholder="Add your site notes here…"
            value={notes}
            onChangeText={setNotes}
          />
          <TouchableOpacity style={s.saveBtn} onPress={saveNotes} disabled={savingNotes}>
            <Text style={s.saveBtnText}>{savingNotes ? 'Saving…' : 'Save Notes'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Uploaded Files */}
      {isMine && (
        <View style={s.card}>
          <Text style={s.sectionTitle}>Uploaded Files</Text>
          {files.length === 0 ? (
            <Text style={s.body}>No files uploaded yet.</Text>
          ) : (
            files.map((f) => (
              <View key={f.id} style={s.fileItem}>
                <View style={s.fileInfo}>
                  <Text style={s.fileName}>{f.file_name}</Text>
                  <Text style={s.fileDate}>{new Date(f.uploaded_at).toLocaleDateString('en-GB')}</Text>
                </View>
                <TouchableOpacity onPress={() => deleteFile(f.file_path)}>
                  <Text style={s.fileDelete}><Ionicons name="trash-outline" size={18} color="#dc2626" /></Text>
                </TouchableOpacity>
              </View>
            ))
          )}
          <TouchableOpacity style={s.uploadBtn} onPress={uploadFile} disabled={uploading}>
            <Text style={s.uploadBtnText}>{uploading ? 'Uploading…' : <><Ionicons name="cloud-upload-outline" size={15} color="#1a3c2e" /> Upload File</>}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Actions */}
      <View style={s.actions}>
        {isAvailable && (
          <TouchableOpacity style={s.btnPrimary} onPress={claimJob}>
            <Text style={s.btnPrimaryText}><Ionicons name="checkmark-circle-outline" size={17} color="#fff" /> Claim This Job</Text>
          </TouchableOpacity>
        )}
        {isMine && job.dispatch_state === 'orange' && (
          <>
            <TouchableOpacity style={s.btnPrimary} onPress={markSurveyDone}>
              <Text style={s.btnPrimaryText}><Ionicons name="checkmark-done-outline" size={17} color="#fff" /> Survey Done</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.btnSecondary} onPress={handBack}>
              <Text style={s.btnSecondaryText}>↩ Hand Back Job</Text>
            </TouchableOpacity>
          </>
        )}
        {isMine && job.dispatch_state === 'yellow' && (
          <>
            <View style={s.infoBox}>
              <Text style={s.infoText}><StatusDot color="yellow" size={12} /> Survey done. Put the database, photos and site notes in SharePoint, then tap Data Sent.</Text>
            </View>
            <TouchableOpacity style={s.btnPrimary} onPress={markDataSent}>
              <Text style={s.btnPrimaryText}><Ionicons name="cloud-done-outline" size={17} color="#fff" /> Data Sent</Text>
            </TouchableOpacity>
          </>
        )}
        {isMine && ['data_received', 'awaiting_client', 'green', 'archived'].includes(job.dispatch_state) && (
          <View style={s.infoBox}>
            <Text style={s.infoText}><StatusDot color="green" size={12} /> Data sent to the office. Nothing more to do on this job.</Text>
          </View>
        )}
      </View>

      <NDAModal
        visible={showNDA}
        onAccept={job?.allocated_surveyor_id ? acceptNDAAndClaimAllocated : acceptNDAAndClaim}
        onDismiss={() => setShowNDA(false)}
      />
    </ScrollView>
  );
}

const GREEN = '#1a3c2e';

const s = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#f5f5f5' },
  center:        { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card:          { backgroundColor: '#fff', borderRadius: 12, padding: 16, elevation: 2 },
  ref:           { fontSize: 20, fontWeight: '700', color: GREEN, marginBottom: 4 },
  type:          { fontSize: 15, color: '#374151', marginBottom: 2 },
  postcode:      { fontSize: 14, color: '#6b7280' },
  pay:           { fontSize: 16, fontWeight: '700', color: '#16a34a', marginTop: 8 },
  sla:           { fontSize: 13, color: '#6b7280', marginTop: 4 },
  sectionTitle:  { fontSize: 14, fontWeight: '700', color: GREEN, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  label:         { fontSize: 12, fontWeight: '600', color: '#6b7280', marginBottom: 4, textTransform: 'uppercase' },
  body:          { fontSize: 14, color: '#374151', lineHeight: 20 },
  tag:           { fontSize: 12, color: '#6b7280', marginTop: 6, fontStyle: 'italic' },
  docBtn:        { backgroundColor: '#f0f7f4', borderRadius: 8, padding: 12, marginBottom: 8 },
  docBtnText:    { color: GREEN, fontWeight: '600', fontSize: 14 },
  notesInput:    { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 14, minHeight: 100, textAlignVertical: 'top', marginBottom: 8 },
  saveBtn:       { backgroundColor: '#e5f0eb', borderRadius: 8, padding: 10, alignItems: 'center' },
  saveBtnText:   { color: GREEN, fontWeight: '600', fontSize: 14 },
  actions:       { gap: 10, paddingBottom: 32 },
  btnPrimary:    { backgroundColor: GREEN, borderRadius: 12, padding: 16, alignItems: 'center' },
  btnPrimaryText:{ color: '#fff', fontSize: 16, fontWeight: '700' },
  btnSecondary:  { backgroundColor: '#fff', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#d1d5db' },
  btnSecondaryText: { color: '#dc2626', fontSize: 15, fontWeight: '600' },
  infoBox:       { backgroundColor: '#fefce8', borderRadius: 12, padding: 16 },
  infoText:      { color: '#854d0e', fontSize: 14, textAlign: 'center' },
  fileItem:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  fileInfo:      { flex: 1 },
  fileName:      { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 2 },
  fileDate:      { fontSize: 12, color: '#9ca3af' },
  fileDelete:    { fontSize: 18, padding: 8 },
  uploadBtn:     { backgroundColor: '#e5f0eb', borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 8 },
  uploadBtnText: { color: GREEN, fontWeight: '600', fontSize: 14 },
  payBreakdown:  { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e5e7eb' },
  payLabel:      { fontSize: 12, color: '#6b7280', fontWeight: '600', marginBottom: 4 },
  payDetails:    { fontSize: 14, color: GREEN, fontWeight: '700', marginBottom: 4 },
  payBonus:      { fontSize: 13, color: '#16a34a', fontWeight: '600', marginTop: 6 },
  notBefore:      { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#fffbeb', borderColor: '#fcd34d', borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginVertical: 6 },
  notBeforeText:  { flex: 1, fontSize: 13.5, color: '#92400e', fontWeight: '600' },
  treeCountBadge: { backgroundColor: '#f0fdf4', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, marginVertical: 8 },
  treeCountText:  { fontSize: 15, fontWeight: '700', color: '#15803d' },
  allocatedBanner: { backgroundColor: '#fee2e2', borderRadius: 12, padding: 16, borderLeftWidth: 4, borderLeftColor: '#dc2626', marginBottom: 12 },
  allocatedTitle:  { fontSize: 16, fontWeight: '700', color: '#991b1b', marginBottom: 8 },
  allocatedText:   { fontSize: 14, color: '#7f1d1d', marginBottom: 8, lineHeight: 20 },
  allocatedCountdown: { fontSize: 15, fontWeight: '700', color: '#dc2626', marginBottom: 12 },
  allocatedActions: { flexDirection: 'row', gap: 10 },
  allocatedClaimBtn: { flex: 1, backgroundColor: '#16a34a', borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  allocatedClaimText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  allocatedRejectBtn: { flex: 1, backgroundColor: '#fff', borderRadius: 8, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: '#dc2626' },
  allocatedRejectText: { color: '#dc2626', fontWeight: '700', fontSize: 14 },
});
