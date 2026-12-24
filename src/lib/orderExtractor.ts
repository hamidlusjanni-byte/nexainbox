import type { CurrencyCode, OrderDetectionResult, OrderItem } from '../types.ts';

const ALBANIAN_CITIES = [
  'Prishtinë',
  'Prishtine',
  'Tiranë',
  'Tirane',
  'Shkodër',
  'Shkoder',
  'Durrës',
  'Durres',
  'Vlorë',
  'Vlore',
  'Elbasan',
  'Korçë',
  'Korce',
  'Pejë',
  'Peje',
  'Prizren',
  'Gjakovë',
  'Gjakove',
  'Ferizaj',
  'Gjilan',
  'Mitrovicë',
  'Mitrovice',
  'Shkup',
  'Tetovë',
  'Tetove',
  'Fier',
  'Berat',
  'Lushnjë',
  'Lushnje',
  'Kavajë',
  'Kavaje',
  'Ulqin',
];

const ORDER_KEYWORDS = [
  'porosi',
  'porosis',
  'dua te blej',
  'dua të blej',
  'dua ta porosis',
  'dua ',
  'duam ',
  'dergoma',
  'dërgoma',
  'dergo',
  'dërgo',
  'me sill',
  'më sill',
  'rezervo',
  'marr ',
  'blej',
  'order',
  'i want to buy',
  'send me',
  'ship to',
  'masa ',
  'nr ',
  'numri',
  'adresa',
  'tel ',
];

const WORD_NUMBERS: Record<string, number> = {
  nje: 1,
  'një': 1,
  dy: 2,
  tre: 3,
  tri: 3,
  kater: 4,
  'katër': 4,
  pese: 5,
  'pesë': 5,
  gjashte: 6,
  'gjashtë': 6,
  one: 1,
  two: 2,
  three: 3,
};

function detectCurrency(text: string): CurrencyCode {
  if (/(\ball\b|\blek\b|\blekë\b)/i.test(text)) return 'ALL';
  if (/(\bmkd\b|\bden\b|\bdenar\b|\bdenarë\b|\bdenare\b|ден)/i.test(text)) return 'MKD';
  if (/(\$|usd)/i.test(text)) return 'USD';
  return 'EUR';
}

function detectCity(text: string): string {
  const lower = text.toLowerCase();
  for (const city of ALBANIAN_CITIES) {
    if (lower.includes(city.toLowerCase())) {
      return city
        .replace('Prishtine', 'Prishtinë')
        .replace('Tirane', 'Tiranë')
        .replace('Shkoder', 'Shkodër')
        .replace('Durres', 'Durrës')
        .replace('Vlore', 'Vlorë')
        .replace('Korce', 'Korçë')
        .replace('Peje', 'Pejë')
        .replace('Gjakove', 'Gjakovë')
        .replace('Mitrovice', 'Mitrovicë')
        .replace('Tetove', 'Tetovë')
        .replace('Lushnje', 'Lushnjë')
        .replace('Kavaje', 'Kavajë');
    }
  }
  return '';
}

function detectPhone(text: string): string {
  const match = text.match(/(?:\+|00)?(?:383|355|389|49|41|44|39)?[\s.-]?0?[46]\d[\s.-]?\d{3}[\s.-]?\d{3,4}/);
  if (match) return match[0].trim();
  const fallback = text.match(/\b0\d{8,9}\b/);
  return fallback ? fallback[0] : '';
}

function detectAddress(text: string, city: string): string {
  const addrMatch = text.match(/(?:adresa\s*:\s*)?((?:rr\.|rruga|bulevardi|lagjja)[^,;\n]{3,70})/i);
  if (addrMatch && addrMatch[1]) return addrMatch[1].trim();
  if (city) return `${city} (adresa për konfirmim)`;
  return '';
}

function detectQuantity(text: string): number {
  const explicitMatch = text.match(/\b(\d{1,2})\s*(?:cop[eë]|pal[eë]|pcs|x|komplet)/i);
  if (explicitMatch) {
    const val = Number(explicitMatch[1]);
    if (val >= 1 && val <= 50) return val;
  }
  const leading = text.match(/(?:porosis|dua|duam|marr|dergoma|dërgoma|order|send)\s+(?:edhe\s+)?(\d{1,2})\b/i);
  if (leading) {
    const val = Number(leading[1]);
    if (val >= 1 && val <= 50) return val;
  }
  const lower = text.toLowerCase();
  for (const [word, qty] of Object.entries(WORD_NUMBERS)) {
    const re = new RegExp(`(?:porosis|dua|duam|dergoma|dërgoma|marr)\\s+${word}\\b`, 'i');
    if (re.test(lower)) return qty;
  }
  return 1;
}

function detectUnitPrice(text: string): number {
  const priceMatch = text.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|eur|euro|lek[eë]?|all|\$|usd)/i);
  if (priceMatch) {
    const val = Number(priceMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val < 50000) return val;
  }
  return 0;
}

