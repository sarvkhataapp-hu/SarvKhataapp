import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

const CONFETTI_COLORS = ['#EA580C', '#10B981', '#F59E0B', '#0EA5E9', '#EC4899', '#8B5CF6'];

// Deterministic confetti array (no Math.random during render)
const CONFETTI_PIECES = Array.from({ length: 38 }, (_, i) => ({
  id: i,
  left: `${(i * 2.68 + 1) % 100}%`,
  size: `${6 + (i % 4) * 3}px`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  dx: `${((i % 2 === 0 ? 1 : -1) * (20 + (i % 5) * 18))}px`,
  dur: `${2.2 + (i % 4) * 0.4}s`,
  delay: `${(i % 7) * 0.08}s`,
}));

export default function WelcomeCelebration({ shopName, onDone }) {
  const { lang } = useLanguage();
  const isHi = lang === 'hi';

  useEffect(() => {
    const timer = setTimeout(() => {
      onDone?.();
    }, 3600);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
      {/* Confetti Layer */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {CONFETTI_PIECES.map((p) => (
          <span
            key={p.id}
            className="sk-confetti-piece"
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              '--sk-dx': p.dx,
              '--sk-dur': p.dur,
              '--sk-delay': p.delay,
            }}
          />
        ))}
      </div>

      {/* Welcome Card */}
      <div className="relative bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-sm w-full p-7 text-center space-y-4 sk-pop-in">
        {/* Animated SVG Checkmark */}
        <div className="flex justify-center">
          <svg viewBox="0 0 88 88" className="h-24 w-24">
            <circle
              cx="44"
              cy="44"
              r="36"
              fill="#ECFDF5"
              stroke="#10B981"
              strokeWidth="5"
              strokeLinecap="round"
              className="sk-circle-anim"
            />
            <path
              d="M27 45 L39 57 L62 32"
              fill="none"
              stroke="#10B981"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="sk-check-anim"
            />
          </svg>
        </div>

        {/* Waving Hand + Welcome Text */}
        <div className="space-y-1.5">
          <div className="text-4xl">
            <span className="sk-wave" role="img" aria-label="wave">
              👋
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">
            {isHi ? 'स्वागत है!' : 'Welcome!'}
          </h2>
          <p className="text-base font-bold text-orange-600 truncate">
            {shopName || (isHi ? 'आपकी दुकान' : 'Your Shop')}
          </p>
          <p className="text-xs text-slate-500 pt-1">
            {isHi
              ? 'आपका सर्वखाता अकाउंट और दुकान पूरी तरह तैयार है।'
              : 'Your SarvKhata account & shop setup is completely ready!'}
          </p>
        </div>

        <button
          type="button"
          onClick={onDone}
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition"
        >
          <span>{isHi ? 'डैशबोर्ड पर जाएँ' : 'Go to Dashboard'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

