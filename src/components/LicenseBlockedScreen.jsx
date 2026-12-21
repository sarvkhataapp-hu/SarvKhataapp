import { ShieldAlert, Phone, RefreshCw, LogOut } from 'lucide-react';
import { signOut } from '../services/authService';

export default function LicenseBlockedScreen({ shop, onRetry }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-red-200 shadow-xl max-w-md w-full p-6 text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          Subscription Suspended
        </h1>

        <p className="text-sm text-slate-600">
          {shop?.blocked_message ||
            'Aapki dukaan ka SarvKhata subscription abhi suspended hai. Kripya support team se sampark karein.'}
        </p>

        {shop?.support_phone && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold">
            <Phone className="h-4 w-4 text-orange-600" />
            <span>Support: {shop.support_phone}</span>
          </div>
        )}

        <div className="pt-2 flex gap-3">
          <button
            onClick={() => signOut()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
          <button
            onClick={onRetry}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry Check</span>
          </button>
        </div>
      </div>
    </div>
  );
}

