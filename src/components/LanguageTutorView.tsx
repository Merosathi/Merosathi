import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types/game';
import { soundFx } from '../utils/sound';
import { LiveVoiceTutorPanel } from './LiveVoiceTutorPanel';

interface LanguageTutorViewProps {
  language: Language;
}

type TutorLangCode = 'en' | 'ja' | 'ko' | 'hi' | 'zh' | 'fr' | 'es' | 'de' | 'ar';
type TutorLevel = 'beginner' | 'intermediate' | 'advanced';
type TutorMode = 'chat' | 'daily' | 'translate' | 'quiz';

interface TutorLangOption {
  code: TutorLangCode;
  badge: string;
  nameEn: string;
  nameNe: string;
  nativeLabel: string;
  speechLocale: string;
  greetingNe: string;
  starters: string[];
}

const TUTOR_LANGUAGES: TutorLangOption[] = [
  {
    code: 'en',
    badge: 'EN',
    nameEn: 'English',
    nameNe: 'अंग्रेजी',
    nativeLabel: 'English',
    speechLocale: 'en-US',
    greetingNe: 'नमस्ते! म तपाईंको अंग्रेजी गुरु हुँ। नेपालीमा जे मन लाग्छ सोध्नुहोस् — म सरल तरिकाले अंग्रेजी बोल्न सिकाउनेछु।',
    starters: [
      'आफ्नो परिचय अंग्रेजीमा कसरी दिने?',
      'दैनिक बोलिने ५ वटा सजिलो अंग्रेजी वाक्य सिकाउनुहोस्',
      'होटलमा कोठा बुक गर्दा अंग्रेजीमा के भन्ने?',
      'अन्तर्वार्ता (Interview) मा सोधिने प्रश्न अभ्यास गरौं',
    ],
  },
  {
    code: 'ja',
    badge: 'JP',
    nameEn: 'Japanese',
    nameNe: 'जापानी',
    nativeLabel: '日本語',
    speechLocale: 'ja-JP',
    greetingNe: 'कोनिचिवा! नेपालीमा कुरा गर्दै जापानी भाषा सिकौं। अभिवादन, काम वा जापान यात्राका वाक्य सोध्नुहोस्।',
    starters: [
      'जापानीमा नमस्ते र धन्यवाद कसरी भन्ने?',
      'आफ्नो नाम र देश जापानीमा भन्न सिकाउनुहोस्',
      'रेस्टुरेन्टमा खाना अर्डर गर्ने जापानी वाक्य',
      'जापानी भाषामा १ देखि १० सम्म गन्ती सिकाउनुहोस्',
    ],
  },
  {
    code: 'ko',
    badge: 'KR',
    nameEn: 'Korean',
    nameNe: 'कोरियन',
    nativeLabel: '한국어',
    speechLocale: 'ko-KR',
    greetingNe: 'आन्योङहासेयो! अब नेपालीमा कुरा गर्दै सजिलै कोरियन भाषा सिकौं। दैनिक बोलचाल वा EPS अभ्यास सुरु गरौं।',
    starters: [
      'कोरियनमा नमस्ते र सन्चै हुनुहुन्छ कसरी भन्ने?',
      'कार्यस्थल (Work) मा काम लाग्ने कोरियन वाक्य',
      'बजारमा मूल्य सोध्ने कोरियन भाषा सिकाउनुहोस्',
      'हङ्गुल (Hangul) सिक्न कहाँबाट सुरु गर्ने?',
    ],
  },
  {
    code: 'hi',
    badge: 'IN',
    nameEn: 'Hindi',
    nameNe: 'हिन्दी',
    nativeLabel: 'हिन्दी',
    speechLocale: 'hi-IN',
    greetingNe: 'नमस्ते! नेपालीबाट शुद्ध र सहज हिन्दी बोल्न सिकौं। वाक्य वा अनुवाद जे पनि सोध्नुहोस्।',
    starters: [
      'नेपाली र हिन्दीबीच फरक पर्ने ५ वाक्य',
      'अफिसमा सभ्य भएर हिन्दी कसरी बोल्ने?',
      'यात्रा गर्दा प्रयोग हुने हिन्दी वाक्यहरू',
      'आज मसँग हिन्दीमा सानो कुराकानी अभ्यास गरौं',
    ],
  },
  {
    code: 'zh',
    badge: 'CN',
    nameEn: 'Chinese',
    nameNe: 'चिनियाँ',
    nativeLabel: '中文',
    speechLocale: 'zh-CN',
    greetingNe: 'नि हाओ! नेपालीमा बुझ्दै चिनियाँ (Mandarin) भाषा पिन्यिनसहित सिकौं।',
    starters: [
      'चिनियाँमा नमस्ते, धन्यवाद र माफ गर्नुहोस् कसरी भन्ने?',
      'व्यापार वा किनमेलमा काम लाग्ने चिनियाँ वाक्य',
      'आफ्नो परिचय चिनियाँ भाषामा सिकाउनुहोस्',
      'चिनियाँमा १ देखि १० सम्म गन्ती सिकाउनुहोस्',
    ],
  },
  {
    code: 'fr',
    badge: 'FR',
    nameEn: 'French',
    nameNe: 'फ्रेन्च',
    nativeLabel: 'Français',
    speechLocale: 'fr-FR',
    greetingNe: 'बोन्जुर! नेपालीमा सरल व्याख्यासहित फ्रेन्च भाषा सिक्न सुरु गरौं।',
    starters: [
      'फ्रेन्चमा नमस्ते र के छ खबर कसरी भन्ने?',
      'क्याफेमा कफी अर्डर गर्ने फ्रेन्च वाक्य',
      'दैनिक प्रयोग हुने ५ मीठा फ्रेन्च शब्दहरू',
      'आफ्नो परिचय फ्रेन्चमा भन्न सिकाउनुहोस्',
    ],
  },
  {
    code: 'es',
    badge: 'ES',
    nameEn: 'Spanish',
    nameNe: 'स्पेनिस',
    nativeLabel: 'Español',
    speechLocale: 'es-ES',
    greetingNe: 'ओला! नेपालीमा कुरा गर्दै रमाइलो स्पेनिस भाषा सिकौं।',
    starters: [
      'स्पेनिसमा नमस्ते र धन्यवाद कसरी भन्ने?',
      'यात्रामा काम लाग्ने ५ स्पेनिस वाक्य',
      'स्पेनिसमा आफ्नो परिचय दिन सिकाउनुहोस्',
      'आज सानो स्पेनिस क्विज खेलौं',
    ],
  },
  {
    code: 'de',
    badge: 'DE',
    nameEn: 'German',
    nameNe: 'जर्मन',
    nativeLabel: 'Deutsch',
    speechLocale: 'de-DE',
    greetingNe: 'हालो! नेपालीमा बुझ्दै जर्मन भाषा (Deutsch) सरल तरिकाले सिकौं।',
    starters: [
      'जर्मनमा नमस्ते र बिदाइ कसरी भन्ने?',
      'पढाइ वा कामको लागि उपयोगी जर्मन वाक्य',
      'आफ्नो परिचय जर्मनमा कसरी दिने?',
      'दैनिक प्रयोग हुने ५ जर्मन शब्दहरू',
    ],
  },
  {
    code: 'ar',
    badge: 'AR',
    nameEn: 'Arabic',
    nameNe: 'अरबी',
    nativeLabel: 'العربية',
    speechLocale: 'ar-SA',
    greetingNe: 'मर्हबा! नेपालीमा कुरा गर्दै सजिलो अरबी भाषा र खाडी देशमा बोलिने वाक्य सिकौं।',
    starters: [
      'अरबीमा नमस्ते र सन्चै छौ कसरी भन्ने?',
      'खाडी देशमा काम गर्दा चाहिने अरबी वाक्य',
      'किनमेल र ट्याक्सीमा बोल्ने अरबी भाषा',
      'दैनिक बोलिने ५ सजिलो अरबी शब्दहरू',
    ],
  },
];

