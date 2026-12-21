import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  isGoogleDriveUrl,
  normalizeImageUrl,
  validateExternalResourceUrl,
} from '../../lib/driveLinks';
import {
  buildUpiIntentUrl,
  submitPaymentRequest,
  validateUtr,
} from '../../lib/paymentService';
import { syncPaymentSubmittedToSheets } from '../../lib/sheetsSync';
import { SafeImage } from '../SafeImage';
import type {
  PaymentItemType,
  PaymentMethod,
  PaymentSettings,
} from '../../types';

export interface CheckoutTarget {
  itemType: PaymentItemType;
  itemId: string;
  itemTitle: string;
  amount: number;
}

interface PaymentCheckoutModalProps {
  target: CheckoutTarget | null;
  settings: PaymentSettings;
  userId: string;
  studentName: string;
  studentPhone: string;
  studentEmail: string;
  primaryColor: string;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
}

export function PaymentCheckoutModal({
  target,
  settings,
  userId,
  studentName,
  studentPhone,
  studentEmail,
  primaryColor,
  onClose,
  onSubmitted,
}: PaymentCheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('upi_intent');
  const [utr, setUtr] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);

  if (!target) return null;

  const isConfigured = settings.isEnabled && Boolean(settings.upiId.trim());
  const upiUrl = isConfigured
    ? buildUpiIntentUrl({
        upiId: settings.upiId,
        payeeName: settings.payeeName || 'Pratibimb Academy',
        amount: target.amount,
        note: `${target.itemType.toUpperCase()}: ${target.itemTitle}`,
      })
    : '';

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(settings.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const utrErr = validateUtr(utr);
    if (utrErr) {
      setError(utrErr);
      return;
    }
    const urlErr = validateExternalResourceUrl(screenshotUrl);
    if (urlErr) {
      setError(`Payment screenshot link: ${urlErr}`);
      return;
    }
    const finalScreenshotUrl = normalizeImageUrl(screenshotUrl.trim());
    if (finalScreenshotUrl.length < 10 || finalScreenshotUrl.length > 1200) {
      setError('Enter a valid payment screenshot URL (between 10 and 1200 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const paymentId = await submitPaymentRequest({
        userId,
        studentName: studentName || 'Student',
        studentPhone,
        studentEmail,
        itemType: target.itemType,
        itemId: target.itemId,
        itemTitle: target.itemTitle,
        amount: target.amount,
        paymentMethod: method,
        utr,
        screenshotUrl: finalScreenshotUrl,
      });
      void syncPaymentSubmittedToSheets(paymentId);
      setSubmittedOk(true);
      await onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase text-slate-500">
              Secure UPI Checkout · {target.itemType}
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{target.itemTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedOk ? (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900">Payment Proof Submitted!</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Status: <span className="font-semibold text-amber-700">Pending Verification</span>.
                Your purchase will unlock automatically after the admin verifies your UTR (
                <span className="font-mono font-semibold">{utr.trim().toUpperCase()}</span>) and screenshot.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-6 rounded-xl text-white text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              Done
            </button>
          </div>
        ) : !isConfigured ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 space-y-2">
            <div className="font-bold">UPI Payment Not Configured Yet</div>
            <p className="text-xs leading-relaxed">
              The academy admin has not configured receiving UPI details yet. Please check back soon or contact support.
            </p>
            {settings.supportPhone && (
              <div className="text-xs font-semibold pt-1">Support: {settings.supportPhone}</div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Exact Amount & UPI ID Banner */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">Payable Amount</div>
                <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  ₹{target.amount}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">{settings.payeeName}</div>
              </div>
              <div className="text-right min-w-0">
                <div className="text-[11px] text-slate-500">UPI ID</div>
                <div className="font-mono text-xs font-bold text-slate-900 truncate max-w-[180px]">
                  {settings.upiId}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyUpi()}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                  style={{ color: primaryColor }}
                >
                  <Copy className="w-3 h-3" />
                  {copied ? 'Copied!' : 'Copy UPI ID'}
                </button>
              </div>
            </div>

            {/* Dual Payment Method Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMethod('upi_intent')}
                className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  method === 'upi_intent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                Direct UPI App
              </button>
              <button
                type="button"
                onClick={() => setMethod('qr_code')}
                className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  method === 'qr_code' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <QrCode className="w-4 h-4" />
                Scan QR Code
              </button>
            </div>

            {method === 'upi_intent' ? (
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-center">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tap below on your mobile phone to open Google Pay, PhonePe, Paytm, or any UPI app with the exact amount pre-filled.
                </p>
                {upiUrl && (
                  <a
                    href={upiUrl}
                    className="w-full min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Pay Now · ₹{target.amount}
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 text-center">
                {settings.qrCodeUrl ? (
                  <div className="mx-auto w-56 h-56 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center p-2">
                    <SafeImage
                      src={settings.qrCodeUrl}
                      alt="Academy UPI QR Code"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="py-6 text-xs text-amber-800 bg-amber-50 rounded-xl">
                    QR code has not been uploaded yet. Use Direct UPI App or pay to{' '}
                    <span className="font-mono font-bold">{settings.upiId}</span>.
                  </div>
                )}
                <div className="text-xs text-slate-600">
                  Scan &amp; pay exact amount{' '}
                  <span className="font-bold text-slate-900">₹{target.amount}</span> to{' '}
                  <span className="font-mono font-semibold text-slate-900">{settings.upiId}</span>
                </div>
              </div>
            )}

            {settings.instructions && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                {settings.instructions}
              </p>
            )}

            {/* Payment Proof Submission */}
            <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-slate-200">
              <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Step 2 · Submit Payment Proof
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  UTR / Transaction ID *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="e.g. 435612345678"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono uppercase"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Payment Screenshot Link (Google Drive or Image URL) *
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    required
                    maxLength={1200}
                    value={screenshotUrl}
                    onChange={(e) => setScreenshotUrl(e.target.value)}
                    onBlur={() => {
                      const trimmed = screenshotUrl.trim();
                      if (isGoogleDriveUrl(trimmed)) {
                        setScreenshotUrl(normalizeImageUrl(trimmed));
                      }
                    }}
                    placeholder="https://drive.google.com/file/d/…/view?usp=sharing"
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm"
                  />
                </div>
                {isGoogleDriveUrl(screenshotUrl) && (
                  <p className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Google Drive link detected — make sure sharing is &ldquo;Anyone with the link → Viewer&rdquo;.
                  </p>
                )}
                {screenshotUrl.trim() && (
                  <div className="w-full h-36 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center p-1">
                    <SafeImage
                      src={screenshotUrl}
                      alt="Payment screenshot preview"
                      className="max-h-full w-auto object-contain"
                    />
                  </div>
                )}
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Upload your payment screenshot to Google Drive (set access to &ldquo;Anyone with the link → Viewer&rdquo;) or any image link host, then paste the URL above.
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Submitting proof creates a Pending request. Access is unlocked only after admin verifies your UTR and screenshot and approves your payment.
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                {submitting ? 'Submitting Proof…' : 'Submit Payment for Verification'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
