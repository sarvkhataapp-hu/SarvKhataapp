import { useState, useRef } from 'react';
import { Usb, Printer, Lock, Terminal, Power, PowerOff } from 'lucide-react';
import { parseSerialMachineLine } from '../services/milkService';

export default function MilkHardwarePanel({
  hardware,
  cyclePin,
  onSaveSettings,
  onSerialReading,
  onOpenTestSlip,
}) {
  const [localHw, setLocalHw] = useState(hardware);
  const [localPin, setLocalPin] = useState(cyclePin || '');
  const [connected, setConnected] = useState(false);
  const [logs, setLogs] = useState([
    '--- Click "Connect Scale / Analyzer" to monitor live USB serial data ---',
  ]);
  const [saving, setSaving] = useState(false);
  const portRef = useRef(null);
  const readerRef = useRef(null);

  const serialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  const appendLog = (line) => {
    setLogs((prev) => [...prev.slice(-40), `[${new Date().toLocaleTimeString()}] ${line}`]);
  };

  const handleConnect = async () => {
    if (!serialSupported) {
      alert('Web Serial API is browser mein supported nahi hai. Desktop Chrome ya Edge use karein.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: Number(localHw.baud_rate || 9600) });
      portRef.current = port;
      setConnected(true);
      appendLog(`Connected @ ${localHw.baud_rate} baud`);

      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      readerRef.current = reader;

      let buffer = '';
      while (portRef.current) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const raw of lines) {
            const clean = raw.trim();
            if (!clean) continue;
            appendLog(clean);
            const parsed = parseSerialMachineLine(clean);
            if (Object.keys(parsed).length > 0 && onSerialReading) {
              onSerialReading(parsed);
            }
          }
        }
      }
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        appendLog(`[ERROR] ${err.message || err}`);
      }
      setConnected(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current = null;
      }
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      // ignore close errors
    }
    setConnected(false);
    appendLog('Disconnected.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(localHw, localPin.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Hybrid Mode & Printer Config */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Usb className="h-5 w-5 text-sky-600" />
              <span>Hardware Connectivity (Weighing Scale &amp; Milk Analyzer)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chrome/Edge desktop par USB Serial device se Auto Weight, Fat &amp; SNF read karein.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {connected ? '● Scale Connected' : '● Disconnected'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Baud Rate</label>
            <select
              value={localHw.baud_rate}
              onChange={(e) => setLocalHw({ ...localHw, baud_rate: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
            >
              {[2400, 4800, 9600, 19200, 115200].map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center gap-1">
              <Printer className="h-3.5 w-3.5" /> Thermal Paper Size
            </label>
            <select
              value={localHw.paper_size}
              onChange={(e) => setLocalHw({ ...localHw, paper_size: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
            >
              <option value="58mm">58mm (2-inch)</option>
              <option value="80mm">80mm (3-inch)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center gap-1">
              <Lock className="h-3.5 w-3.5" /> Admin PIN (Cycle Unlock / Pay &amp; Clear)
            </label>
            <input
              type="password"
              value={localPin}
              onChange={(e) => setLocalPin(e.target.value)}
              placeholder="Optional (blank = no PIN)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          {[
            ['auto_weight', 'Auto Weight (Read-only Qty)'],
            ['auto_fat', 'Auto Fat (Read-only Fat)'],
            ['auto_snf', 'Auto SNF (Read-only SNF)'],
            ['auto_print', 'Auto Print Slip on Save'],
          ].map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(localHw[key])}
                onChange={(e) => setLocalHw({ ...localHw, [key]: e.target.checked })}
                className="rounded border-slate-300 text-sky-600"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          {!connected ? (
            <button
              type="button"
              onClick={handleConnect}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs"
            >
              <Power className="h-4 w-4" />
              <span>Connect Scale / Analyzer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs"
            >
              <PowerOff className="h-4 w-4" />
              <span>Disconnect</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Hardware & PIN Settings'}
          </button>

          <button
            type="button"
            onClick={() => onOpenTestSlip?.(localHw.paper_size)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs"
          >
            <Printer className="h-4 w-4" />
            <span>Test Print ({localHw.paper_size})</span>
          </button>
        </div>

        {!serialSupported && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            Note: Is browser mein Web Serial API available nahi hai. Scale/analyzer direct connect karne ke liye desktop Chrome ya Edge use karein.
          </p>
        )}
      </div>

      {/* Live Test Terminal */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5 text-xs">
            <Terminal className="h-4 w-4 text-emerald-600" />
            Live Serial Monitor
          </span>
          <button
            type="button"
            onClick={() => setLogs([])}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Clear
          </button>
        </div>
        <pre className="bg-slate-950 text-emerald-400 font-mono text-xs rounded-xl p-3 h-40 overflow-y-auto whitespace-pre-wrap">
          {logs.join('\n') || 'Waiting for data...'}
        </pre>
      </div>
    </div>
  );
}