interface PhraseItem {
  targetText: string;
  pronunciationNe: string;
  meaningNe: string;
}

interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  phrases?: PhraseItem[];
  practiceTipNe?: string;
  suggestions?: string[];
}

const STORAGE_PREFIX = 'kheladi_ai_tutor_v1_';

function loadChats(code: TutorLangCode): TutorMessage[] {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${code}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveChats(code: TutorLangCode, list: TutorMessage[]): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${code}`, JSON.stringify(list.slice(-30)));
  } catch {
    // Ignore storage quota errors
  }
}

export const LanguageTutorView: React.FC<LanguageTutorViewProps> = ({ language }) => {
  const ne = language === 'ne';
  const [tutorView, setTutorView] = useState<'live' | 'chat'>('live');
  const [targetCode, setTargetCode] = useState<TutorLangCode>('en');
  const [level, setLevel] = useState<TutorLevel>('beginner');
  const [mode, setMode] = useState<TutorMode>('chat');
  const [messages, setMessages] = useState<TutorMessage[]>(() => loadChats('en'));
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const currentLang =
    TUTOR_LANGUAGES.find((l) => l.code === targetCode) ?? TUTOR_LANGUAGES[0];

  useEffect(() => {
    setMessages(loadChats(targetCode));
    setErrorMsg(null);
  }, [targetCode]);

  useEffect(() => {
    saveChats(targetCode, messages);
  }, [targetCode, messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const speakPhrase = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/\([^)]*\)/g, '').trim() || text;
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = currentLang.speechLocale;
      utter.rate = 0.88;
      utter.onstart = () => setSpeakingText(text);
      utter.onend = () => setSpeakingText(null);
      utter.onerror = () => setSpeakingText(null);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingText(null);
    }
  };

  const copyPhrase = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      soundFx.tap();
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('यो ब्राउजरमा भ्वाइस टाइपिङ उपलब्ध छैन। कृपया Chrome प्रयोग गर्नुहोस् वा टाइप गर्नुहोस्।');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'ne-NP';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript?.trim();
        if (spoken) {
          setInput(spoken);
          void sendMessage(spoken);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setErrorMsg('आवाज सुनिएन। कृपया माइक अनुमति जाँच गरेर फेरि बोल्नुहोस्।');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setErrorMsg(null);
      setListening(true);
      soundFx.tap();
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('माइक सुरु गर्न सकिएन।');
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    soundFx.tap();
    setErrorMsg(null);
    const userMsg: TutorMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/language-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLang: targetCode,
          level,
          mode,
          messages: nextHistory.slice(-10).map((m) => ({
            role: m.role,
            text: m.role === 'assistant' ? `${m.text}` : m.text,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        nepaliReply?: string;
        phrases?: PhraseItem[];
        practiceTipNe?: string;
        suggestions?: string[];
        error?: string;
      };

      if (!response.ok) {
        setErrorMsg(data.error || 'जवाफ लोड गर्न सकिएन। कृपया फेरि प्रयास गर्नुहोस्।');
        setLoading(false);
        return;
      }

      const aiMsg: TutorMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.nepaliReply || 'यहाँ तपाईंको लागि अभ्यास:',
        phrases: Array.isArray(data.phrases) ? data.phrases : [],
        practiceTipNe: data.practiceTipNe,
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
      };
      setMessages((prev) => [...prev, aiMsg]);
      soundFx.coin();
    } catch {
      setErrorMsg('सर्भरसँग सम्पर्क हुन सकेन। कृपया इन्टरनेट जाँच गरी फेरि प्रयास गर्नुहोस्।');
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    soundFx.tap();
    setMessages([]);
    setErrorMsg(null);
    try {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${targetCode}`);
    } catch {
      // ignore
    }
  };

  const levels: Array<{ id: TutorLevel; labelNe: string; labelEn: string }> = [
    { id: 'beginner', labelNe: 'सुरुवाती', labelEn: 'Beginner' },
    { id: 'intermediate', labelNe: 'मध्यम', labelEn: 'Intermediate' },
    { id: 'advanced', labelNe: 'उच्च', labelEn: 'Advanced' },
  ];

  const modes: Array<{ id: TutorMode; labelNe: string; labelEn: string }> = [
    { id: 'chat', labelNe: 'कुराकानी', labelEn: 'Chat' },
    { id: 'daily', labelNe: 'दैनिक वाक्य', labelEn: 'Daily' },
    { id: 'translate', labelNe: 'अनुवाद', labelEn: 'Translate' },
    { id: 'quiz', labelNe: 'क्विज', labelEn: 'Quiz' },
  ];

  const lastAiSuggestions =
    [...messages].reverse().find((m) => m.role === 'assistant')?.suggestions ?? [];

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-112px)] w-full max-w-4xl flex-col gap-4 px-4 pb-24 pt-4 md:min-h-[calc(100dvh-64px)] md:px-6 md:pb-6 md:pt-6">
      {/* Header & Language Picker */}
      <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-400">
              <Globe className="h-3.5 w-3.5" />
              <span>{ne ? 'नेपाली AI भाषा गुरु' : 'Nepali AI Language Tutor'}</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white">
              {ne
                ? `नेपालीमा कुरा गर्दै ${currentLang.nameNe} सिक्नुहोस्`
                : `Learn ${currentLang.nameEn} in Nepali`}
            </h1>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-800 px-3 text-xs font-medium text-slate-200 hover:bg-slate-700 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{ne ? 'नयाँ च्याट' : 'New Chat'}</span>
            </button>
          )}
        </div>

        {/* Target Language Selector Chips */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {TUTOR_LANGUAGES.map((opt) => {
            const active = opt.code === targetCode;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  soundFx.tap();
                  setTargetCode(opt.code);
                }}
                className={`flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ring-1 ${
                  active
                    ? 'bg-amber-500 text-slate-950 ring-amber-400'
                    : 'bg-slate-950/70 text-slate-200 ring-slate-800 hover:bg-slate-800'
                }`}
              >
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active ? 'bg-slate-950/15 text-slate-950' : 'bg-slate-800 text-amber-400'
                  }`}
                >
                  {opt.badge}
                </span>
                <span>{ne ? opt.nameNe : `${opt.nameNe} (${opt.nameEn})`}</span>
              </button>
            );
          })}
        </div>

        {/* Level + Mode Row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
          {/* Live Voice vs Text Chat primary switch */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-950/80 p-1 ring-1 ring-amber-500/35">
            <button
              type="button"
              onClick={() => {
                soundFx.tap();
                setTutorView('live');
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                tutorView === 'live'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-amber-200 hover:text-white'
              }`}
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{ne ? 'लाइभ आवाज' : 'Live Voice'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.tap();
                setTutorView('chat');
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                tutorView === 'chat'
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{ne ? 'टेक्स्ट च्याट' : 'Text Chat'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-slate-950/70 p-1 ring-1 ring-slate-800">
              {modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setMode(m.id);
                  }}
                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    mode === m.id
                      ? 'bg-teal-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {ne ? m.labelNe : m.labelEn}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-950/70 p-1 ring-1 ring-slate-800">
              {levels.map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setLevel(lv.id);
                  }}
                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    level === lv.id
                      ? 'bg-slate-700 text-amber-300 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {ne ? lv.labelNe : lv.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {tutorView === 'live' ? (
        <LiveVoiceTutorPanel
          targetCode={targetCode}
          targetNameNe={currentLang.nameNe}
          targetNameEn={currentLang.nameEn}
          level={level}
          mode={mode}
          ne={ne}
        />
      ) : (
      <>
      {/* Conversation Feed */}
      <section className="flex flex-1 flex-col gap-3 rounded-2xl bg-slate-900/60 p-3.5 ring-1 ring-slate-800/80 sm:p-5">
        {messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <MessageSquare className="h-7 w-7" />
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-200 sm:text-[15px]">
              {currentLang.greetingNe}
            </p>
            <div className="mt-5 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
              {currentLang.starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="flex min-h-[48px] items-center gap-2.5 rounded-xl bg-slate-950/75 px-3.5 py-2.5 text-left text-xs font-medium text-slate-200 ring-1 ring-slate-800 transition-colors hover:border-amber-500/40 hover:bg-slate-800 hover:text-white"
                >
                  <BookOpen className="h-4 w-4 text-teal-400 shrink-0" />
                  <span className="leading-snug">{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-amber-500 px-4 py-2.5 text-sm font-medium text-slate-950 shadow-sm">
                    {msg.text}
                  </div>
                ) : (
                  <div className="w-full max-w-[95%] space-y-3 rounded-2xl rounded-bl-sm bg-slate-950/90 p-4 ring-1 ring-slate-800">
                    <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {ne ? `AI ${currentLang.nameNe} गुरु` : `AI ${currentLang.nameEn} Tutor`}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-100 whitespace-pre-wrap">
                      {msg.text}
                    </p>

                    {msg.phrases && msg.phrases.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {msg.phrases.map((ph, idx) => {
                          const pKey = `${msg.id}-${idx}`;
                          const isSpeaking = speakingText === ph.targetText;
                          return (
                            <div
                              key={pKey}
                              className="flex flex-col justify-between gap-2 rounded-xl bg-slate-900 p-3 ring-1 ring-slate-800"
                            >
                              <div>
                                <div className="text-sm font-bold text-amber-300 leading-snug">
                                  {ph.targetText}
                                </div>
                                <div className="mt-1 text-xs font-medium text-teal-300">
                                  उच्चारण: {ph.pronunciationNe}
                                </div>
                                <div className="mt-0.5 text-xs text-slate-300">
                                  अर्थ: {ph.meaningNe}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => speakPhrase(ph.targetText)}
                                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                                    isSpeaking
                                      ? 'bg-teal-500 text-slate-950'
                                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                                  }`}
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>{isSpeaking ? 'बोलिँदै...' : 'सुन्नुहोस्'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void copyPhrase(ph.targetText, pKey)}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700"
                                >
                                  {copiedId === pKey ? (
                                    <>
                                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                                      <span className="text-emerald-300">कपी भयो</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3.5 w-3.5" />
                                      <span>कपी</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {msg.practiceTipNe && (
                      <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200 ring-1 ring-amber-500/25">
                        <span className="font-semibold">अभ्यास: </span>
                        {msg.practiceTipNe}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 rounded-2xl bg-slate-950/80 px-4 py-3 text-xs font-medium text-slate-300 ring-1 ring-slate-800 w-fit">
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                <span>नेपालीमा जवाफ तयार हुँदैछ...</span>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}

        {errorMsg && (
          <div className="mt-2 rounded-xl bg-rose-950/85 px-3.5 py-2.5 text-xs font-medium text-rose-200 ring-1 ring-rose-500/40">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Quick Suggestions from last AI turn */}
      {lastAiSuggestions.length > 0 && !loading && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {lastAiSuggestions.map((sg) => (
            <button
              key={sg}
              type="button"
              onClick={() => void sendMessage(sg)}
              className="min-h-[34px] rounded-xl bg-slate-900 px-3 text-xs font-medium text-teal-300 ring-1 ring-teal-500/30 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {sg}
            </button>
          ))}
        </div>
      )}

      {/* Message Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="sticky bottom-[68px] z-20 flex items-center gap-2 rounded-2xl bg-slate-900/95 p-2 shadow-xl ring-1 ring-slate-700/80 backdrop-blur-md md:bottom-4"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          placeholder={`नेपालीमा सोध्नुहोस् (जस्तै: "${currentLang.nameNe} मा धन्यवाद कसरी भन्ने?")`}
          className="min-h-[44px] flex-1 bg-transparent px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
        />
        <button
          type="button"
          onClick={toggleVoiceInput}
          disabled={loading}
          aria-label={listening ? 'Stop voice input' : 'Speak in Nepali'}
          title={listening ? 'बोली रोक्नुहोस्' : 'नेपालीमा बोल्नुहोस्'}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-all shrink-0 ${
            listening
              ? 'bg-rose-500 text-white animate-pulse'
              : 'bg-slate-800 text-teal-300 hover:bg-slate-700'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-transform active:scale-95 hover:bg-amber-400 disabled:opacity-45 shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
      </>
      )}
    </div>
  );
};
