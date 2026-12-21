import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { ACADEMY_NAME } from '../../lib/constants';
import {
  buildFacebookShareUrl,
  buildItemDirectLink,
  buildPromotionMessage,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  copyTextToClipboard,
  formatPromotionPrice,
  getPromotionTypeLabel,
  isNativeShareSupported,
  shareWithNativeSheet,
  type PromotionItem,
} from '../../lib/promotionService';
import { isSafeExternalUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';

interface SharePromoteModalProps {
  item: PromotionItem | null;
  academyName?: string;
  onClose: () => void;
}

export function SharePromoteModal({
  item,
  academyName = ACADEMY_NAME,
  onClose,
}: SharePromoteModalProps) {
  const directLink = useMemo(
    () => (item ? buildItemDirectLink(item.itemType, item.id) : ''),
    [item],
  );
  const defaultMessage = useMemo(
    () => (item ? buildPromotionMessage(item, academyName, directLink) : ''),
    [item, academyName, directLink],
  );

  const [message, setMessage] = useState(defaultMessage);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedThumb, setCopiedThumb] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  useEffect(() => {
    setMessage(defaultMessage);
    setCopiedText(false);
    setCopiedLink(false);
    setCopiedThumb(false);
    setStatusNote('');
  }, [defaultMessage]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const typeLabel = getPromotionTypeLabel(item.itemType);
  const priceLabel = formatPromotionPrice(item.isFree, item.price);
  const safeThumb = item.thumbnail && isSafeExternalUrl(item.thumbnail) ? item.thumbnail : '';
  const telegramUrl = buildTelegramShareUrl(directLink, message);
  const whatsappUrl = buildWhatsAppShareUrl(message);
  const facebookUrl = buildFacebookShareUrl(directLink, message);
  const nativeSupported = isNativeShareSupported();

  const handleCopyText = async () => {
    const ok = await copyTextToClipboard(message);
    if (ok) {
      setCopiedText(true);
      setStatusNote('Promotional message copied to clipboard.');
      window.setTimeout(() => setCopiedText(false), 2000);
    } else {
      setStatusNote('Could not copy automatically. Please select and copy the text box.');
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(directLink);
    if (ok) {
      setCopiedLink(true);
      setStatusNote('Direct item link copied to clipboard.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } else {
      setStatusNote('Could not copy link automatically. Please select the link field.');
    }
  };

  const handleCopyThumb = async () => {
    if (!safeThumb) return;
    const ok = await copyTextToClipboard(safeThumb);
    if (ok) {
      setCopiedThumb(true);
      setStatusNote('Thumbnail image URL copied.');
      window.setTimeout(() => setCopiedThumb(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    setStatusNote('');
    const result = await shareWithNativeSheet({
      title: `${academyName} — ${item.title}`,
      text: message,
      url: directLink,
    });
    if (result === 'shared') {
      setStatusNote('Shared via device share menu.');
    } else if (result === 'unsupported') {
      const copied = await copyTextToClipboard(message);
      setStatusNote(
        copied
          ? 'Device share menu is unavailable on this browser. Promotional message copied instead.'
          : 'Device share menu is unavailable on this browser. Use Telegram, WhatsApp, Facebook, or Copy Text.',
      );
    } else if (result === 'failed') {
      setStatusNote('Could not open the share menu. Try copying the message or using a direct app button.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share and promote ${item.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-slate-100 px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-900/10 text-blue-900 flex items-center justify-center shrink-0">
              <Share2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">Share / Promote</h2>
              <p className="text-xs text-slate-500 truncate">{typeLabel} · Ready for social media</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Promotion Card Preview */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex gap-3.5 items-start">
            <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-200 border border-slate-200 shrink-0">
              <SafeImage
                src={item.thumbnail}
                alt={item.title}
                fallbackTitle={item.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="text-blue-900 uppercase tracking-wide">{typeLabel}</span>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className={item.isFree ? 'text-emerald-700' : 'text-amber-700'}>
                  {priceLabel}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{item.title}</h3>
              {item.description && (
                <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
              )}
              {safeThumb && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyThumb()}
                    className="text-[11px] font-semibold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedThumb ? <Check className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    {copiedThumb ? 'Thumbnail Copied' : 'Copy Thumbnail URL'}
                  </button>
                  <a
                    href={safeThumb}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open Image
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Direct Link Box */}
          <div className="space-y-1.5">
            <label htmlFor="share-direct-link" className="block text-xs font-semibold text-slate-700">
              Direct Item Link
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="share-direct-link"
                type="text"
                readOnly
                value={directLink}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono text-slate-700"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Link2 className="w-4 h-4" />}
                {copiedLink ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          </div>

          {/* Editable Promotional Message */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="share-promo-text" className="block text-xs font-semibold text-slate-700">
                Promotional Message (Editable)
              </label>
              <button
                type="button"
                onClick={() => {
                  setMessage(defaultMessage);
                  setStatusNote('Reset to default promotional message.');
                }}
                className="text-xs font-semibold text-slate-600 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>
            <textarea
              id="share-promo-text"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-slate-300 focus:border-blue-900 focus:ring-2 focus:ring-blue-900/15 outline-none text-sm leading-relaxed text-slate-900 resize-y"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>Edit freely (Hindi/English supported) before sending.</span>
              <span className="tabular-nums">{message.length} chars</span>
            </div>
          </div>

          {/* Social Share Actions */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">Share Directly To</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                Share to Telegram
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Share to WhatsApp
              </a>

              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Share to Facebook
              </a>

              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                {nativeSupported ? 'More Apps (Share)' : 'Device Share'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Each button opens the selected app with your content ready. Review and tap Send/Post manually. On Facebook mobile app, copy the text below if Facebook only loads the link.
            </p>
          </div>

          {/* Copy Promotional Text CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="min-h-[46px] px-4 rounded-xl border border-blue-900/25 bg-blue-50 hover:bg-blue-100 text-blue-950 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedText ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              {copiedText ? 'Message Copied!' : 'Copy Promotional Text'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Link2 className="w-4 h-4" />}
              {copiedLink ? 'Link Copied!' : 'Copy Direct Item Link'}
            </button>
          </div>

          {statusNote && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
            >
              {statusNote}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
