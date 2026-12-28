import { useEffect, useRef } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export default function OfflineOverlay({ visible, checking, onRetry }) {
  const retryBtnRef = useRef(null);

  useEffect(() => {
    if (!visible) return;

    const blockKeys = (e) => {
      e.stopPropagation();
      const isRetryActivate =
        e.target === retryBtnRef.current && (e.key === 'Enter' || e.key === ' ');
      if (!isRetryActivate) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', blockKeys, true);
    window.addEventListener('keypress', blockKeys, true);
    window.addEventListener('keyup', blockKeys, true);

    return () => {
      window.removeEventListener('keydown', blockKeys, true);
      window.removeEventListener('keypress', blockKeys, true);
      window.removeEventListener('keyup', blockKeys, true);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto select-none"
      role="alertdialog"
      aria-modal="true"
      aria-label="Internet connection nahi hai"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center space-y-4">
        <div className="mx-auto h-14 w-14 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
          <WifiOff className="h-7 w-7 text-red-600" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">
            Internet connection nahi hai
          </h2>
          <p className="text-sm text-slate-500">
            App use karne ke liye internet connect karein. Aapka khula hua kaam safe hai.
          </p>
        </div>
        <button
          ref={retryBtnRef}
          type="button"
          disabled={checking}
          onClick={onRetry}
          className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Checking...' : 'Retry'}</span>
        </button>
      </div>
    </div>
  );
}

