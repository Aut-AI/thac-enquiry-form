import { supabase } from './supabase';

// Extract the outcode (everything except the last 3 characters) from a UK postcode
// E.g. "SW19 2AB" → "SW19", "E1 6AN" → "E1", "M1 1AE" → "M1"
export function extractOutcode(postcode: string): string {
  if (!postcode) return '';
  const normalized = postcode.toUpperCase().trim().replace(/\s+/g, '');
  return normalized.slice(0, -3);
}

// Supabase returns at most 1000 rows per request. A surveyor with a big radius
// has far more outcodes than that (250 miles is ~2,800), so a single request
// silently dropped most of the country and hid jobs in it (Stuart and Daniel,
// 5-7 Dec 2026). Read the list in pages.
const PAGE = 1000;

export async function fetchAllServiceOutcodeRows<T = { outcode: string }>(
  surveyorId: string,
  columns = 'outcode',
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('surveyor_service_outcodes')
      .select(columns)
      .eq('surveyor_id', surveyorId)
      .order('outcode', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) {
      console.error('Failed to fetch service outcodes:', error);
      break;
    }
    rows.push(...((data || []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

// Fetch all outcode strings for a surveyor's computed service area
export async function fetchServiceOutcodes(surveyorId: string): Promise<Set<string>> {
  const rows = await fetchAllServiceOutcodeRows<{ outcode: string }>(surveyorId);
  return new Set(rows.map(row => row.outcode));
}

// Check if a postcode falls within a surveyor's service area
export async function isPostcodeInServiceArea(
  surveyorId: string,
  postcode: string
): Promise<boolean> {
  const outcodes = await fetchServiceOutcodes(surveyorId);
  const postcode_outcode = extractOutcode(postcode);
  return outcodes.has(postcode_outcode);
}
