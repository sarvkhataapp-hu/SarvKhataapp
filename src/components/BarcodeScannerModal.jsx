import { useState, useEffect, useRef } from 'react';
import { Camera, X, Keyboard } from 'lucide-react';

export default function BarcodeScannerModal({ onDetected, onClose }) {
  const videoRef = useRef(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    let stream = null;
    let timer = null;
    let active = true;

    async function startCamera() {
      if (!('BarcodeDetector' in window)) {
        setCameraError(
          'Is browser me live camera BarcodeDetector supported nahi hai. Neeche barcode manually enter karein.'
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) return;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a'],
        });
        timer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              onDetected(barcodes[0].rawValue);
            }
          } catch {
            // ignore frame decode error
          }
        }, 400);
      } catch {
        setCameraError(
          'Camera access nahi mila. Neeche barcode manually enter karein.'
        );
      }
    }

    startCamera();

    return () => {
      active = false;
      if (timer) clearInterval(timer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [onDetected]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onDetected(manualCode.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Camera className="h-4 w-4 text-orange-600" />
            <span>Scan Barcode</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {cameraError ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              {cameraError}
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                muted
                playsInline
              />
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="space-y-2 text-sm">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Keyboard className="h-3.5 w-3.5" />
              <span>Manual Barcode Entry</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="8901234567890"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-orange-600 text-white font-semibold text-xs"
              >
                Add
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

