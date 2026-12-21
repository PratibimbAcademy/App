import { ACADEMY_NAME } from './constants';
import { isSafeExternalUrl } from './sanitize';

export type PromotionItemType = 'course' | 'series' | 'note';

export interface PromotionItem {
  itemType: PromotionItemType;
  id: string;
  title: string;
  description?: string;
  isFree: boolean;
  price?: number;
  thumbnail?: string;
  subject?: string;
  folderId?: string;
  extraLabel?: string;
}

export function getPromotionTypeLabel(itemType: PromotionItemType): string {
  switch (itemType) {
    case 'course':
      return 'Course';
    case 'series':
      return 'Test Series';
    case 'note':
      return 'Notes (PDF)';
  }
}

export function buildItemDirectLink(itemType: PromotionItemType, id: string): string {
  const base =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  const params = new URLSearchParams({
    promote: itemType,
    id: id.trim(),
  });
  return base ? `${base}?${params.toString()}` : `?${params.toString()}`;
}

export function formatPromotionPrice(isFree: boolean, price?: number): string {
  if (isFree) return 'FREE';
  const num = Number(price) || 0;
  return num > 0 ? `Paid - ₹${num}` : 'Paid';
}

export function buildPromotionMessage(
  item: PromotionItem,
  academyName = ACADEMY_NAME,
  directLink?: string,
): string {
  const brand = (academyName || ACADEMY_NAME).trim();
  const typeLabel = getPromotionTypeLabel(item.itemType);
  const priceLabel = formatPromotionPrice(item.isFree, item.price);
  const url = directLink || buildItemDirectLink(item.itemType, item.id);
  const cleanDesc = (item.description || '').replace(/\s+/g, ' ').trim();
  const trimmedDesc =
    cleanDesc.length > 260 ? `${cleanDesc.slice(0, 257).trimEnd()}...` : cleanDesc;
  const safeThumb = item.thumbnail && isSafeExternalUrl(item.thumbnail) ? item.thumbnail.trim() : '';

  const lines: string[] = [
    `${brand} — New ${typeLabel}!`,
    '',
    `📌 ${item.title.trim()}`,
  ];

  if (item.subject?.trim()) {
    lines.push(`📚 Subject: ${item.subject.trim()}`);
  }
  if (item.extraLabel?.trim()) {
    lines.push(`🗓️ ${item.extraLabel.trim()}`);
  }
  if (trimmedDesc) {
    lines.push('', trimmedDesc);
  }

  lines.push('', `💰 Status: ${priceLabel}`);
  if (safeThumb) {
    lines.push(`🖼️ Preview: ${safeThumb}`);
  }
  lines.push(`🔗 Open now: ${url}`);
  lines.push('', `Join ${brand} today!`);

  return lines.join('\n');
}

export function buildTelegramShareUrl(url: string, text: string): string {
  const safeUrl = isSafeExternalUrl(url) ? url : '';
  const params = new URLSearchParams();
  if (safeUrl) params.set('url', safeUrl);
  // Telegram appends `text` next to `url`; remove duplicated trailing URL line only if exact match isn't required.
  params.set('text', text);
  return `https://t.me/share/url?${params.toString()}`;
}

export function buildWhatsAppShareUrl(text: string): string {
  const params = new URLSearchParams({ text });
  return `https://wa.me/?${params.toString()}`;
}

export function buildFacebookShareUrl(url: string, quote: string): string {
  const params = new URLSearchParams();
  if (isSafeExternalUrl(url)) params.set('u', url);
  if (quote.trim()) params.set('quote', quote);
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted WebViews / non-HTTPS contexts
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function isNativeShareSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export type NativeShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed';

export async function shareWithNativeSheet(params: {
  title: string;
  text: string;
  url: string;
}): Promise<NativeShareOutcome> {
  if (!isNativeShareSupported()) return 'unsupported';
  try {
    await navigator.share({
      title: params.title,
      text: params.text,
      url: isSafeExternalUrl(params.url) ? params.url : undefined,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'failed';
  }
}
