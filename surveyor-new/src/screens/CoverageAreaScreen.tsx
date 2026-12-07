import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { fetchAllServiceOutcodeRows } from '../lib/outcode';
import { useSurveyorProfile } from '../lib/useSurveyorProfile';
import { sharedStyles as s, GREEN } from '../lib/profileStyles';

interface ComputedOutcode {
  outcode: string;
  distance_miles: number;
}

export default function CoverageAreaScreen() {
  const nav = useNavigation();
  const { surveyor, loading, reload } = useSurveyorProfile();
  const [editPostcode, setEditPostcode] = useState('');
  const [editRadius, setEditRadius] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);
  const [showOutcodes, setShowOutcodes] = useState(false);
  const [serviceOutcodes, setServiceOutcodes] = useState<ComputedOutcode[]>([]);

  useEffect(() => {
    if (surveyor) {
      setEditPostcode(surveyor.home_postcode || '');
      setEditRadius(String(surveyor.radius_miles ?? 25));
    }
  }, [surveyor]);

  const loadOutcodes = useCallback(async () => {
    if (!surveyor?.id) return;
    // In pages: a big radius has more outcodes than one request returns.
    const data = await fetchAllServiceOutcodeRows<any>(surveyor.id, 'outcode, distance_miles');
    data.sort((a, b) => Number(a.distance_miles) - Number(b.distance_miles));
    setServiceOutcodes(data);
  }, [surveyor?.id]);

  useFocusEffect(useCallback(() => { loadOutcodes(); }, [loadOutcodes]));

  function confirmExcludeOutcode(outcode: string) {
    Alert.alert(
      `Remove ${outcode}?`,
      "You won't see available jobs in this area any more. An admin can add it back from your surveyor profile.",
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => excludeOutcode(outcode) },
      ]
    );
  }

  async function excludeOutcode(outcode: string) {
    if (!surveyor?.id) return;
    setServiceOutcodes(prev => prev.filter(o => o.outcode !== outcode));
    const { error } = await supabase
      .from('surveyor_outcode_overrides')
      .upsert(
        { surveyor_id: surveyor.id, outcode, override_type: 'exclude' },
        { onConflict: 'surveyor_id,outcode' }
      );
    if (error) {
      Alert.alert('Error', error.message);
      loadOutcodes();
    }
  }

  async function saveLocation() {
    if (!surveyor) return;
    setSavingLocation(true);

    try {
      // A blank field defaults to 25 miles, but an explicit 0 is kept.
      const parsed = parseInt(editRadius, 10);
      const radius = Number.isNaN(parsed) ? 25 : Math.max(0, parsed);
      const { error } = await supabase
        .from('surveyors')
        .update({ home_postcode: editPostcode, radius_miles: radius })
        .eq('id', surveyor.id);

      if (error) throw error;
      await reload();
      await loadOutcodes();
      // Back to Profile once saved (Trevor, 5 Dec 2026: Save didn't take him back).
      Alert.alert('Saved', 'Your location and coverage radius have been updated.', [{ text: 'OK', onPress: () => nav.goBack() }]);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSavingLocation(false);
    }
  }

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color="#1a3c2e" /></View>;
  if (!surveyor) return <View style={s.center}><Text style={s.hint}>No surveyor profile found.</Text></View>;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text style={s.sectionTitle}>Your Coverage Area</Text>
        <Text style={s.hint}>Set your home postcode and travel radius. We automatically calculate which postcode areas (outcodes) you can serve.</Text>

        <View style={styles.formGroup}>
          <Text style={s.label}>Home Postcode</Text>
          <TextInput
            style={s.input}
            placeholder="e.g. SW19 2AB"
            value={editPostcode}
            onChangeText={setEditPostcode}
            editable={!savingLocation}
            placeholderTextColor="#9ca3af"
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={s.label}>Travel Radius (miles)</Text>
          <TextInput
            style={s.input}
            placeholder="25"
            value={editRadius}
            onChangeText={setEditRadius}
            keyboardType="number-pad"
            editable={!savingLocation}
            placeholderTextColor="#9ca3af"
          />
          <Text style={s.helperText}>Larger radius = more nearby jobs to group together. You're never obligated to accept any work.</Text>
        </View>

        <TouchableOpacity
          style={[s.saveBtn, savingLocation && s.saveBtnDisabled]}
          onPress={saveLocation}
          disabled={savingLocation}
        >
          <Text style={s.saveBtnText}>{savingLocation ? 'Saving...' : 'Save Location'}</Text>
        </TouchableOpacity>

        <View style={s.divider} />

        <TouchableOpacity style={styles.outcodeHeader} onPress={() => setShowOutcodes(!showOutcodes)}>
          <View style={styles.outcodeHeaderLeft}>
            <Text style={styles.outcodeHeaderLabel}>Automatically Matched Outcodes</Text>
            {serviceOutcodes.length > 0 && (
              <Text style={styles.outcodeHeaderCount}>{serviceOutcodes.length} matches</Text>
            )}
          </View>
          <Text style={styles.outcodeToggle}>{showOutcodes ? '▼' : '▶'}</Text>
        </TouchableOpacity>

        {showOutcodes && (
          <View>
            <Text style={s.hint}>Based on your postcode and travel radius</Text>
            {serviceOutcodes.length > 0 ? (
              <View style={styles.outcodeList}>
                {serviceOutcodes.map(item => (
                  <View key={item.outcode} style={styles.outcodeTag}>
                    <Text style={styles.outcodeText}>{item.outcode}</Text>
                    <Text style={styles.outcodeDistance}>{item.distance_miles}mi</Text>
                    <TouchableOpacity
                      onPress={() => confirmExcludeOutcode(item.outcode)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Text style={styles.outcodeRemove}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.noOutcodes}>
                {surveyor?.home_lat ? 'No matching outcodes within your radius.' : 'Set your postcode above to see matched outcodes.'}
              </Text>
            )}
          </View>
        )}
      </View>
      {/* Trevor (5 Dec 2026): the header back button sometimes didn't respond
          after a change here, so there's always a way back in the page too. */}
      <TouchableOpacity style={[s.saveBtn, { marginTop: 4 }]} onPress={() => nav.goBack()}>
        <Text style={s.saveBtnText}>Done</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  formGroup: { marginBottom: 12 },
  outcodeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  outcodeHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  outcodeHeaderLabel: { fontSize: 12, fontWeight: '600', color: GREEN },
  outcodeHeaderCount: { fontSize: 12, color: '#6b7280', backgroundColor: '#f3f4f6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  outcodeToggle: { fontSize: 12, color: '#6b7280' },
  outcodeList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  outcodeTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dbeafe', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  outcodeText: { fontSize: 13, fontWeight: '600', color: GREEN },
  outcodeDistance: { fontSize: 11, color: '#6b7280', fontWeight: '500' },
  outcodeRemove: { fontSize: 15, fontWeight: '700', color: '#9ca3af', lineHeight: 15 },
  noOutcodes: { fontSize: 13, color: '#9ca3af', marginTop: 12, fontStyle: 'italic' },
});
