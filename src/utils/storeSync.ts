import { collection, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Product, ProductCategory, ProductSource } from '../types';
import { handleFirestoreError, OperationType } from './firestoreError';
import { getProductFallbackSvg } from './imageFallback';

export const STORE_OWNER_EMAIL = 'karthikresi6@gmail.com';
export const PAYHIP_STORE_URL = 'https://payhip.com/KARTHIKRESI';

export interface RawExternalProduct {
  id?: string;
  externalId?: string;
  title: string;
  price?: number | string;
  description?: string;
  shortDescription?: string;
  fullDescription?: string;
  image?: string;
  externalUrl?: string;
  url?: string;
  source?: ProductSource;
  category?: ProductCategory;
  formats?: string[];
  sizes?: string[];
  features?: string[];
}

export function sanitizeProductId(raw: string, source: ProductSource = 'payhip'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?(payhip\.com|gumroad\.com)\/(b|l)\//i, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);

  const prefix = source === 'edser' ? 'edser' : source;
  const candidate = cleaned ? `${prefix}-${cleaned}` : `${prefix}-item-${Date.now()}`;
  return candidate.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
}

export function isValidHttpsUrl(url: string | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(url: string | undefined, title: string, category: ProductCategory): string {
  if (url && typeof url === 'string') {
    const trimmed = url.trim();
    if (trimmed.startsWith('//')) {
      return `https:${trimmed}`.slice(0, 1024);
    }
    if (trimmed.startsWith('https://') || trimmed.startsWith('/')) {
      return trimmed.slice(0, 1024);
    }
  }
  return getProductFallbackSvg(title, category);
}

export function parsePriceValue(val: number | string | undefined): number {
  if (typeof val === 'number' && !Number.isNaN(val) && Number.isFinite(val)) {
    return Math.max(0, Math.min(10000, Number(val.toFixed(2))));
  }
  if (typeof val === 'string') {
    if (val.toLowerCase().includes('free')) return 0;
    const match = val.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    if (match) {
      const parsed = parseFloat(match[1]);
      if (!Number.isNaN(parsed)) {
        return Math.max(0, Math.min(10000, Number(parsed.toFixed(2))));
      }
    }
  }
  return 0;
}

export function inferCategory(title: string, description: string, explicit?: ProductCategory): ProductCategory {
  if (explicit === 'planners-organization' || explicit === 'kids-activities') {
    return explicit;
  }
  const combined = `${title} ${description}`.toLowerCase();
  if (
    combined.includes('kid') ||
    combined.includes('child') ||
    combined.includes('coloring') ||
    combined.includes('activity book') ||
    combined.includes('ages ') ||
    combined.includes('maze') ||
    combined.includes('explorer') ||
    combined.includes('preschool') ||
    combined.includes('kindergarten')
  ) {
    return 'kids-activities';
  }
  return 'planners-organization';
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ');
}

export function normalizeSyncedProduct(raw: RawExternalProduct, existingCreatedAt?: string): Product {
  const source: ProductSource =
    raw.source === 'gumroad' || raw.source === 'custom' || raw.source === 'payhip'
      ? raw.source
      : (raw.externalUrl || raw.url || '').includes('gumroad.com')
      ? 'gumroad'
      : 'payhip';

  const title = decodeBasicEntities((raw.title || 'Digital Printable Template').trim()).slice(0, 200);
  const rawDesc = decodeBasicEntities((raw.fullDescription || raw.description || raw.shortDescription || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  const category = inferCategory(title, rawDesc, raw.category);
  const categoryLabel = category === 'kids-activities' ? 'Kids’ Activities' : 'Planners & Organization';

  const externalCandidate = raw.externalUrl || raw.url || PAYHIP_STORE_URL;
  const externalUrl = isValidHttpsUrl(externalCandidate) ? externalCandidate.trim().slice(0, 1024) : PAYHIP_STORE_URL;

  const idSource = raw.id || raw.externalId || externalUrl || title;
  const id = sanitizeProductId(idSource, source);

  const shortDescription = decodeBasicEntities(
    raw.shortDescription ||
      rawDesc ||
      `Instant digital download available from our ${source === 'gumroad' ? 'Gumroad' : 'Payhip'} storefront.`
  )
    .trim()
    .slice(0, 400);

  const fullDescription = (
    rawDesc ||
    `${title} — curated digital download from EDSER. Includes instant file delivery, crisp 300 DPI print-ready formatting, and personal household licensing.`
  )
    .trim()
    .slice(0, 4000);

  const price = parsePriceValue(raw.price);
  const image = sanitizeImageUrl(raw.image, title, category);

  const isSpreadsheet = title.toLowerCase().includes('spreadsheet') || title.toLowerCase().includes('excel') || title.toLowerCase().includes('sheets') || title.toLowerCase().includes('tracker');
  const defaultFormats = isSpreadsheet
    ? ['Spreadsheet (.xlsx / Google Sheets)', 'Printable Summary PDF']
    : ['Printable High-Res PDF (300 DPI)', 'Digital Tablet Compatible'];

  const formats = Array.isArray(raw.formats) && raw.formats.length > 0
    ? raw.formats.map((f) => String(f).slice(0, 280)).slice(0, 10)
    : defaultFormats;

  const sizes = Array.isArray(raw.sizes) && raw.sizes.length > 0
    ? raw.sizes.map((s) => String(s).slice(0, 280)).slice(0, 10)
    : ['US Letter (8.5 × 11 in)', 'A4 (210 × 297 mm)'];

  const includedContents = [
    `Instant digital download file package via ${source === 'gumroad' ? 'Gumroad' : 'Payhip'}`,
    'High-contrast print-ready formatting (US Letter & A4)',
    'Personal household unlimited printing license',
  ];

  const compatibility = [
    'Desktop & mobile PDF/spreadsheet viewers (Chrome, Safari, Preview, Acrobat)',
    'Tablet digital annotation apps (GoodNotes, Notability, Samsung Notes)',
    'Standard monochrome or full-color home printers',
  ];

  const features = Array.isArray(raw.features) && raw.features.length > 0
    ? raw.features.map((f) => String(f).slice(0, 280)).slice(0, 20)
    : [
        `Synced automatically from ${source === 'gumroad' ? 'Gumroad' : 'Payhip'} Store`,
        'Instant digital delivery after checkout',
        'Print at home or use digitally on tablet',
      ];

  const nowIso = new Date().toISOString();

  return {
    id,
    title,
    category,
    categoryLabel,
    price,
    shortDescription,
    fullDescription,
    image,
    formats,
    sizes,
    includedContents,
    compatibility,
    printingGuidance: {
      recommendedPaper: '24–32 lb (90–120 gsm) smooth bright white or ivory paper.',
      printerSettings: 'Select "Actual Size" (100% scale) in printer dialog.',
      margins: 'Pre-configured 0.5-inch safe print margins.',
      bindingTips: 'Ready for binder rings, clipboard display, or coil binding.',
    },
    features,
    source: source as 'payhip' | 'gumroad' | 'custom',
    externalUrl,
    externalId: raw.externalId ? String(raw.externalId).slice(0, 128) : id,
    syncedAt: nowIso,
    createdAt: existingCreatedAt || nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Parses JSON (from Bookmarklet/Webhook), raw Payhip storefront HTML, or newline-separated product URLs.
 */
export function parseExternalStoreInput(rawText: string, defaultSource: ProductSource = 'payhip'): Product[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // 1. Try JSON payload first (Bookmarklet / Webhook / API export)
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.products)
        ? parsed.products
        : parsed.title || parsed.name
        ? [parsed]
        : [];

      return list
        .filter((item: any) => item && (item.title || item.name))
        .map((item: any) =>
          normalizeSyncedProduct({
            id: item.id,
            externalId: item.externalId || item.id,
            title: item.title || item.name,
            price: item.price ?? item.formatted_price,
            description: item.fullDescription || item.description || item.shortDescription,
            image: item.image || item.thumbnail_url || item.preview_url,
            externalUrl: item.externalUrl || item.url || item.short_url,
            source: item.source || defaultSource,
            category: item.category,
          })
        );
    } catch {
      // Fall through to HTML/URL parsing
    }
  }

  // 2. Try Payhip / Storefront HTML parsing via DOMParser
  if (trimmed.includes('<') && trimmed.includes('>')) {
    try {
      const doc = new DOMParser().parseFromString(trimmed, 'text/html');
      const results: Product[] = [];
      const seenUrls = new Set<string>();

      // 2a. Extract JSON-LD structured product blocks if present
      doc.querySelectorAll('script[type="application/ld+json"]').forEach((scriptEl) => {
        try {
          const json = JSON.parse(scriptEl.textContent || '{}');
          const entries = Array.isArray(json)
            ? json
            : Array.isArray(json.itemListElement)
            ? json.itemListElement.map((e: any) => e.item || e)
            : [json];

          entries.forEach((entry: any) => {
            if (entry && entry['@type'] === 'Product' && entry.name) {
              const url = entry.url || PAYHIP_STORE_URL;
              if (!seenUrls.has(url)) {
                seenUrls.add(url);
                results.push(
                  normalizeSyncedProduct({
                    title: entry.name,
                    price: entry.offers?.price ?? entry.price ?? 0,
                    description: entry.description || '',
                    image: Array.isArray(entry.image) ? entry.image[0] : entry.image,
                    externalUrl: url,
                    source: defaultSource,
                  })
                );
              }
            }
          });
        } catch {
          // Ignore malformed ld+json
        }
      });

      // 2b. Extract Payhip product anchors (/b/...) and surrounding card metadata
      const productAnchors = Array.from(doc.querySelectorAll('a[href*="/b/"], .product-item, .store-product, [data-product-id]'));
      for (const el of productAnchors) {
        const anchor = el.tagName === 'A' ? (el as HTMLAnchorElement) : (el.querySelector('a[href*="/b/"]') as HTMLAnchorElement | null);
        const href = anchor?.getAttribute('href') || '';
        if (!href && !el.getAttribute('data-product-id')) continue;

        const fullUrl = href.startsWith('http')
          ? href
          : href.startsWith('/')
          ? `https://payhip.com${href}`
          : PAYHIP_STORE_URL;

        if (seenUrls.has(fullUrl) && fullUrl !== PAYHIP_STORE_URL) continue;

        const card = el.closest('.product-item, .card, .product-card, .grid-item, li, article, div') || el;
        const imgEl = card.querySelector('img');
        const imgSrc = imgEl?.getAttribute('src') || imgEl?.getAttribute('data-src') || imgEl?.getAttribute('data-lazy-src') || '';

        const titleEl = card.querySelector('.product-title, .title, h2, h3, h4, strong') || anchor;
        const rawTitle = (titleEl?.textContent || imgEl?.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
        if (!rawTitle || rawTitle.length < 2) continue;

        const priceEl = card.querySelector('.product-price, .price, [class*="price"]');
        const priceText = priceEl?.textContent || card.textContent || '';
        const priceMatch = priceText.match(/(?:[$€£]\s*\d+(?:\.\d{1,2})?|\bfree\b)/i);

        const descEl = card.querySelector('.product-description, .description, p');
        const rawDesc = (descEl?.textContent || '').replace(/\s+/g, ' ').trim();

        seenUrls.add(fullUrl);
        results.push(
          normalizeSyncedProduct({
            title: rawTitle,
            price: priceMatch ? priceMatch[0] : 0,
            description: rawDesc,
            image: imgSrc,
            externalUrl: fullUrl,
            source: defaultSource,
          })
        );
      }

      if (results.length > 0) {
        return results;
      }
    } catch {
      // Fall through to URL line parsing
    }
  }

  // 3. Parse plain URLs (one per line, e.g., https://payhip.com/b/xxxxx)
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const urlProducts: Product[] = [];
  for (const line of lines) {
    if (isValidHttpsUrl(line) && (line.includes('payhip.com') || line.includes('gumroad.com'))) {
      const slug = line.split('/').filter(Boolean).pop() || 'Digital Product';
      const readableTitle = slug
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      urlProducts.push(
        normalizeSyncedProduct({
          title: readableTitle,
          externalUrl: line,
          source: line.includes('gumroad.com') ? 'gumroad' : 'payhip',
        })
      );
    }
  }

  return urlProducts;
}

export async function saveSyncedProductsToFirestore(products: Product[]): Promise<number> {
  const collectionPath = 'synced_products';
  let savedCount = 0;

  for (const product of products) {
    const normalized = normalizeSyncedProduct(product, product.createdAt);
    try {
      await setDoc(doc(db, collectionPath, normalized.id), normalized, { merge: false });
      savedCount += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${collectionPath}/${normalized.id}`);
    }
  }

  return savedCount;
}

export async function deleteSyncedProductFromFirestore(productId: string): Promise<void> {
  const path = `synced_products/${productId}`;
  try {
    await deleteDoc(doc(collection(db, 'synced_products'), productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Bookmarklet that runs inside the Store Owner's browser on https://payhip.com/KARTHIKRESI
 * Extracts live DOM products (bypassing Cloudflare cleanly in their own browser session)
 * and copies structured JSON directly to the clipboard for 1-click import into EDSER.
 */
export const PAYHIP_BOOKMARKLET_CODE = `javascript:(function(){try{var items=[],seen={};var cards=document.querySelectorAll('a[href*="/b/"]');cards.forEach(function(a){var href=a.href;if(!href||seen[href])return;var box=a.closest('.product-item,.card,.product-card,.grid-item,div')||a.parentElement||a;var tEl=box.querySelector('.product-title,h2,h3,h4,.title')||a;var title=(tEl.innerText||tEl.textContent||'').replace(/\\s+/g,' ').trim();if(!title||title.length<2)return;var img=box.querySelector('img');var image=img?(img.src||img.getAttribute('data-src')||''):'';var pMatch=(box.innerText||'').match(/[$€£]\\s*\\d+(?:\\.\\d{1,2})?|\\bFree\\b/i);seen[href]=1;items.push({title:title,price:pMatch?pMatch[0]:0,image:image,externalUrl:href,source:'payhip'});});if(!items.length){alert('EDSER Sync: No Payhip product links (/b/...) detected on this view. Scroll down or open your storefront page first.');return;}var out=JSON.stringify(items,null,2);navigator.clipboard.writeText(out).then(function(){alert('EDSER Sync: Captured '+items.length+' Payhip product(s) to your clipboard! Return to your EDSER Store Sync Hub and click Paste / Import.');},function(){prompt('Copy this JSON and paste it into EDSER Store Sync Hub:',out);});}catch(e){alert('EDSER Sync Error: '+e.message);}})();`;
