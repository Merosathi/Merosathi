import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  ExternalLink,
  Film,
  Info,
  Link2,
  Loader2,
  Music,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types/game';
import { soundFx } from '../utils/sound';

interface VideoSaverViewProps {
  language: Language;
}

interface InspectResult {
  supported: boolean;
  isPlatformPage?: boolean;
  platform?: string | null;
  message?: string;
  finalUrl?: string;
  contentType?: string;
  contentLength?: number | null;
  filename?: string;
  mediaKind?: 'video' | 'audio';
}

interface SavedMediaItem {
  url: string;
  filename: string;
  contentType: string;
  contentLength: number | null;
  mediaKind: 'video' | 'audio';
  savedAt: string;
}

const HISTORY_KEY = 'merosathi_media_history_v1';

function loadHistory(): SavedMediaItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedMediaItem[]): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const VideoSaverView: React.FC<VideoSaverViewProps> = ({ language }) => {
  const ne = language === 'ne';
  const [urlInput, setUrlInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [history, setHistory] = useState<SavedMediaItem[]>(() => loadHistory());

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrlInput(text.trim());
        soundFx.tap();
      }
    } catch {
      setErrorMsg(
        ne
          ? 'क्लिपबोर्डबाट paste गर्न सकिएन। बक्समा थिचेर आफैं paste गर्नुहोस्।'
          : 'Could not read clipboard. Please paste directly into the box.',
      );
    }
  };

  const inspectUrl = async (raw?: string) => {
    const target = (raw ?? urlInput).trim();
    if (!target || checking) return;
    setChecking(true);
    setErrorMsg(null);
    setResult(null);
    soundFx.tap();

    try {
      const resp = await fetch('/api/media-inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = (await resp.json().catch(() => ({}))) as InspectResult & { error?: string };
      if (!resp.ok) {
        setErrorMsg(
          data.error ||
            (ne
              ? 'लिङ्क जाँच गर्न सकिएन। कृपया मान्य लिङ्क हाल्नुहोस्।'
              : 'Could not inspect this URL. Please check the link.'),
        );
        setChecking(false);
        return;
      }

      setResult(data);
      if (data.supported && data.finalUrl && data.filename) {
        soundFx.coin();
        const entry: SavedMediaItem = {
          url: data.finalUrl,
          filename: data.filename,
          contentType: data.contentType || 'video/mp4',
          contentLength: data.contentLength ?? null,
          mediaKind: data.mediaKind || 'video',
          savedAt: new Date().toISOString(),
        };
        setHistory((prev) => {
          const next = [entry, ...prev.filter((i) => i.url !== entry.url)].slice(0, 12);
          saveHistory(next);
          return next;
        });
      }
    } catch {
      setErrorMsg(
        ne
          ? 'सर्भरसँग सम्पर्क हुन सकेन। इन्टरनेट जाँच गरेर फेरि प्रयास गर्नुहोस्।'
          : 'Could not reach server. Please check your connection and retry.',
      );
    } finally {
      setChecking(false);
    }
  };

  const triggerLosslessDownload = (mediaUrl: string) => {
    soundFx.tap();
    const dlUrl = `/api/media-download?url=${encodeURIComponent(mediaUrl)}`;
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const clearHistory = () => {
    soundFx.tap();
    setHistory([]);
    saveHistory([]);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-500/35">
            <Film className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {ne ? 'भिडिओ सेभर (Original Quality)' : 'Video Saver (Original Quality)'}
            </h1>
            <p className="text-xs text-slate-400 sm:text-sm">
              {ne
                ? 'सिधा भिडिओ वा अडियो लिङ्क (.mp4, .webm, .mov, .mp3) बाट क्वालिटी नघटाइकन तुरुन्त डाउनलोड गर्नुहोस्।'
                : 'Check & download direct public video/audio links (.mp4, .webm, .mov, .mp3) in original lossless quality.'}
            </p>
          </div>
        </div>
      </div>

      {/* URL Input Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void inspectUrl();
        }}
        className="flex flex-col gap-3 rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800 sm:p-5"
      >
        <label htmlFor="media-url-input" className="flex items-center gap-1.5 text-sm font-medium text-white">
          <Link2 className="h-4 w-4 text-amber-400" />
          <span>{ne ? 'भिडिओ / अडियो फाइलको लिङ्क राख्नुहोस्' : 'Paste Video or Audio URL'}</span>
        </label>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="flex flex-1 items-center gap-2 rounded-xl bg-slate-950 px-3 ring-1 ring-slate-700 focus-within:ring-2 focus-within:ring-amber-500">
            <input
              id="media-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/video.mp4"
              className="min-h-[46px] flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>{ne ? 'पेस्ट' : 'Paste'}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={checking || !urlInput.trim()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {checking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{ne ? 'जाँच हुँदै...' : 'Checking...'}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>{ne ? 'जाँच र डाउनलोड' : 'Check & Download'}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2.5 py-1 ring-1 ring-slate-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{ne ? 'कम्प्रेस हुँदैन (१००% ओरिजिनल क्वालिटी)' : 'Zero re-encoding (Original quality)'}</span>
          </span>
          <span className="rounded-lg bg-slate-950 px-2.5 py-1 ring-1 ring-slate-800">
            MP4 · WebM · MOV · MP3 · M4A
          </span>
        </div>
      </form>

      {/* Error Banner */}
      {errorMsg && (
        <div className="rounded-2xl bg-rose-950/75 p-4 text-xs font-medium leading-relaxed text-rose-200 ring-1 ring-rose-500/40 sm:text-sm">
          {errorMsg}
        </div>
      )}

      {/* Unsupported Platform Honest Notice */}
      {result && !result.supported && (
        <div className="rounded-2xl bg-amber-500/10 p-4 ring-1 ring-amber-500/35 sm:p-5">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="space-y-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
              <div className="font-semibold text-amber-300">
                {result.isPlatformPage && result.platform
                  ? ne
                    ? `${result.platform} लिङ्क सिधै डाउनलोड गर्न नमिल्ने जानकारी`
                    : `${result.platform} Direct Server Download Not Supported`
                  : ne
                    ? 'सिधा मिडिया फाइल फेला परेन'
                    : 'Not a Direct Media File'}
              </div>
              <p>
                {result.isPlatformPage && result.platform
                  ? ne
                    ? `${result.platform} का पेज लिङ्कहरू कपीराइट र सुरक्षा नियमले गर्दा यो सर्भरबाट सिधै डाउनलोड गर्न मिल्दैन। आधिकारिक एपमा "Save" गर्नुहोस् वा सिधै .mp4 / .webm / .mov भिडिओ फाइलको लिङ्क हाल्नुहोस्।`
                    : `${result.platform} page links cannot be downloaded directly from this server due to platform restrictions and copyright rules. Use the official app Save/Download option, or paste a direct .mp4 / .webm / .mov file link.`
                  : ne
                    ? 'यो लिङ्क सिधा भिडिओ/अडियो फाइल होइन (वेबपेज HTML हुन सक्छ)। कृपया .mp4, .webm, .mov वा .mp3 जस्तो सिधा फाइल लिङ्क हाल्नुहोस्।'
                    : 'This link is not a direct video or audio file (it may be an HTML webpage). Please paste a direct .mp4, .webm, .mov, or .mp3 link.'}
              </p>
              {result.isPlatformPage && (
                <ul className="list-inside list-disc space-y-1 text-slate-300">
                  <li>
                    {ne
                      ? 'YouTube भिडिओ: YouTube एपभित्रै "Download" बटनबाट अफलाइन सेभ गर्न सक्नुहुन्छ।'
                      : 'YouTube: Use the official in-app Download button to save offline.'}
                  </li>
                  <li>
                    {ne
                      ? 'Facebook / Instagram: भिडिओको तीन थोप्ला (⋯) → "Save video" बाट सुरक्षित राख्न सकिन्छ।'
                      : 'Facebook / Instagram: Use the official Save video option in the app.'}
                  </li>
                  <li>
                    {ne
                      ? 'आफ्नै सर्भर, Google Drive वा सिधा .mp4/.webm लिङ्क छ भने माथि paste गरेर मूल क्वालिटीमा तुरुन्त डाउनलोड गर्नुहोस्।'
                      : 'For your own videos or direct .mp4/.webm links, paste them above for instant lossless download.'}
                  </li>
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Verified Ready-to-Download Media Card */}
      {result && result.supported && result.finalUrl && (
        <section className="overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-emerald-500/40">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                {result.mediaKind === 'audio' ? (
                  <Music className="h-5 w-5" />
                ) : (
                  <Film className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="truncate">{result.filename}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                  {result.contentType} · {formatBytes(result.contentLength)} ·{' '}
                  <span className="text-emerald-300">
                    {ne ? 'मूल क्वालिटी तयार' : 'Original Quality Ready'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerLosslessDownload(result.finalUrl!)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-slate-950 transition-transform active:scale-[0.98] hover:bg-emerald-400 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>{ne ? 'डाउनलोड गर्नुहोस्' : 'Download Original'}</span>
              </button>
              <a
                href={result.finalUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open original link"
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="bg-slate-950 p-4">
            {result.mediaKind === 'audio' ? (
              <audio src={result.finalUrl} controls className="w-full" />
            ) : (
              <video
                src={result.finalUrl}
                controls
                playsInline
                className="mx-auto max-h-[360px] w-full rounded-xl bg-black"
              />
            )}
          </div>
        </section>
      )}

      {/* Honest Platform Support Note */}
      <section className="rounded-2xl bg-slate-900/70 p-4 text-xs leading-relaxed text-slate-300 ring-1 ring-slate-800 sm:p-5">
        <div className="font-semibold text-white">
          {ne ? 'कसरी काम गर्छ? (इमान्दार जानकारी)' : 'How this tool works'}
        </div>
        <p className="mt-1.5 text-slate-400">
          {ne
            ? 'सिधा सार्वजनिक भिडिओ/अडियो लिङ्क (.mp4, .webm, .mov, .mp3) राख्दा यो सर्भरले कुनै क्वालिटी नघटाइकन (zero compression) सिधै तपाईंको मोबाइल/कम्प्युटरमा डाउनलोड गराइदिन्छ। YouTube, Facebook, Instagram र TikTok ले भने बाह्य सर्भरबाट सिधा डाउनलोड रोक्ने भएकाले ती लिङ्कहरूमा सिधै डाउनलोड हुँदैन।'
            : 'Direct public media URLs (.mp4, .webm, .mov, .mp3) are streamed straight to your device with zero re-encoding or quality loss. Social platforms like YouTube, Facebook, Instagram, and TikTok block automated third-party server downloads and protect creator content, so those page URLs are not extracted directly.'}
        </p>
      </section>

      {/* Saved History */}
      {history.length > 0 && (
        <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">
              {ne ? 'पछिल्ला जाँच गरिएका मिडिया' : 'Recent Verified Links'}
            </h2>
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{ne ? 'हटाउनुहोस्' : 'Clear'}</span>
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {history.map((item) => (
              <div key={item.url} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-100 sm:text-sm">
                    {item.filename}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {item.contentType} · {formatBytes(item.contentLength)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerLosslessDownload(item.url)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-emerald-300 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{ne ? 'डाउनलोड' : 'Save'}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
