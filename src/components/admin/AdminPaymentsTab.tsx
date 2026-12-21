import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  QrCode,
  Save,
  Search,
  Settings2,
  X,
  XCircle,
} from 'lucide-react';
import { formatReadableDate } from '../../lib/firestoreService';
import {
  approvePaymentAtomic,
  rejectPayment,
  savePaymentSettings,
} from '../../lib/paymentService';
import { syncPaymentReviewedToSheets } from '../../lib/sheetsSync';
import { autoNotifyPaymentReviewed } from '../../lib/notificationService';
import { isSafeExternalUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';
import { ImageUploadField } from './ImageUploadField';
import type { PaymentRecord, PaymentSettings, PaymentStatus } from '../../types';

interface AdminPaymentsTabProps {
  paymentSettings: PaymentSettings;
  payments: PaymentRecord[];
  reviewerEmail: string;
  onChanged: () => Promise<void>;
}

export function AdminPaymentsTab({
  paymentSettings,
  payments,
  reviewerEmail,
  onChanged,
}: AdminPaymentsTabProps) {
  const [subTab, setSubTab] = useState<'requests' | 'settings'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('pending');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Settings form state
  const [upiId, setUpiId] = useState(paymentSettings.upiId);
  const [payeeName, setPayeeName] = useState(paymentSettings.payeeName);
  const [qrCodeUrl, setQrCodeUrl] = useState(paymentSettings.qrCodeUrl);
  const [instructions, setInstructions] = useState(paymentSettings.instructions);
  const [supportPhone, setSupportPhone] = useState(paymentSettings.supportPhone);
  const [isEnabled, setIsEnabled] = useState(paymentSettings.isEnabled);
  const [savingSettings, setSavingSettings] = useState(false);

  // Review modal state
  const [selected, setSelected] = useState<PaymentRecord | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [processing, setProcessing] = useState(false);

  const utrCounts = useMemo(() => {
    const map = new Map<string, number>();
    payments.forEach((p) => {
      const key = p.utr.trim().toUpperCase();
      if (key) map.set(key, (map.get(key) ?? 0) + 1);
    });
    return map;
  }, [payments]);

  const counts = useMemo(() => {
    return {
      all: payments.length,
      pending: payments.filter((p) => p.status === 'pending').length,
      approved: payments.filter((p) => p.status === 'approved').length,
      rejected: payments.filter((p) => p.status === 'rejected').length,
      revenue: payments
        .filter((p) => p.status === 'approved')
        .reduce((sum, p) => sum + (p.amount || 0), 0),
    };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        p.studentPhone.toLowerCase().includes(q) ||
        p.studentEmail.toLowerCase().includes(q) ||
        p.itemTitle.toLowerCase().includes(q) ||
        p.utr.toLowerCase().includes(q)
      );
    });
  }, [payments, statusFilter, search]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (isEnabled && !upiId.trim()) {
      setError('Enter a valid UPI ID before enabling UPI payments.');
      return;
    }
    if (isEnabled && !payeeName.trim()) {
      setError('Enter a payee name before enabling UPI payments.');
      return;
    }
    setSavingSettings(true);
    try {
      await savePaymentSettings({
        upiId,
        payeeName,
        qrCodeUrl,
        instructions,
        supportPhone,
        isEnabled,
      });
      setNotice('UPI & QR payment settings saved.');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payment settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleApprove = async (payment: PaymentRecord) => {
    setProcessing(true);
    setError('');
    setNotice('');
    try {
      const noteText = adminNote.trim() || 'Verified and unlocked.';
      await approvePaymentAtomic({
        payment,
        reviewerEmail,
        adminNote: noteText,
      });
      void syncPaymentReviewedToSheets(payment.id);
      void autoNotifyPaymentReviewed({
        userId: payment.userId,
        itemTitle: payment.itemTitle,
        itemType: payment.itemType,
        amount: payment.amount,
        status: 'approved',
        adminNote: noteText,
      });
      setSelected(null);
      setAdminNote('');
      setNotice(`Approved payment and unlocked "${payment.itemTitle}" for ${payment.studentName}.`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async (payment: PaymentRecord) => {
    setProcessing(true);
    setError('');
    setNotice('');
    try {
      const noteText =
        adminNote.trim() || 'Payment could not be verified. Please check UTR/screenshot.';
      await rejectPayment({
        payment,
        reviewerEmail,
        adminNote: noteText,
      });
      void syncPaymentReviewedToSheets(payment.id);
      void autoNotifyPaymentReviewed({
        userId: payment.userId,
        itemTitle: payment.itemTitle,
        itemType: payment.itemType,
        amount: payment.amount,
        status: 'rejected',
        adminNote: noteText,
      });
      setSelected(null);
      setAdminNote('');
      setNotice(`Rejected payment request from ${payment.studentName}.`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">UPI &amp; QR Payments</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Verify student UTR &amp; screenshots manually. Paid items unlock only after approval.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'requests' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Requests ({counts.pending} Pending)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'settings' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            UPI &amp; QR Settings
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Pending Review</div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{counts.pending}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Approved</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{counts.approved}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Rejected</div>
          <div className="text-2xl font-bold text-rose-700 tabular-nums mt-1">{counts.rejected}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs text-slate-500">Verified Revenue</div>
          <div className="text-2xl font-bold text-blue-900 tabular-nums mt-1">
            ₹{counts.revenue.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      {subTab === 'settings' ? (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 max-w-2xl"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-blue-900" />
                Payment Receiving Configuration
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                All student UPI links and QR codes read dynamically from here — nothing is hardcoded.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              Payments Active
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                UPI ID (VPA) *
              </label>
              <input
                type="text"
                maxLength={120}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis / academy@ybl"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Payee / Academy Name *
              </label>
              <input
                type="text"
                maxLength={120}
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                placeholder="Pratibimb Academy"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <ImageUploadField
            label="UPI QR Code Image URL (JPG / PNG / WEBP or Google Drive Link)"
            value={qrCodeUrl}
            onChange={setQrCodeUrl}
            folder="payment_qr"
            placeholder="https://… QR image URL or public Google Drive link"
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Payment Support Phone / WhatsApp (Optional)
            </label>
            <input
              type="text"
              maxLength={40}
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              placeholder="+91 9XXXXXXXXX"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Instructions Shown to Students
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm leading-relaxed"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-6 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving…' : 'Save Payment Settings'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto w-fit">
              {(
                [
                  { id: 'pending', label: `Pending (${counts.pending})` },
                  { id: 'approved', label: `Approved (${counts.approved})` },
                  { id: 'rejected', label: `Rejected (${counts.rejected})` },
                  { id: 'all', label: `All (${counts.all})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    statusFilter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, UTR, item…"
                className="w-full sm:w-64 h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm"
              />
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              No payment requests match this filter.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-5 py-3 font-semibold">Student</th>
                      <th className="text-left px-4 py-3 font-semibold">Item</th>
                      <th className="text-right px-4 py-3 font-semibold">Amount</th>
                      <th className="text-left px-4 py-3 font-semibold">UTR / Method</th>
                      <th className="text-left px-4 py-3 font-semibold">Status</th>
                      <th className="text-right px-5 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((p) => {
                      const isDupUtr = (utrCounts.get(p.utr.trim().toUpperCase()) ?? 0) > 1;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-slate-900">{p.studentName}</div>
                            <div className="text-xs text-slate-500 font-mono">
                              {p.studentPhone || p.studentEmail || p.userId}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="text-[11px] uppercase text-slate-500">{p.itemType}</div>
                            <div className="font-medium text-slate-800 max-w-[200px] truncate">
                              {p.itemTitle}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                            ₹{p.amount}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-mono text-xs text-slate-900 flex items-center gap-1.5">
                              {p.utr}
                              {isDupUtr && (
                                <span
                                  title="Duplicate UTR found across multiple requests"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  Dup
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {p.paymentMethod === 'qr_code' ? 'QR Code' : 'UPI App'} ·{' '}
                              {formatReadableDate(p.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold capitalize px-2.5 py-1 rounded-full ${
                                p.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : p.status === 'rejected'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(p);
                                setAdminNote(p.adminNote || '');
                                setError('');
                              }}
                              className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {p.status === 'pending' ? 'Verify' : 'Details'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Verification Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Payment Verification</h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{selected.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(utrCounts.get(selected.utr.trim().toUpperCase()) ?? 0) > 1 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Warning: This UTR ({selected.utr}) appears on more than one payment submission. Double-check your bank statement before approving.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="bg-slate-50 rounded-xl p-4 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Student</div>
                <div className="font-bold text-slate-900">{selected.studentName}</div>
                <div className="text-xs text-slate-600 font-mono">
                  {selected.studentPhone || selected.studentEmail || '—'}
                </div>
                <div className="text-[11px] text-slate-400 font-mono truncate">UID: {selected.userId}</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-4 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Purchase</div>
                <div className="font-bold text-slate-900">{selected.itemTitle}</div>
                <div className="text-xs text-slate-600 capitalize">
                  Type: {selected.itemType} · Method:{' '}
                  {selected.paymentMethod === 'qr_code' ? 'QR Code' : 'UPI App'}
                </div>
                <div className="text-base font-extrabold text-blue-900 tabular-nums">
                  ₹{selected.amount}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">UTR / Transaction ID</span>
                <span className="font-mono font-bold text-slate-900">{selected.utr}</span>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 block">Submitted</span>
                <span className="text-xs font-medium text-slate-700">
                  {formatReadableDate(selected.createdAt)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Payment Screenshot Proof</span>
                {isSafeExternalUrl(selected.screenshotUrl) && (
                  <a
                    href={isSafeExternalUrl(selected.screenshotUrl) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-blue-900 hover:underline"
                  >
                    Open Full Image
                  </a>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden max-h-[360px] flex items-center justify-center">
                <SafeImage
                  src={selected.screenshotUrl}
                  alt={`Payment proof ${selected.utr}`}
                  className="max-h-[360px] w-auto object-contain"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Verification Note
              </label>
              <input
                type="text"
                maxLength={500}
                disabled={selected.status !== 'pending'}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Optional note (e.g. Verified on HDFC statement / Wrong UTR)"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-50"
              />
            </div>

            {selected.status === 'pending' ? (
              <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleReject(selected)}
                  className="min-h-[44px] px-5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Reject Payment
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleApprove(selected)}
                  className="min-h-[44px] px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {processing ? 'Processing…' : 'Approve & Unlock'}
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600">
                Reviewed by <span className="font-semibold text-slate-800">{selected.reviewedBy || 'Admin'}</span> on{' '}
                {formatReadableDate(selected.reviewedAt || selected.updatedAt)} · Status:{' '}
                <span className="font-semibold capitalize">{selected.status}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
