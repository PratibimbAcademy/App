import { useState, type FormEvent } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface PhoneAuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  title?: string;
}

function getHindiAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('auth/email-already-in-use')) {
    return 'यह ईमेल पहले से पंजीकृत है। कृपया "लॉगिन करें" टैब से लॉगिन करें।';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'कृपया एक सही Gmail / ईमेल पता दर्ज करें।';
  }
  if (raw.includes('auth/weak-password')) {
    return 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'ईमेल या पासवर्ड गलत है। कृपया दोबारा जाँच कर प्रयास करें।';
  }
  if (raw.includes('auth/user-disabled')) {
    return 'यह खाता अस्थायी रूप से बंद है। कृपया एकेडमी एडमिन से संपर्क करें।';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'बहुत अधिक प्रयास हो गए हैं। कृपया कुछ मिनट बाद दोबारा कोशिश करें।';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Firebase Console में Email/Password साइन-इन अभी चालू नहीं है। (Authentication → Sign-in method → Email/Password चालू करें।)';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'यह डोमेन Firebase Authorized Domains में जोड़ा नहीं गया है। (Authentication → Settings → Authorized domains में जोड़ें।)';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'इंटरनेट कनेक्शन कमजोर है। कृपया नेटवर्क जाँचकर पुनः प्रयास करें।';
  }
  return raw || 'लॉगिन / रजिस्ट्रेशन में समस्या आई। कृपया पुनः प्रयास करें।';
}

