import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, QrCode, Search } from 'lucide-react';

interface ScanInputProps {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (val: string) => void;
  onScanSubmit: (code: string) => void;
  autoFocus?: boolean;
  submitLabel?: string;
  error?: string | null;
  disabled?: boolean;
}

export function playScanFeedback(ok: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'sine' : 'square';
    osc.frequency.value = ok ? 920 : 280;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.08 : 0.18));
  } catch {
    // Ignore audio errors in headless environments
  }
}

export function ScanInput({
  label,
  placeholder = 'Scan QR Code (contoh: KIT-20261130-0002) lalu Enter...',
  value,
  onChange,
  onScanSubmit,
  autoFocus = true,
  submitLabel = 'Proses Scan',
  error,
  disabled = false,
}: ScanInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const scannerRegionId = useId().replace(/:/g, '');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (autoFocus && inputRef.current && !disabled) {
      inputRef.current.focus();
    }
  }, [autoFocus, disabled]);

  useEffect(() => {
    if (!cameraOpen) return;
    let isCancelled = false;
    let html5Qr: { stop: () => Promise<void>; clear: () => void } | null = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (isCancelled) return;
        const scanner = new Html5Qrcode(`qr-reader-${scannerRegionId}`);
        html5Qr = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            playScanFeedback(true);
            onChange(decodedText);
            onScanSubmit(decodedText);
            setCameraOpen(false);
          },
          () => {
            // ignore frame decode miss
          }
        );
      } catch (err) {
        if (!isCancelled) {
          setCameraError(
            err instanceof Error
              ? `Kamera tidak tersedia: ${err.message}`
              : 'Kamera tidak tersedia pada perangkat ini. Gunakan scanner USB atau input manual.'
          );
        }
      }
    })();

    return () => {
      isCancelled = true;
      if (html5Qr) {
        html5Qr
          .stop()
          .then(() => html5Qr?.clear())
          .catch(() => {});
      }
    };
  }, [cameraOpen, scannerRegionId, onChange, onScanSubmit]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onScanSubmit(value.trim());
  };

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-semibold text-slate-800">
        {label}
      </label>
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <QrCode className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#1E40AF]" />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            className={`h-12 w-full rounded-lg border bg-white pl-11 pr-4 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              error
                ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                : 'border-slate-300 focus:border-[#1E40AF] focus:ring-blue-200'
            }`}
          />
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E40AF] px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            <span>{submitLabel}</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setCameraError(null);
              setCameraOpen((v) => !v);
            }}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {cameraOpen ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            <span>{cameraOpen ? 'Tutup Kamera' : 'Kamera'}</span>
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      )}

      {cameraOpen && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div id={`qr-reader-${scannerRegionId}`} className="mx-auto max-w-sm" />
          {cameraError && (
            <p className="mt-2 text-center text-xs font-medium text-[#DC2626]">{cameraError}</p>
          )}
        </div>
      )}
    </div>
  );
}
