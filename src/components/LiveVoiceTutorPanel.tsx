import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  computeRms,
  downsampleTo16k,
  float32ToPcm16Base64,
  LiveAudioPlayer,
} from '../utils/liveAudio';
import { soundFx } from '../utils/sound';

interface LiveVoiceTutorPanelProps {
  targetCode: string;
  targetNameNe: string;
  targetNameEn: string;
  level: string;
  mode: string;
  ne: boolean;
}

type CallStatus = 'idle' | 'connecting' | 'connected' | 'error';
type MicPermState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

interface LiveTurn {
  id: string;
  role: 'user' | 'ai';
  text: string;
}

const VOICES = [
  { id: 'Zephyr', labelNe: 'सौम्य (Zephyr)', labelEn: 'Calm (Zephyr)' },
  { id: 'Kore', labelNe: 'न्यानो (Kore)', labelEn: 'Warm (Kore)' },
  { id: 'Puck', labelNe: 'उत्साही (Puck)', labelEn: 'Bright (Puck)' },
  { id: 'Charon', labelNe: 'गम्भीर (Charon)', labelEn: 'Deep (Charon)' },
];

const QUICK_STEERS = [
  'अझ बिस्तारै र सरल गरी भन्नुहोस्',
  'अर्को उपयोगी वाक्य सिकाउनुहोस्',
  'सानो संवाद अभ्यास गरौं',
  'मलाई १ सजिलो प्रश्न सोध्नुहोस्',
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveVoiceTutorPanel: React.FC<LiveVoiceTutorPanelProps> = ({
  targetCode,
  targetNameNe,
  targetNameEn,
  level,
  mode,
  ne,
}) => {
  const [status, setStatus] = useState<CallStatus>('idle');
  const [voice, setVoice] = useState('Zephyr');
  const [micPerm, setMicPerm] = useState<MicPermState>('unknown');
  const [micActive, setMicActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAllowHelp, setShowAllowHelp] = useState(false);
  const [liveTextInput, setLiveTextInput] = useState('');
  const [turns, setTurns] = useState<LiveTurn[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const playerRef = useRef<LiveAudioPlayer | null>(null);
  const mutedRef = useRef(false);
  const readyRef = useRef(false);
  const activeTurnIdsRef = useRef<{ user: string | null; ai: string | null }>({
    user: null,
    ai: null,
  });
  const endScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    endScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns]);

  // Monitor browser microphone permission status live
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicPerm('unsupported');
      return;
    }
    let permStatus: PermissionStatus | null = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          permStatus = res;
          setMicPerm(res.state as MicPermState);
          res.onchange = () => {
            setMicPerm(res.state as MicPermState);
            if (res.state === 'granted') {
              setErrorMsg(null);
              setShowAllowHelp(false);
            }
          };
        })
        .catch(() => {
          setMicPerm('prompt');
        });
    } else {
      setMicPerm('prompt');
    }
    return () => {
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const stopMicPipeline = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    setMicActive(false);
    setMicLevel(0);
  }, []);

  const stopSession = useCallback(() => {
    stopMicPipeline();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (playerRef.current) {
      playerRef.current.close();
      playerRef.current = null;
    }
    setAiSpeaking(false);
    readyRef.current = false;
    activeTurnIdsRef.current = { user: null, ai: null };
  }, [stopMicPipeline]);

  // Stop call cleanly on unmount or language change
  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession, targetCode]);

  useEffect(() => {
    setStatus('idle');
    setTurns([]);
    setElapsedSec(0);
    setErrorMsg(null);
    setShowAllowHelp(false);
  }, [targetCode]);

  // Call duration timer
  useEffect(() => {
    if (status !== 'connected') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  const appendTranscript = useCallback((role: 'user' | 'ai', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTurns((prev) => {
      const currentId = activeTurnIdsRef.current[role];
      if (currentId) {
        const idx = prev.findIndex((t) => t.id === currentId);
        if (idx >= 0) {
          const updated = [...prev];
          const sep = updated[idx].text.endsWith(' ') || chunk.startsWith(' ') ? '' : ' ';
          updated[idx] = { ...updated[idx], text: `${updated[idx].text}${sep}${clean}` };
          return updated;
        }
      }
      const newId = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeTurnIdsRef.current[role] = newId;
      if (role === 'user') activeTurnIdsRef.current.ai = null;
      else activeTurnIdsRef.current.user = null;
      return [...prev.slice(-24), { id: newId, role, text: clean }];
    });
  }, []);

  const attachMicStream = useCallback((stream: MediaStream) => {
    streamRef.current = stream;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      // Use native device sample rate (mobile Safari/Android reject forced 16000Hz) and downsample cleanly
      const inputCtx = new AudioCtx();
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        void inputCtx.resume().catch(() => {});
      }
      const source = inputCtx.createMediaStreamSource(stream);
      sourceRef.current = source;

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      // Connect through zero-gain node so raw mic never echoes through speakers
      const zeroGain = inputCtx.createGain();
      zeroGain.gain.value = 0;

      processor.onaudioprocess = (e) => {
        const currentWs = wsRef.current;
        if (!currentWs || currentWs.readyState !== WebSocket.OPEN || !readyRef.current) return;
        if (mutedRef.current) {
          setMicLevel(0);
          return;
        }
        const raw = e.inputBuffer.getChannelData(0);
        const rms = computeRms(raw);
        setMicLevel(Math.min(1, rms * 5.2));
        const pcm16k = downsampleTo16k(raw, inputCtx.sampleRate);
        const base64 = float32ToPcm16Base64(pcm16k);
        currentWs.send(JSON.stringify({ type: 'audio', data: base64 }));
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(inputCtx.destination);
      setMicActive(true);
      setMicPerm('granted');
      setShowAllowHelp(false);
    } catch {
      setErrorMsg(
        ne ? 'अडियो रेकर्डिङ सुरु गर्न सकिएन।' : 'Could not start microphone audio pipeline.',
      );
    }
  }, [ne]);

  const requestMicrophoneOnly = async (): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPerm('unsupported');
      setShowAllowHelp(true);
      setErrorMsg(
        ne
          ? 'यो ब्राउजरमा माइक्रोफोन उपलब्ध छैन। तलको "आवाज सुन्दै टाइप गरेर" बटनबाट लाइभ सुरु गर्न सक्नुहुन्छ।'
          : 'Microphone is unavailable in this browser. You can still start Listen & Type Live mode below.',
      );
      return null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setMicPerm('granted');
      setErrorMsg(null);
      setShowAllowHelp(false);
      soundFx.coin();
      return stream;
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMsg(
          ne
            ? 'माइक्रोफोन उपकरण भेटिएन। इयरफोन वा माइक जोडेर फेरि प्रयास गर्नुहोस्।'
            : 'No microphone device found. Connect a mic or use Listen & Type Live mode below.',
        );
      } else {
        setMicPerm('denied');
        setShowAllowHelp(true);
        setErrorMsg(
          ne
            ? 'माइक्रोफोन अनुमति रोकिएको छ। कृपया तलको "माइक Allow गर्नुहोस्" वा ब्राउजरको लक् आइकनबाट Allow गर्नुहोस्।'
            : 'Microphone permission is blocked. Tap "Allow Microphone" below or enable it in browser site settings.',
        );
      }
      return null;
    }
  };

  const handleAllowMicClick = async () => {
    soundFx.tap();
    const stream = await requestMicrophoneOnly();
    if (!stream) return;
    if (status === 'connected') {
      attachMicStream(stream);
    } else {
      // Stop preview stream now that permission is granted
      stream.getTracks().forEach((t) => t.stop());
    }
  };

  const startLiveCall = async (withMic: boolean) => {
    stopSession();
    setErrorMsg(null);
    setTurns([]);
    setElapsedSec(0);
    setMuted(false);
    mutedRef.current = false;

    let stream: MediaStream | null = null;
    if (withMic) {
      stream = await requestMicrophoneOnly();
      if (!stream) {
        setStatus('idle');
        return;
      }
    }

    setStatus('connecting');
    soundFx.tap();

    // Unlock 24kHz audio output synchronously inside user gesture
    const player = new LiveAudioPlayer((speaking) => {
      setAiSpeaking(speaking);
    });
    player.unlock();
    playerRef.current = player;
    readyRef.current = false;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({
      lang: targetCode,
      level,
      mode,
      voice,
    });
    const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-tutor?${qs.toString()}`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (stream) {
        attachMicStream(stream);
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        };
        if (msg.type === 'ready') {
          readyRef.current = true;
          setStatus('connected');
          soundFx.coin();
        } else if (msg.type === 'audio' && msg.data) {
          playerRef.current?.playChunk(msg.data);
        } else if (msg.type === 'userTranscript' && msg.text) {
          appendTranscript('user', msg.text);
        } else if (msg.type === 'aiTranscript' && msg.text) {
          appendTranscript('ai', msg.text);
        } else if (msg.type === 'interrupted') {
          playerRef.current?.interrupt();
          activeTurnIdsRef.current.ai = null;
        } else if (msg.type === 'turnComplete') {
          activeTurnIdsRef.current.ai = null;
          activeTurnIdsRef.current.user = null;
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message || 'लाइभ जडानमा समस्या भयो।');
          setStatus('error');
          stopSession();
        }
      } catch {
        // ignore bad frame
      }
    };

    ws.onerror = () => {
      setErrorMsg(
        ne
          ? 'सर्भरसँग लाइभ जडान हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।'
          : 'Could not connect to live voice server. Please try again.',
      );
      setStatus('error');
      stopSession();
    };

    ws.onclose = () => {
      setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      stopSession();
    };
  };

  const endLiveCall = () => {
    soundFx.tap();
    stopSession();
    setStatus('idle');
  };

  const sendLiveMessage = (rawText: string) => {
    const clean = rawText.trim();
    const ws = wsRef.current;
    if (!clean || !ws || ws.readyState !== WebSocket.OPEN) return;
    soundFx.tap();
    appendTranscript('user', clean);
    ws.send(JSON.stringify({ type: 'text', text: clean }));
    setLiveTextInput('');
  };

  const orbScale =
    status === 'connected'
      ? aiSpeaking
        ? 1.09
        : micActive
          ? 1 + micLevel * 0.22
          : 1
      : 1;

  return (
    <div className="flex flex-1 flex-col gap-4 rounded-2xl bg-slate-900/75 p-4 ring-1 ring-slate-800 sm:p-6">
      {/* Microphone Permission Status Bar with Direct Allow Action */}
      <div
        className={`flex flex-col gap-2.5 rounded-2xl p-3.5 ring-1 sm:flex-row sm:items-center sm:justify-between ${
          micPerm === 'granted'
            ? 'bg-emerald-950/35 ring-emerald-500/30'
            : micPerm === 'denied' || micPerm === 'unsupported'
              ? 'bg-rose-950/35 ring-rose-500/40'
              : 'bg-slate-950/65 ring-slate-800'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {micPerm === 'granted' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-400 shrink-0" />
          ) : (
            <ShieldAlert
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                micPerm === 'denied' || micPerm === 'unsupported'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
          )}
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-white">
              {micPerm === 'granted'
                ? ne
                  ? 'माइक्रोफोन अनुमति प्राप्त छ (Ready)'
                  : 'Microphone Allowed (Ready)'
                : micPerm === 'denied'
                  ? ne
                    ? 'माइक्रोफोन अनुमति रोकिएको छ (Blocked)'
                    : 'Microphone Permission Blocked'
                  : micPerm === 'unsupported'
                    ? ne
                      ? 'यो डिभाइस/ब्राउजरमा माइक उपलब्ध छैन'
                      : 'Microphone Not Available Here'
                    : ne
                      ? 'बोलेर सिक्न माइक्रोफोन अनुमति चाहिन्छ'
                      : 'Allow microphone access to speak live'}
            </div>
            <div className="text-slate-300">
              {micPerm === 'granted'
                ? ne
                  ? 'अब सीधै नेपालीमा बोल्दै AI सँग कुराकानी गर्न सक्नुहुन्छ।'
                  : 'You are all set to speak live with the AI tutor.'
                : ne
                  ? 'Allow थिचेर अनुमति दिनुहोस् वा तलको टाइप-लाइभ मोड प्रयोग गर्नुहोस्।'
                  : 'Tap Allow Microphone or use Listen & Type Live mode below.'}
            </div>
          </div>
        </div>

        {micPerm !== 'granted' && (
          <button
            type="button"
            onClick={() => void handleAllowMicClick()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 transition-transform active:scale-95 hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>{ne ? 'माइक Allow गर्नुहोस्' : 'Allow Microphone'}</span>
          </button>
        )}
      </div>

      {/* Step-by-step Unblock Guide if browser permanently blocked Mic */}
      {showAllowHelp && micPerm !== 'granted' && (
        <div className="rounded-2xl bg-slate-950/85 p-4 text-xs leading-relaxed text-slate-200 ring-1 ring-amber-500/35">
          <div className="font-semibold text-amber-300">
            {ne ? 'ब्राउजरबाट माइक्रोफोन Allow गर्ने सजिलो तरिका:' : 'How to unlock Microphone in your browser:'}
          </div>
          <ol className="mt-2 list-inside list-decimal space-y-1 text-slate-300">
            <li>
              {ne
                ? 'माथि ठेगाना (URL) को छेउमा रहेको 🔒 लक वा सेटिङ आइकन थिच्नुहोस्।'
                : 'Tap the 🔒 lock or tune icon next to the website address bar.'}
            </li>
            <li>
              {ne
                ? 'Permissions / Site Settings → Microphone → Allow छान्नुहोस्।'
                : 'Open Permissions / Site Settings and set Microphone to Allow.'}
            </li>
            <li>
              {ne
                ? 'त्यसपछि पेज रिफ्रेस गर्नुहोस् र फेरि "लाइभ कुराकानी सुरु गर्नुहोस्" थिच्नुहोस्।'
                : 'Reload the page and tap Start Live Voice Call again.'}
            </li>
          </ol>
        </div>
      )}

      {/* Voice Selection Row (when idle) */}
      {(status === 'idle' || status === 'error') && (
        <div className="flex flex-col items-center gap-2">
          <div className="text-xs font-medium text-slate-400">
            {ne ? 'AI गुरुको आवाज छान्नुहोस्:' : 'Choose Tutor Voice:'}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {VOICES.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  soundFx.tap();
                  setVoice(v.id);
                }}
                className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold transition-colors ring-1 ${
                  voice === v.id
                    ? 'bg-amber-500 text-slate-950 ring-amber-400'
                    : 'bg-slate-950/70 text-slate-300 ring-slate-800 hover:bg-slate-800'
                }`}
              >
                {ne ? v.labelNe : v.labelEn}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Central Animated Live Voice Orb */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="relative flex h-40 w-40 items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full transition-all duration-150 ${
              status === 'connected'
                ? aiSpeaking
                  ? 'bg-amber-500/25 shadow-[0_0_60px_rgba(245,158,11,0.45)] animate-pulse'
                  : micActive
                    ? 'bg-teal-500/20 shadow-[0_0_45px_rgba(45,212,191,0.35)]'
                    : 'bg-sky-500/15 shadow-[0_0_35px_rgba(56,189,248,0.28)]'
                : status === 'connecting'
                  ? 'bg-amber-500/15 animate-pulse'
                  : 'bg-slate-800/40'
            }`}
            style={{ transform: `scale(${orbScale})` }}
          />
          <div
            className={`relative z-10 flex h-28 w-28 flex-col items-center justify-center rounded-full ring-2 transition-all duration-150 ${
              status === 'connected'
                ? aiSpeaking
                  ? 'bg-gradient-to-br from-amber-400 to-orange-600 text-slate-950 ring-amber-200'
                  : !micActive
                    ? 'bg-gradient-to-br from-sky-400 to-indigo-600 text-slate-950 ring-sky-200'
                    : muted
                      ? 'bg-slate-800 text-slate-400 ring-slate-600'
                      : 'bg-gradient-to-br from-teal-400 to-emerald-600 text-slate-950 ring-teal-200'
                : 'bg-slate-950 text-amber-400 ring-amber-500/40'
            }`}
            style={{ transform: `scale(${1 + (aiSpeaking ? 0.04 : micLevel * 0.08)})` }}
          >
            {status === 'connecting' ? (
              <Loader2 className="h-10 w-10 animate-spin text-amber-400" />
            ) : status === 'connected' ? (
              aiSpeaking ? (
                <Volume2 className="h-11 w-11" />
              ) : !micActive ? (
                <Volume2 className="h-10 w-10" />
              ) : muted ? (
                <MicOff className="h-10 w-10" />
              ) : (
                <Mic className="h-11 w-11" />
              )
            ) : (
              <Phone className="h-10 w-10" />
            )}
          </div>
        </div>

        {/* Live Status Caption */}
        <div className="mt-2 text-center">
          <div className="font-display text-lg font-bold text-white">
            {status === 'connecting'
              ? ne
                ? 'लाइभ जडान हुँदैछ...'
                : 'Connecting live...'
              : status === 'connected'
                ? aiSpeaking
                  ? ne
                    ? `AI ${targetNameNe} गुरु बोल्दै हुनुहुन्छ`
                    : `AI ${targetNameEn} Tutor is speaking`
                  : !micActive
                    ? ne
                      ? 'तल टाइप गरेर वा ट्याप गरेर बोल्न लगाउनुहोस्'
                      : 'Type or tap a prompt below — AI speaks live!'
                    : muted
                      ? ne
                        ? 'माइक म्युट छ'
                        : 'Microphone muted'
                      : ne
                        ? 'तपाईं बोल्नुहोस् — म सुन्दैछु!'
                        : 'Speak now — I am listening!'
                : ne
                  ? `नेपालीमा ${targetNameNe} लाइभ अभ्यास`
                  : `Live ${targetNameEn} Voice Practice`}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {status === 'connected'
              ? `● LIVE · ${formatDuration(elapsedSec)}`
              : ne
                ? 'सीधै आवाजमा बोल्नुहोस् वा माइक बिना पनि सुन्दै अभ्यास गर्नुहोस्।'
                : 'Speak directly with your voice, or start Listen & Type mode without a mic.'}
          </div>
        </div>

        {/* Call Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {status === 'connected' ? (
            <>
              {micActive ? (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setMuted((m) => !m);
                  }}
                  className={`flex min-h-[48px] items-center gap-2 rounded-2xl px-5 text-sm font-semibold transition-colors ring-1 ${
                    muted
                      ? 'bg-amber-500/20 text-amber-300 ring-amber-400/50'
                      : 'bg-slate-800 text-white ring-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{muted ? (ne ? 'अनम्युट' : 'Unmute') : (ne ? 'म्युट' : 'Mute')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleAllowMicClick()}
                  className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-teal-500 px-5 text-sm font-bold text-slate-950 hover:bg-teal-400"
                >
                  <Mic className="h-4 w-4" />
                  <span>{ne ? 'माइक खोल्नुहोस्' : 'Enable Mic'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={endLiveCall}
                className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-rose-600 px-6 text-sm font-bold text-white shadow-lg transition-transform active:scale-95 hover:bg-rose-500"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{ne ? 'कल काट्नुहोस्' : 'End Call'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={status === 'connecting'}
                onClick={() => void startLiveCall(true)}
                className="flex min-h-[50px] items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 text-sm font-bold text-slate-950 shadow-xl transition-transform active:scale-95 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50"
              >
                {status === 'connecting' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
                <span>
                  {status === 'connecting'
                    ? ne
                      ? 'जडान हुँदै...'
                      : 'Connecting...'
                    : ne
                      ? 'माइकसहित लाइभ सुरु'
                      : 'Start Live with Mic'}
                </span>
              </button>

              <button
                type="button"
                disabled={status === 'connecting'}
                onClick={() => void startLiveCall(false)}
                className="flex min-h-[50px] items-center gap-2 rounded-2xl bg-slate-800 px-5 text-xs font-semibold text-teal-300 ring-1 ring-teal-500/35 hover:bg-slate-700 disabled:opacity-50"
              >
                <Volume2 className="h-4 w-4" />
                <span>
                  {ne ? 'माइक बिना सुन्दै सुरु (Listen & Type)' : 'Start Without Mic (Listen & Type)'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-950/85 px-4 py-2.5 text-center text-xs font-medium text-rose-200 ring-1 ring-rose-500/40">
          {errorMsg}
        </div>
      )}

      {/* Quick In-Call Prompt Chips + Inline Type-to-Speak Composer */}
      {status === 'connected' && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {QUICK_STEERS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendLiveMessage(q)}
                className="min-h-[34px] rounded-xl bg-slate-950/80 px-3 text-xs font-medium text-teal-300 ring-1 ring-teal-500/30 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendLiveMessage(liveTextInput);
            }}
            className="flex items-center gap-2 rounded-2xl bg-slate-950/85 p-1.5 ring-1 ring-slate-700/80"
          >
            <input
              type="text"
              value={liveTextInput}
              onChange={(e) => setLiveTextInput(e.target.value)}
              placeholder={
                ne
                  ? 'नेपालीमा टाइप गर्नुहोस् — AI आवाजमै जवाफ दिन्छ...'
                  : 'Type in Nepali — AI replies in live voice...'
              }
              className="min-h-[40px] flex-1 bg-transparent px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!liveTextInput.trim()}
              aria-label="Send live message"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Live Dual Transcript Feed */}
      {turns.length > 0 && (
        <div className="flex max-h-64 flex-col gap-2.5 overflow-y-auto rounded-2xl bg-slate-950/75 p-3.5 ring-1 ring-slate-800">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span>{ne ? 'लाइभ ट्रान्सक्रिप्ट (कुराकानीको लिखित रूप)' : 'Live Transcript'}</span>
          </div>
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed sm:text-sm ${
                  turn.role === 'user'
                    ? 'rounded-br-sm bg-teal-500/20 text-teal-100 ring-1 ring-teal-500/35'
                    : 'rounded-bl-sm bg-slate-900 text-slate-100 ring-1 ring-slate-700/80'
                }`}
              >
                {turn.text}
              </div>
            </div>
          ))}
          <div ref={endScrollRef} />
        </div>
      )}
    </div>
  );
};