function detectVariant(text: string): string {
  const parts: string[] = [];
  const sizeMatch = text.match(/(?:masa|size|madh[eë]sia|nr\.?)\s*[:\-]?\s*(XXL|XL|L|M|S|XS|\d{2})\b/i);
  if (sizeMatch) parts.push(`Masa ${sizeMatch[1].toUpperCase()}`);
  const colorMatch = text.match(/\b(e zez[eë]|i zi|zi|e bardh[eë]|bardh[eë]|kafe|bezh[eë]|blu|kalt[eë]r|gjelb[eë]r|jeshile|kuqe|gri|roz[eë]|black|white|beige|navy|blue|green|red|grey)\b/i);
  if (colorMatch) parts.push(colorMatch[1]);
  return parts.join(', ');
}

function detectProductName(text: string): string {
  const cleaned = text
    .replace(/(?:\+|00)?(?:383|355|389)?[\s.-]?0?[46]\d[\s.-]?\d{3}[\s.-]?\d{3,4}/g, ' ')
    .replace(/(?:adresa\s*:\s*)?(?:rr\.|rruga|bulevardi)[^,;\n]{3,70}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const patterns = [
    /(?:dua\s+t[eë]\s+porosis|dua\s+t[eë]\s+blej|dua\s+ta\s+marr|porosis|porosi|dua|duam|d[eë]rgoma|rezervo|marr|order)\s+(?:nj[eë]\s+|edhe\s+|\d{1,2}\s+)?([^,.;!?]{3,48})/i,
  ];
  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m && m[1]) {
      const candidate = m[1]
        .replace(/^(?:nj[eë]\s+|edhe\s+|\d{1,2}\s+|pal[eë]\s+|cop[eë]\s+)/i, '')
        .replace(/\b(?:masa|size|madh[eë]sia|nr\.?)\s*(?:XXL|XL|L|M|S|XS|\d{2})\b.*$/i, '')
        .replace(/\b(në|ne|për|per|me|dhe|te|të|ju lutem|faleminderit|please)\b.*$/i, '')
        .trim();
      if (candidate.length >= 3) {
        return candidate.charAt(0).toUpperCase() + candidate.slice(1);
      }
    }
  }
  return cleaned.length > 0 ? cleaned.slice(0, 42) : 'Produkt i kërkuar në bisedë';
}

export function extractOrderLocally(params: {
  text: string;
  customerName?: string;
  modelName: string;
  latencyMs: number;
  ollamaNotice?: string;
}): OrderDetectionResult {
  const combined = params.text.trim();
  const lower = combined.toLowerCase();

  let score = 0;
  for (const kw of ORDER_KEYWORDS) {
    if (lower.includes(kw)) score += 16;
  }
  const phone = detectPhone(combined);
  const city = detectCity(combined);
  const address = detectAddress(combined, city);
  const unitPrice = detectUnitPrice(combined);
  const currency = detectCurrency(combined);
  const variant = detectVariant(combined);
  const qty = detectQuantity(combined);

  if (phone) score += 26;
  if (city) score += 18;
  if (/(?:rr\.|rruga|adresa)/i.test(combined)) score += 18;
  if (variant) score += 12;
  if (unitPrice > 0) score += 14;
  if (/\b(sa kushton|a keni|çmimi|cmimi)\b/i.test(lower) && !phone && !city && !lower.includes('porosi')) {
    score = Math.min(score, 32);
  }

  const confidence = Math.min(98, Math.max(12, score));
  const isOrder = confidence >= 45;

  const product = detectProductName(combined);
  const items: OrderItem[] = isOrder
    ? [
        {
          product,
          quantity: qty,
          unitPrice,
          ...(variant ? { variant } : {}),
        },
      ]
    : [];
  const totalAmount = unitPrice > 0 ? Number((unitPrice * qty).toFixed(2)) : 0;

  const suggestedReply = isOrder
    ? `Faleminderit${params.customerName ? ` ${params.customerName}` : ''}! Porosia juaj për ${qty}x ${product}${variant ? ` (${variant})` : ''}${city ? ` në ${city}` : ''} u regjistrua.${!phone ? ' Ju lutem na dërgoni numrin e telefonit për konfirmim.' : ' Po e përgatisim për dërgesë.'}`
    : `Përshëndetje${params.customerName ? ` ${params.customerName}` : ''}! Faleminderit për mesazhin. Na tregoni produktin, masën dhe qytetin që t'ju ndihmojmë me porosinë.`;

  const approxTokens = Math.max(85, Math.round(combined.length * 1.45) + 120);

  return {
    isOrder,
    confidence,
    customerName: params.customerName || 'Klient i ri',
    customerPhone: phone,
    city,
    address,
    items,
    totalAmount,
    currency,
    suggestedReply,
    notes: isOrder
      ? 'Ekstraktuar automatikisht nga konteksti i bisedës në shqip/anglisht.'
      : 'Mesazhi duket si pyetje informative, pa sinjal të plotë porosie.',
    model: params.modelName,
    source: 'local-fallback',
    tokensUsed: approxTokens,
    latencyMs: params.latencyMs,
    ollamaNotice: params.ollamaNotice,
  };
}
