import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  onNativeFileSelected?: (file: File) => void;
  title?: string;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  onNativeFileSelected,
  title,
}) => {
  const { language } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoReady(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCameraError(null);
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      stopStream();
      setCameraError(null);
      setStarting(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setCameraError(
          language === 'hi'
            ? 'लाइव कैमरा उपलब्ध नहीं है। नीचे "फोन कैमरा खोलें" से सीधे फोटो लें।'
            : 'Live browser camera preview is unavailable here. Use "Open Device Camera" below to capture.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setVideoReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            language === 'hi'
              ? 'कैमरा अनुमति नहीं मिली या कैमरा व्यस्त है। नीचे "फोन कैमरा खोलें" बटन से फोटो लें।'
              : 'Camera access was blocked or no webcam was detected. Tap "Open Device Camera" below to capture a photo.'
          );
        }
      } finally {
        if (!cancelled) {
          setStarting(false);
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isOpen, facingMode, language]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const maxDim = 820;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    if (dataUrl.length > 900_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }

    stopStream();
    onCapture(dataUrl);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/90 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg glass-dark border border-slate-700 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 text-white animate-slide-up-sheet pb-safe">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="pr-10">
          <h3 className="text-base font-extrabold flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-400" />
            <span>
              {title ||
                (language === 'hi'
                  ? 'मशीन / वाहन की फोटो खींचें'
                  : 'Capture Vehicle / Machine Photo')}
            </span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {language === 'hi'
              ? 'अपने ट्रैक्टर या कृषि मशीन को फ्रेम में रखें और कैप्चर दबाएं।'
              : 'Frame your tractor, harvester, or implement clearly and tap Capture.'}
          </p>
        </div>

        <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-slate-950 border border-slate-700 flex items-center justify-center">
          {!cameraError ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {starting && (
                <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center text-xs font-bold text-slate-300">
                  {language === 'hi' ? 'कैमरा चालू हो रहा है...' : 'Starting camera...'}
                </div>
              )}
            </>
          ) : (
            <div className="p-5 text-center space-y-2.5 max-w-xs">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {!cameraError && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{language === 'hi' ? 'कैमरा बदलें' : 'Switch Camera'}</span>
            </button>
          )}

          {onNativeFileSelected && (
            <label className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>
                {language === 'hi' ? 'फोन कैमरा खोलें' : 'Open Device Camera'}
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    stopStream();
                    onNativeFileSelected(file);
                    onClose();
                  }
                }}
              />
            </label>
          )}

          {!cameraError && (
            <button
              type="button"
              disabled={!videoReady}
              onClick={handleSnap}
              className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <Camera className="w-4 h-4" />
              <span>{language === 'hi' ? 'फोटो कैप्चर करें' : 'Capture Photo'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
