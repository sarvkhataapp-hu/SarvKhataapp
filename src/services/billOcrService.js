import { supabase } from './supabaseClient';

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result || '';
      const base64 = result.toString().split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const DEFAULT_GEMINI_KEY = '';

export function resolveGeminiApiKey(shop) {
  return (
    shop?.settings?.gemini_api_key ||
    import.meta.env.VITE_GEMINI_API_KEY ||
    DEFAULT_GEMINI_KEY
  ).trim();
}

export async function extractBillWithGemini(imageFile, providedKey) {
  const apiKey = (
    providedKey ||
    import.meta.env.VITE_GEMINI_API_KEY ||
    DEFAULT_GEMINI_KEY
  ).trim();
  if (!apiKey) {
    throw new Error('Gemini API Key missing hai. Kripya API Key enter karein.');
  }

  const base64Data = await fileToBase64(imageFile);
  const mimeType = imageFile.type || 'image/jpeg';

  const prompt = `You are an expert Indian Medical & Wholesale GST Invoice OCR parser.
Extract the following fields from this distributor invoice image and return ONLY valid JSON:
{
  "supplier_name": "string or empty",
  "supplier_invoice_no": "string or empty",
  "bill_date": "YYYY-MM-DD or empty",
  "due_date": "YYYY-MM-DD or empty",
  "bill_grand_total": 0,
  "paid_amount": 0,
  "items": [
    {
      "name": "product name",
      "pack_label": "e.g. 1x10, 600 GM, 100 ML",
      "batch_no": "string or empty",
      "expiry_mmyy": "MM/YY e.g. 05/28 or empty",
      "hsn_code": "string or empty",
      "qty": 1,
      "free_qty": 0,
      "mrp": 0,
      "rate": 0,
      "scheme_pct": 0,
      "discount_pct": 0,
      "gst_rate": 5
    }
  ]
}`;

  const bodyPayload = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
    },
  });

  const vertexEndpoint = `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  const studioEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;

  let response = await fetch(
    apiKey.startsWith('AQ.') ? vertexEndpoint : studioEndpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyPayload,
    }
  );

  // If AQ. key returns 403 on Vertex AI (API not enabled), fallback to Google AI Studio endpoint
  if (!response.ok && response.status === 403 && apiKey.startsWith('AQ.')) {
    response = await fetch(studioEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyPayload,
    });
  }

  if (!response.ok) {
    let errMsg = `Gemini API Error (${response.status})`;
    try {
      const errJson = await response.json();
      errMsg = errJson?.error?.message || errMsg;
    } catch {
      // ignore parse error
    }
    throw new Error(
      `${errMsg}. Kripya Settings me valid Gemini API Key (AIza...) check karein.`
    );
  }

  const json = await response.json();
  const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(rawText);
}

export async function sendScannedBillToDesktop(shopId, extractedPayload) {
  const { data, error } = await supabase
    .from('pending_scanned_bills')
    .insert({
      shop_id: shopId,
      payload: extractedPayload,
      status: 'ready',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function fetchLatestPendingScan(shopId) {
  const { data, error } = await supabase
    .from('pending_scanned_bills')
    .select('*')
    .eq('shop_id', shopId)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function markScannedBillConsumed(scanId) {
  if (!scanId) return;
  await supabase
    .from('pending_scanned_bills')
    .update({ status: 'consumed' })
    .eq('id', scanId);
}

export function subscribeToPendingScans(shopId, onNewScan) {
  if (!shopId) return () => {};
  const channel = supabase
    .channel(`pending-scans-${shopId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'pending_scanned_bills',
        filter: `shop_id=eq.${shopId}`,
      },
      (payload) => {
        if (payload?.new?.status === 'ready') {
          onNewScan(payload.new);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

