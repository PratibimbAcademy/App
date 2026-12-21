import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ACADEMY_NAME } from '../../lib/constants';

interface EmailVerificationGateProps {
  academyName?: string;
  primaryColor?: string;
  onVerified?: () => void;
}

export function EmailVerificationGate({
  academyName = ACADEMY_NAME,
  primaryColor = '#1e3a8a',
  onVerified,
}: EmailVerificationGateProps) {
  const { user, profile, resendVerificationEmail, refreshVerificationStatus, signOut } = useAuth();
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setError('');
    setNotice('');
    setResending(true);
    try {
      await resendVerificationEmail();
      setCooldown(60);
      setNotice('सत्यापन लिंक आपके ईमेल पर दोबारा भेज दिया गया है। कृपया अपना इनबॉक्स और Spam/Junk फ़ोल्डर जाँचें।');
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('auth/too-many-requests')) {
        setError('आपने बहुत बार ईमेल भेजा है। कृपया कुछ मिनट इंतज़ार करके दोबारा प्रयास करें।');
      } else {
        setError('सत्यापन ईमेल भेजने में समस्या आई। कृपया थोड़ी देर बाद दोबारा कोशिश करें।');
      }
    } finally {
      setResending(false);
    }
  };

  const handleRefresh = async () => {
    if (checking) return;
    setError('');
    setNotice('');
    setChecking(true);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        setNotice('आपका ईमेल सफलतापूर्वक सत्यापित हो गया है!');
        onVerified?.();
      } else {
        setError(
          'अभी आपका ईमेल सत्यापित नहीं हुआ है। कृपया Gmail में भेजे गए लिंक पर क्लिक करें और फिर यहाँ रिफ्रेश करें।',
        );
      }
    } catch {
      setError('सत्यापन स्थिति जाँचने में समस्या आई। कृपया इंटरनेट कनेक्शन जाँचकर पुनः प्रयास करें।');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col justify-between p-4 sm:p-6">
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-3">
            <div
              className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: primaryColor }}
            >
              <MailCheck className="w-8 h-8" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">{academyName}</p>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">
                ईमेल सत्यापन आवश्यक है
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              हमने आपके Gmail पते पर एक सत्यापन लिंक (Verification Link) भेजा है।
              जब तक आपका ईमेल सत्यापित नहीं हो जाता, आपको Student Dashboard और Paid Content का एक्सेस नहीं मिलेगा।
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
            <div className="text-xs font-semibold text-slate-500">पंजीकृत ईमेल पता</div>
            <div className="font-mono text-sm font-bold text-slate-900 break-all">
              {user?.email || profile?.email || '—'}
            </div>
            {profile?.phone && (
              <div className="text-xs text-slate-600 pt-1 tabular-nums">
                मोबाइल: <span className="font-semibold">{profile.phone}</span>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 leading-relaxed flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <span className="font-semibold">ध्यान दें:</span> Gmail इनबॉक्स में ईमेल न दिखे तो कृपया{' '}
              <span className="font-semibold">Spam / Junk / Promotions</span> फ़ोल्डर अवश्य जाँचें। लिंक खोलने के बाद नीचे{' '}
              <span className="font-semibold">&ldquo;सत्यापन स्थिति रिफ्रेश करें&rdquo;</span> बटन दबाएँ।
            </div>
          </div>

          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleRefresh()}
              className="w-full min-h-[48px] px-4 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: primaryColor }}
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'स्थिति जाँची जा रही है…' : 'सत्यापन स्थिति रिफ्रेश करें'}
            </button>

            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={() => void handleResend()}
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {resending
                ? 'ईमेल भेजा जा रहा है…'
                : cooldown > 0
                  ? `दोबारा भेजें (${cooldown}s)`
                  : 'सत्यापन ईमेल दोबारा भेजें'}
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              लॉगआउट करें / दूसरा खाता चुनें
            </button>
          </div>
        </div>
      </div>

      <footer className="pt-5 text-center">
        <a
          href="#/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          <Lock className="w-3.5 h-3.5" />
          Admin Login
        </a>
      </footer>
    </div>
  );
}
