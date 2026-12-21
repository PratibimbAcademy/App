import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Save,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import appsScriptCode from '../../../google-apps-script/Code.gs?raw';
import {
  DEFAULT_SHEETS_SYNC_SETTINGS,
  fetchSheetsSyncSettings,
  isValidAppsScriptWebAppUrl,
  runSheetsBackfillPage,
  saveSheetsSyncSettings,
  testSheetsConnection,
} from '../../lib/sheetsSync';

const SHEET_TABS = [
  { name: 'Students', desc: 'Student ID, Name, Mobile, Email, Registration Date' },
  { name: 'Login History', desc: 'Student ID, Login Date, Last Login, Count' },
  { name: 'Course Purchases', desc: 'Confirmed / Approved Purchases only (no Pending/Rejected)' },
  { name: 'Payment Records', desc: 'Student ID, Item, Amount, UTR, Status, Approval Date' },
  { name: 'Test Results', desc: 'Attempt ID, Test Name, Date, Marks, Percentage' },
  { name: 'Rankings', desc: 'Overall Ranking + Test-wise Ranking (auto-recalculated)' },
  { name: 'Student Activity', desc: 'Login, Registration, Payment & Test Attempt logs' },
];

export function AdminSheetsSyncTab() {
  const [webAppUrl, setWebAppUrl] = useState(DEFAULT_SHEETS_SYNC_SETTINGS.webAppUrl);
  const [sheetUrl, setSheetUrl] = useState(DEFAULT_SHEETS_SYNC_SETTINGS.sheetUrl);
  const [isEnabled, setIsEnabled] = useState(DEFAULT_SHEETS_SYNC_SETTINGS.isEnabled);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    setError('');
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedCode(true);
      setNotice('पूरा Code.gs (बिना किसी formatting error के) कॉपी हो गया। अब Apps Script में Paste करें।');
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setError('Clipboard permission blocked. कृपया "Download Code.gs" बटन का उपयोग करें।');
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setNotice('Code.gs फ़ाइल डाउनलोड हो गई।');
  };

  useEffect(() => {
    let active = true;
    fetchSheetsSyncSettings(true)
      .then((s) => {
        if (!active) return;
        setWebAppUrl(s.webAppUrl);
        setSheetUrl(s.sheetUrl);
        setIsEnabled(s.isEnabled);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await saveSheetsSyncSettings({ webAppUrl, sheetUrl, isEnabled });
      setNotice('Google Sheets Live Sync settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setError('');
    setNotice('');
    if (!isValidAppsScriptWebAppUrl(webAppUrl)) {
      setError('कृपया सही Apps Script Web App URL डालें (https://script.google.com/macros/s/.../exec)।');
      return;
    }
    setTesting(true);
    try {
      const resp = await testSheetsConnection(webAppUrl);
      if (!resp.ok) {
        setError(resp.error || 'Connection failed. Check Apps Script deployment permissions.');
      } else {
        setNotice(
          'कनेक्शन सफल! सभी 7 Google Sheet tabs स्वतः बना/चेक कर दिए गए हैं। अब Live Sync चालू कर सकते हैं।',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Apps Script Web App.');
    } finally {
      setTesting(false);
    }
  };

  const handleBackfillAll = async () => {
    setError('');
    setNotice('');
    setBackfillStatus('');
    if (!isValidAppsScriptWebAppUrl(webAppUrl)) {
      setError('पहले सही Apps Script Web App URL जोड़ें और Save करें।');
      return;
    }
    setBackfilling(true);
    const collections: Array<{ key: 'users' | 'payments' | 'entitlements' | 'attempts'; label: string }> = [
      { key: 'users', label: 'Students' },
      { key: 'payments', label: 'Payment Records' },
      { key: 'entitlements', label: 'Confirmed Purchases' },
      { key: 'attempts', label: 'Test Results & Rankings' },
    ];
    try {
      const summary: string[] = [];
      for (const col of collections) {
        let pageToken = '';
        let total = 0;
        do {
          setBackfillStatus(`Syncing ${col.label}… (${total} done)`);
          const page = await runSheetsBackfillPage({
            collection: col.key,
            pageToken,
            overrideUrl: webAppUrl,
          });
          total += page.processed;
          pageToken = page.nextPageToken;
        } while (pageToken);
        summary.push(`${col.label}: ${total}`);
      }
      setBackfillStatus('');
      setNotice(`मौजूदा डेटा सफलतापूर्वक Sync हो गया (Duplicate के बिना) — ${summary.join(' · ')}`);
    } catch (err) {
      setBackfillStatus('');
      setError(err instanceof Error ? err.message : 'Backfill failed.');
    } finally {
      setBackfilling(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading Google Sheets settings…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Table2 className="w-6 h-6 text-emerald-700" />
            Live Google Sheets Sync
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Automatic sync via Google Apps Script + Firebase ID Token Verification (No Blaze Plan needed).
          </p>
        </div>
        {sheetUrl.trim().startsWith('https://') && (
          <a
            href={sheetUrl.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 w-fit"
          >
            Open Google Sheet
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="mt-1 w-4 h-4 rounded border-slate-300"
          />
          <div>
            <div className="text-sm font-bold text-slate-900">Enable Automatic Live Google Sheets Sync</div>
            <div className="text-xs text-slate-600 mt-0.5">
              चालू होने पर Registration, Login, Payment, Approval, Test Result और Overall/Test-wise Rankings अपने आप आपकी Sheet में अपडेट होंगे।
            </div>
          </div>
        </label>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Google Apps Script Web App URL *
          </label>
          <input
            type="url"
            value={webAppUrl}
            onChange={(e) => setWebAppUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:border-blue-900"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Deploy → New deployment → Web app → Execute as: Me · Who has access: Anyone → Copy `/exec` URL।
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Your Google Sheet Link (Optional quick-open shortcut)
          </label>
          <input
            type="url"
            value={sheetUrl}
            onChange={(e) => setSheetUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-blue-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Settings'}
          </button>

          <button
            type="button"
            disabled={testing || backfilling}
            onClick={() => void handleTest()}
            className="min-h-[44px] px-5 rounded-xl border border-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {testing ? 'Testing…' : 'Test & Auto-Create 7 Tabs'}
          </button>

          <button
            type="button"
            disabled={backfilling || testing}
            onClick={() => void handleBackfillAll()}
            className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${backfilling ? 'animate-spin' : ''}`} />
            {backfilling ? 'Syncing…' : 'Sync Existing Data'}
          </button>
        </div>

        {backfillStatus && (
          <div className="text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-xl px-3.5 py-2.5">
            {backfillStatus}
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Auto-Managed 7 Sheet Tabs</h2>
          <div className="divide-y divide-slate-100">
            {SHEET_TABS.map((t, idx) => (
              <div key={t.name} className="py-2.5 flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-900 text-xs font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{t.name}</div>
                  <div className="text-xs text-slate-500">{t.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-emerald-950 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            Security Guarantees
          </h2>
          <ul className="space-y-2 text-xs text-emerald-900 leading-relaxed list-disc pl-4">
            <li>कोई Google Service Account Key, Password, OTP या Secret Key Frontend में नहीं है।</li>
            <li>हर request में Firebase ID Token Google server से verify होता है, और असली डेटा Firestore REST API से पढ़ा जाता है।</li>
            <li>एक विद्यार्थी दूसरे विद्यार्थी का रिकॉर्ड नहीं लिख सकता।</li>
            <li><strong>Course Purchases</strong> में केवल Admin-Approved पेमेंट ही <strong>Confirmed</strong> के रूप में दर्ज होते हैं।</li>
            <li>हर Sheet में Unique Key (Upsert) और LockService से Duplicate rows रोकी जाती हैं।</li>
            <li><strong>Rankings</strong> में <strong>Overall</strong> और <strong>Test-wise</strong> दोनों रैंकिंग स्वतः अपडेट होती हैं।</li>
          </ul>
          <div className="pt-2 border-t border-emerald-200/80 space-y-2.5">
            <p className="text-[11px] text-emerald-900 font-medium">
              मोबाइल से बिना Syntax Error के सीधे सटीक <span className="font-mono font-bold">Code.gs</span> कॉपी या डाउनलोड करें:
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCode ? 'Copied!' : 'Copy Code.gs'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCode}
                className="min-h-[40px] px-4 rounded-xl border border-emerald-700 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Code.gs
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
