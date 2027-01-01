import { useState, useEffect } from 'react';
import {
  Store,
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  Download,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import {
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  sendPasswordResetEmail,
  resendVerificationEmail,
  friendlyAuthError,
} from '../services/authService';
import { useLanguage } from '../i18n/LanguageContext';
import Footer from '../components/Footer';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function AuthPage({ onAuthSuccess }) {
  const { lang, setLang, t } = useLanguage();
  const hi = lang === 'hi';

  // 'login' | 'signup' | 'forgot'
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [btnState, setBtnState] = useState('idle'); // 'idle' | 'loading' | 'success'
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showResend, setShowResend] = useState(false);
  const [resending, setResending] = useState(false);

  // PWA Install Prompt state
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean(window.navigator.standalone)
    );
  });
  const [showInstallTip, setShowInstallTip] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowInstallTip(false);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfo('');
    setBtnState('idle');
    setShowResend(false);
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setIsInstalled(true);
      setDeferredPrompt(null);
    } else {
      setShowInstallTip((prev) => !prev);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(friendlyAuthError(err, lang));
      setGoogleLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) return;
    setResending(true);
    setError('');
    try {
      await resendVerificationEmail(email.trim());
      setInfo(
        hi
          ? 'सत्यापन ईमेल दोबारा भेज दिया गया है! अपना इनबॉक्स / स्पैम फ़ोल्डर चेक करें।'
          : 'Verification email resent! Please check your inbox or spam folder.'
      );
      setShowResend(false);
    } catch (err) {
      setError(friendlyAuthError(err, lang));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setShowResend(false);

    if (mode === 'signup') {
      if (password.length < 6) {
        setError(
          hi
            ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
            : 'Password must be at least 6 characters long.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(
          hi
            ? 'दोनों पासवर्ड एक जैसे नहीं हैं। कृपया दोबारा जाँचें।'
            : 'Passwords do not match. Please re-enter.'
        );
        return;
      }
    }

    setLoading(true);
    setBtnState('loading');

    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(email.trim());
        setBtnState('success');
        setInfo(
          hi
            ? 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है! इनबॉक्स चेक करें।'
            : 'Password reset link sent to your email! Please check your inbox.'
        );
        setTimeout(() => setBtnState('idle'), 1200);
      } else if (mode === 'signup') {
        const data = await signUpWithEmail(email.trim(), password);
        setBtnState('success');
        if (data?.user && !data?.session) {
          setInfo(t('signupEmailVerify'));
          setShowResend(true);
          setPassword('');
          setConfirmPassword('');
          setTimeout(() => {
            setBtnState('idle');
            setMode('login');
          }, 900);
        } else if (data?.session) {
          setTimeout(() => onAuthSuccess?.(data.session), 400);
        }
      } else {
        const data = await signInWithEmail(email.trim(), password);
        setBtnState('success');
        if (data?.session) {
          setTimeout(() => onAuthSuccess?.(data.session), 350);
        }
      }
    } catch (err) {
      setBtnState('idle');
      const rawMsg = String(err?.message || '').toLowerCase();
      if (rawMsg.includes('email not confirmed')) {
        setShowResend(true);
      }
      setError(friendlyAuthError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const pwMismatch =
    mode === 'signup' && confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-amber-50 flex flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-14 w-14 rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-lg shadow-orange-600/20">
            <Store className="h-8 w-8" />
          </div>
        </div>
        <h1 className="mt-4 text-center text-3xl font-extrabold tracking-tight text-slate-900">
          {t('appName')}
        </h1>
        <p className="mt-1 text-center text-sm text-slate-600">
          {t('authSubtitle')}
        </p>

        {/* Language Toggle */}
        <div className="mt-4 flex justify-center">
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
            {[
              { id: 'hi', label: 'हिंदी' },
              { id: 'en', label: 'English' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                  lang === opt.id
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-7 px-5 shadow-xl shadow-slate-200/60 rounded-2xl border border-slate-100 sm:px-8">
          {mode === 'forgot' ? (
            <div className="mb-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-3"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{hi ? 'वापस लॉगिन पर जाएँ' : 'Back to Login'}</span>
              </button>
              <h2 className="text-lg font-bold text-slate-900">
                {hi ? 'पासवर्ड रीसेट करें' : 'Reset Password'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {hi
                  ? 'अपना पंजीकृत ईमेल डालें, हम आपको रीसेट लिंक भेज देंगे।'
                  : 'Enter your registered email and we will send a reset link.'}
              </p>
            </div>
          ) : (
            <div className="flex rounded-xl bg-slate-100 p-1 mb-5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('loginTab')}
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('signupTab')}
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {info && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">
              {info}
            </div>
          )}

          {showResend && (
            <button
              type="button"
              disabled={resending || !email.trim()}
              onClick={handleResend}
              className="mb-4 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-semibold disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>
                {hi ? 'सत्यापन ईमेल दोबारा भेजें' : 'Resend Verification Email'}
              </span>
            </button>
          )}

          {/* 1-Click Google Login Button (only on login / signup) */}
          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                disabled={googleLoading || loading}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm shadow-xs transition disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                ) : (
                  <GoogleIcon />
                )}
                <span>
                  {hi ? 'Google से जारी रखें' : 'Continue with Google'}
                </span>
              </button>

              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-slate-400 font-medium">
                    {hi ? 'या ईमेल से' : 'OR WITH EMAIL'}
                  </span>
                </div>
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t('emailLabel')}
              </label>
              <div className="relative">
                <Mail className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('emailPlaceholder')}
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-sm"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">
                    {t('passwordLabel')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      {hi ? 'पासवर्ड भूल गए?' : 'Forgot password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('passwordPlaceholder')}
                    className="w-full pl-11 pr-11 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    aria-label="Toggle password visibility"
                    className="p-1.5 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {hi ? 'पासवर्ड की पुष्टि करें' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={hi ? 'वही पासवर्ड दोबारा डालें' : 'Re-enter password'}
                    className={`w-full pl-11 pr-11 py-2.5 rounded-xl border text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 text-sm ${
                      pwMismatch
                        ? 'border-red-400 focus:ring-red-400'
                        : 'border-slate-300 focus:ring-orange-500 focus:border-orange-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((p) => !p)}
                    aria-label="Toggle confirm password visibility"
                    className="p-1.5 text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {pwMismatch && (
                  <p className="text-[11px] text-red-600 mt-1">
                    {hi ? 'पासवर्ड मेल नहीं खा रहा है' : 'Passwords do not match'}
                  </p>
                )}
              </div>
            )}

            {/* Morphing Submit Button */}
            <div className="flex justify-center pt-1">
              <button
                type="submit"
                disabled={loading || btnState === 'success' || googleLoading}
                className={`flex items-center justify-center gap-2 font-semibold text-sm text-white shadow-md transition-all duration-300 ${
                  btnState === 'idle'
                    ? 'w-full h-12 rounded-xl bg-orange-600 hover:bg-orange-700 active:bg-orange-800 shadow-orange-600/20'
                    : btnState === 'loading'
                    ? 'w-12 h-12 rounded-full bg-orange-600 shadow-orange-600/30'
                    : 'w-12 h-12 rounded-full bg-emerald-600 shadow-emerald-600/30 scale-110'
                }`}
              >
                {btnState === 'loading' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : btnState === 'success' ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : mode === 'forgot' ? (
                  <span>{hi ? 'रीसेट लिंक भेजें' : 'Send Reset Link'}</span>
                ) : (
                  <>
                    <span>{mode === 'signup' ? t('signupBtn') : t('loginBtn')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* PWA Install App Card (auto-hidden when already installed) */}
        {!isInstalled && (
          <div className="mt-4 bg-white/90 border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">
                  {t('installTitle')}
                </div>
                <div className="text-xs text-slate-500">
                  {t('installSubtitle')}
                </div>
              </div>
              <button
                type="button"
                onClick={handleInstallClick}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('installBtn')}</span>
              </button>
            </div>
            {showInstallTip && (
              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 leading-relaxed">
                {t('installTip')}
              </div>
            )}
          </div>
        )}

        <Footer />
      </div>
    </div>
  );
}