export function PhoneAuthModal({
  open,
  onClose,
  onSuccess,
  title = 'विद्यार्थी लॉगिन / रजिस्ट्रेशन',
}: PhoneAuthModalProps) {
  const {
    registerStudentWithEmail,
    signInStudentWithEmail,
    sendPhoneOtp,
    verifyPhoneOtp,
  } = useAuth();

  // Primary: Email/Password (with verification link); Secondary: Mobile OTP
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');

  // Email/Password fields
  const [fullName, setFullName] = useState('');
  const [mobileForEmail, setMobileForEmail] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Mobile OTP fields (preserved for existing OTP students)
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [studentName, setStudentName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const resetAndClose = () => {
    setError('');
    setStep('phone');
    setOtp('');
    setConfirmation(null);
    onClose();
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('कृपया सही ईमेल / Gmail पता दर्ज करें।');
      return;
    }
    if (password.length < 6) {
      setError('पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }

    if (emailMode === 'register') {
      if (!fullName.trim()) {
        setError('कृपया अपना पूरा नाम दर्ज करें।');
        return;
      }
      const digits = mobileForEmail.replace(/\D/g, '');
      if (digits.length < 10) {
        setError('कृपया अपना सही 10 अंकों का मोबाइल नंबर दर्ज करें।');
        return;
      }
    }

    setBusy(true);
    try {
      if (emailMode === 'register') {
        await registerStudentWithEmail({
          name: fullName,
          phone: mobileForEmail,
          email: cleanEmail,
          password,
        });
        setPassword('');
        setFullName('');
        setMobileForEmail('');
        onClose();
        return;
      }

      const result = await signInStudentWithEmail(cleanEmail, password);
      setPassword('');
      if (result.needsVerification) {
        onClose();
        return;
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getHindiAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setError('कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।');
      return;
    }
    setBusy(true);
    try {
      const result = await sendPhoneOtp(phone, 'recaptcha-student-container');
      setConfirmation(result);
      setStep('otp');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'OTP भेजने में समस्या आई।';
      if (raw.includes('auth/operation-not-allowed')) {
        setError('Firebase Console में Phone Authentication चालू नहीं है। कृपया ईमेल/पासवर्ड लॉगिन का उपयोग करें।');
      } else if (raw.includes('auth/unauthorized-domain')) {
        setError('यह डोमेन Firebase Authorized Domains में जोड़ा नहीं गया है।');
      } else if (raw.includes('auth/invalid-phone-number')) {
        setError('कृपया सही मोबाइल नंबर दर्ज करें (डिफ़ॉल्ट +91)।');
      } else if (raw.includes('auth/billing-not-enabled')) {
        setError('Firebase SMS के लिए टेस्ट नंबर या बिलिंग आवश्यक है। आप ऊपर ईमेल/पासवर्ड टैब से निःशुल्क लॉगिन कर सकते हैं।');
      } else {
        setError(raw);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    setError('');
    if (otp.replace(/\D/g, '').length < 6) {
      setError('कृपया 6 अंकों का OTP दर्ज करें।');
      return;
    }
    setBusy(true);
    try {
      await verifyPhoneOtp(confirmation, otp, studentName);
      setStep('phone');
      setOtp('');
      setPhone('');
      setStudentName('');
      setConfirmation(null);
      onSuccess?.();
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'गलत OTP। कृपया पुनः प्रयास करें।';
      if (raw.includes('auth/invalid-verification-code')) {
        setError('गलत OTP कोड। कृपया जाँचकर दोबारा दर्ज करें।');
      } else {
        setError(raw);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-auth-title"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 shadow-xl">
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="student-auth-title" className="text-xl font-bold text-slate-900">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {authMethod === 'email'
                ? emailMode === 'register'
                  ? 'नया खाता बनाएँ और Gmail सत्यापन लिंक से तुरंत सुरक्षित रूप से जुड़ें।'
                  : 'अपने पंजीकृत ईमेल और पासवर्ड से लॉगिन करें।'
                : step === 'phone'
                  ? 'पुराने मोबाइल OTP खाते से लॉगिन करने के लिए नंबर दर्ज करें।'
                  : `${phone.startsWith('+') ? phone : `+91 ${phone}`} पर भेजा गया 6 अंकों का OTP दर्ज करें।`}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="बंद करें"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Method Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => {
              setAuthMethod('email');
              setError('');
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              authMethod === 'email' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Mail className="w-4 h-4" />
            ईमेल / पासवर्ड
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod('phone');
              setError('');
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              authMethod === 'phone' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Phone className="w-4 h-4" />
            मोबाइल OTP
          </button>
        </div>

        <div id="recaptcha-student-container" />

        {authMethod === 'email' ? (
          <div className="space-y-4">
            {/* Login vs Register Toggle */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => {
                  setEmailMode('login');
                  setError('');
                }}
                className={`min-h-[40px] rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                  emailMode === 'login'
                    ? 'border-blue-900 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                लॉगिन करें
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailMode('register');
                  setError('');
                }}
                className={`min-h-[40px] rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                  emailMode === 'register'
                    ? 'border-blue-900 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                नया खाता बनाएँ
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {emailMode === 'register' && (
                <>
                  <div>
                    <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                      पूरा नाम *
                    </label>
                    <div className="relative flex items-center">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="reg-name"
                        type="text"
                        required
                        maxLength={100}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="जैसे: राहुल शर्मा"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                      मोबाइल नंबर (10 अंक) *
                    </label>
                    <div className="relative flex items-center">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="reg-phone"
                        type="tel"
                        required
                        maxLength={15}
                        value={mobileForEmail}
                        onChange={(e) => setMobileForEmail(e.target.value)}
                        placeholder="9876543210"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="student-email-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                  ईमेल / Gmail पता *
                </label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="student-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="student-password-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                  पासवर्ड *
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    id="student-password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={emailMode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={emailMode === 'register' ? 'कम से कम 6 अक्षर' : 'अपना पासवर्ड दर्ज करें'}
                    className="w-full h-11 pl-10 pr-11 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'पासवर्ड छुपाएँ' : 'पासवर्ड दिखाएँ'}
                    className="w-10 h-10 absolute right-1 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {emailMode === 'register' && (
                <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
                  रजिस्ट्रेशन के तुरंत बाद आपके Gmail पर एक <span className="font-semibold">सत्यापन लिंक (Verification Link)</span> भेजा जाएगा। ईमेल सत्यापित करने के बाद ही Dashboard और Paid Content खुलेगा।
                </p>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy
                  ? emailMode === 'register'
                    ? 'खाता बन रहा है…'
                    : 'लॉगिन हो रहा है…'
                  : emailMode === 'register'
                    ? 'रजिस्टर करें और सत्यापन लिंक भेजें'
                    : 'लॉगिन करें'}
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        ) : step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label htmlFor="student-name-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                पूरा नाम (नए छात्रों के लिए)
              </label>
              <input
                id="student-name-input"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="जैसे: आरव वर्मा"
                maxLength={100}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
            </div>

            <div>
              <label htmlFor="student-phone-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                मोबाइल नंबर
              </label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="student-phone-input"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210 या +919876543210"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                बिना कंट्री कोड वाले नंबर अपने आप +91 (भारत) माने जाएँगे।
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? 'OTP भेजा जा रहा है…' : 'OTP भेजें'}
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label htmlFor="student-otp-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                6 अंकों का OTP
              </label>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  id="student-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full h-12 pl-10 pr-3.5 rounded-xl border border-slate-300 text-base font-mono tracking-[0.25em] text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-blue-900 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {busy ? 'सत्यापित हो रहा है…' : 'सत्यापित करें और आगे बढ़ें'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setOtp('');
                setError('');
              }}
              className="w-full min-h-[44px] text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              मोबाइल नंबर बदलें
            </button>
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              resetAndClose();
              window.location.hash = '#/admin';
            }}
            className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Lock className="w-4 h-4 text-blue-900 shrink-0" />
            Admin Login
          </button>
        </div>
      </div>
    </div>
  );
}
