import { useState } from 'react';
import { Calculator, Plus, Trash2, Save } from 'lucide-react';
import { calculateRateFromRules } from '../services/milkService';
import { formatINR } from '../utils/formatters';

export default function MilkRateRulesPanel({ rules, onSaveRules, saving }) {
  const [form, setForm] = useState({
    snf_value: '8.5',
    base_rate: '',
    per_fat: '',
    start_fat: '3.5',
    end_fat: '10.0',
  });
  const [testFat, setTestFat] = useState('4.5');
  const [testSnf, setTestSnf] = useState('8.5');

  const handleAddRule = async (e) => {
    e.preventDefault();
    const snf_value = Number(form.snf_value);
    const base_rate = Number(form.base_rate);
    const per_fat = Number(form.per_fat);
    const start_fat = Number(form.start_fat);
    const end_fat = Number(form.end_fat);

    if (
      !Number.isFinite(snf_value) ||
      !Number.isFinite(base_rate) ||
      !Number.isFinite(per_fat) ||
      !Number.isFinite(start_fat) ||
      !Number.isFinite(end_fat)
    ) {
      alert('Kripya sabhi fields mein valid numbers dalein.');
      return;
    }
    if (end_fat < start_fat) {
      alert('End Fat, Start Fat se chhota nahi ho sakta.');
      return;
    }

    // Replace existing rule with same SNF + Fat range, or append
    const filtered = rules.filter(
      (r) =>
        !(
          Math.abs(Number(r.snf_value) - snf_value) < 0.001 &&
          Math.abs(Number(r.start_fat) - start_fat) < 0.001 &&
          Math.abs(Number(r.end_fat) - end_fat) < 0.001
        )
    );
    const nextRules = [
      ...filtered,
      {
        id: `rule-${Date.now()}`,
        snf_value,
        base_rate,
        per_fat,
        start_fat,
        end_fat,
      },
    ].sort((a, b) => a.snf_value - b.snf_value || a.start_fat - b.start_fat);

    await onSaveRules(nextRules);
    setForm((prev) => ({ ...prev, base_rate: '', per_fat: '' }));
  };

  const handleDeleteRule = async (ruleId) => {
    if (!window.confirm('Is rate rule ko delete karein?')) return;
    const nextRules = rules.filter((r) => r.id !== ruleId);
    await onSaveRules(nextRules);
  };

  const testResult = calculateRateFromRules(rules, testFat, testSnf);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Calculator className="h-5 w-5 text-sky-600" />
            <span>Dynamic Rate Rules (SNF + Fat Range)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Formula:{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
              Rate = Base Rate + ((Fat - Start Fat) × 10 × Per Fat Incr)
            </code>
          </p>
        </div>

        <form onSubmit={handleAddRule} className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">SNF Base *</label>
            <input
              type="number"
              step="0.1"
              required
              value={form.snf_value}
              onChange={(e) => setForm({ ...form, snf_value: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
              placeholder="8.5"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Base Rate (₹) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={form.base_rate}
              onChange={(e) => setForm({ ...form, base_rate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
              placeholder="40.00"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Per 0.1 Fat (₹) *</label>
            <input
              type="number"
              step="0.01"
              required
              value={form.per_fat}
              onChange={(e) => setForm({ ...form, per_fat: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
              placeholder="0.50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Start Fat *</label>
            <input
              type="number"
              step="0.1"
              required
              value={form.start_fat}
              onChange={(e) => setForm({ ...form, start_fat: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
              placeholder="3.5"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">End Fat *</label>
            <input
              type="number"
              step="0.1"
              required
              value={form.end_fat}
              onChange={(e) => setForm({ ...form, end_fat: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
              placeholder="10.0"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {saving ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>Save Rule</span>
          </button>
        </form>
      </div>

      {/* Live Rate Tester */}
      <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-sky-900">Live Rate Tester:</span>
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            Fat %
            <input
              type="number"
              step="0.1"
              value={testFat}
              onChange={(e) => setTestFat(e.target.value)}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-white"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            SNF
            <input
              type="number"
              step="0.1"
              value={testSnf}
              onChange={(e) => setTestSnf(e.target.value)}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-white"
            />
          </label>
        </div>
        <div className="font-bold text-base">
          {testResult != null ? (
            <span className="text-emerald-700">Rate: {formatINR(testResult)} / L</span>
          ) : (
            <span className="text-amber-700">Rule Not Found</span>
          )}
        </div>
      </div>

      {/* Rules Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
          Saved Rate Rules ({rules.length})
        </div>
        {rules.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Abhi koi dynamic rate rule save nahi hai. Upar form se add karein — phir Daily Entry mein Fat &amp; SNF dalte hi Rate auto-calculate hoga.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[520px]">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">SNF</th>
                  <th className="py-2.5 px-4 text-right">Base Rate (₹)</th>
                  <th className="py-2.5 px-4 text-right">Per 0.1 Fat (₹)</th>
                  <th className="py-2.5 px-4 text-center">Start Fat</th>
                  <th className="py-2.5 px-4 text-center">End Fat</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{r.snf_value}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{formatINR(r.base_rate)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(r.per_fat).toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-center tabular-nums">{r.start_fat}%</td>
                    <td className="py-2.5 px-4 text-center tabular-nums">{r.end_fat}%</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(r.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

