import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Delete,
  History,
  Percent,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types/game';
import { soundFx } from '../utils/sound';
import { AdsterraInlineBanner } from './AdsterraAds';

interface TekmanCalculatorViewProps {
  language: Language;
}

type CalcTab = 'scientific' | 'converter' | 'finance';
type AngleMode = 'DEG' | 'RAD';
type ConvertCategory = 'area' | 'length' | 'weight' | 'temp' | 'data';

interface HistoryItem {
  id: string;
  expr: string;
  result: string;
  at: string;
}

const HISTORY_KEY = 'tekman_calculator_history_v1';
const MEMORY_KEY = 'tekman_calculator_memory_v1';

// Safe recursive-descent math evaluator (zero eval / Function)
function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return NaN;
  if (n > 170) return Infinity;
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function safeEvaluate(rawExpr: string, angleMode: AngleMode, ansValue: number): number {
  const normalized = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\bANS\b/gi, `(${Number.isFinite(ansValue) ? ansValue : 0})`)
    .replace(/\be\b/g, `(${Math.E})`)
    .replace(/\s+/g, '');

  if (!normalized) return 0;

  let i = 0;
  const peek = () => normalized[i];
  const consume = () => normalized[i++];
  const degToRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const radToDeg = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  const parseExpression = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePower();
      if (op === '*') val *= right;
      else val = right === 0 ? NaN : val / right;
    }
    return val;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower(); // right-associative
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek() === '!' || peek() === '%') {
      const op = consume();
      if (op === '!') val = factorial(val);
      if (op === '%') val /= 100;
    }
    return val;
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume();
      const inner = parseExpression();
      if (peek() === ')') consume();
      return inner;
    }

    // Function names
    const fnMatch = normalized.slice(i).match(/^(asin|acos|atan|sqrt|sin|cos|tan|log|ln|abs)/i);
    if (fnMatch) {
      const fn = fnMatch[1].toLowerCase();
      i += fn.length;
      let arg: number;
      if (peek() === '(') {
        consume();
        arg = parseExpression();
        if (peek() === ')') consume();
      } else {
        arg = parseUnary();
      }
      switch (fn) {
        case 'sin':
          return Math.sin(degToRad(arg));
        case 'cos':
          return Math.cos(degToRad(arg));
        case 'tan':
          return Math.tan(degToRad(arg));
        case 'asin':
          return radToDeg(Math.asin(arg));
        case 'acos':
          return radToDeg(Math.acos(arg));
        case 'atan':
          return radToDeg(Math.atan(arg));
        case 'sqrt':
          return arg < 0 ? NaN : Math.sqrt(arg);
        case 'log':
          return arg <= 0 ? NaN : Math.log10(arg);
        case 'ln':
          return arg <= 0 ? NaN : Math.log(arg);
        case 'abs':
          return Math.abs(arg);
        default:
          return NaN;
      }
    }

    // Number literal (supports scientific notation)
    const numMatch = normalized.slice(i).match(/^\d*\.?\d+(?:[eE][+-]?\d+)?/);
    if (numMatch) {
      i += numMatch[0].length;
      return Number(numMatch[0]);
    }

    return NaN;
  };

  const out = parseExpression();
  if (i !== normalized.length) return NaN;
  return out;
}

function formatResult(num: number): string {
  if (!Number.isFinite(num)) return 'Error';
  if (Object.is(num, -0)) return '0';
  const abs = Math.abs(num);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-8)) {
    return num.toPrecision(8).replace(/\.?0+e/, 'e');
  }
  const rounded = Math.round(num * 1e10) / 1e10;
  return rounded.toString();
}

function loadHistory(): HistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
  } catch {
    return [];
  }
}

interface UnitDef {
  id: string;
  label: string;
  toBase: (v: number) => number;
  fromBase: (v: number) => number;
}

const UNIT_DEFS: Record<ConvertCategory, { titleEn: string; titleNe: string; units: UnitDef[] }> = {
  area: {
    titleEn: 'Land Area (Nepal)',
    titleNe: 'जग्गा क्षेत्रफल (नेपाल)',
    // Base unit = square feet (sq ft)
    units: [
      { id: 'ropani', label: 'Ropani (रोपनी)', toBase: (v) => v * 5476, fromBase: (b) => b / 5476 },
      { id: 'aana', label: 'Aana (आना)', toBase: (v) => v * 342.25, fromBase: (b) => b / 342.25 },
      { id: 'paisa', label: 'Paisa (पैसा)', toBase: (v) => v * 85.5625, fromBase: (b) => b / 85.5625 },
      { id: 'daam', label: 'Daam (दाम)', toBase: (v) => v * 21.390625, fromBase: (b) => b / 21.390625 },
      { id: 'bigha', label: 'Bigha (बिघा)', toBase: (v) => v * 72900, fromBase: (b) => b / 72900 },
      { id: 'kattha', label: 'Kattha (कट्ठा)', toBase: (v) => v * 3645, fromBase: (b) => b / 3645 },
      { id: 'dhur', label: 'Dhur (धुर)', toBase: (v) => v * 182.25, fromBase: (b) => b / 182.25 },
      { id: 'sqft', label: 'sq ft (वर्ग फिट)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'sqm', label: 'sq m (वर्ग मि.)', toBase: (v) => v * 10.76391, fromBase: (b) => b / 10.76391 },
    ],
  },
  length: {
    titleEn: 'Length',
    titleNe: 'लम्बाइ',
    // Base = meters
    units: [
      { id: 'm', label: 'Meter (m)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'km', label: 'Kilometer (km)', toBase: (v) => v * 1000, fromBase: (b) => b / 1000 },
      { id: 'cm', label: 'Centimeter (cm)', toBase: (v) => v / 100, fromBase: (b) => b * 100 },
      { id: 'ft', label: 'Feet (ft)', toBase: (v) => v * 0.3048, fromBase: (b) => b / 0.3048 },
      { id: 'in', label: 'Inch (in)', toBase: (v) => v * 0.0254, fromBase: (b) => b / 0.0254 },
      { id: 'mi', label: 'Mile (mi)', toBase: (v) => v * 1609.344, fromBase: (b) => b / 1609.344 },
    ],
  },
  weight: {
    titleEn: 'Weight / Gold',
    titleNe: 'तौल / सुन (तोला)',
    // Base = grams
    units: [
      { id: 'kg', label: 'Kilogram (kg)', toBase: (v) => v * 1000, fromBase: (b) => b / 1000 },
      { id: 'g', label: 'Gram (g)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'tola', label: 'Tola (तोला)', toBase: (v) => v * 11.6638038, fromBase: (b) => b / 11.6638038 },
      { id: 'pau', label: 'Pau (पाउ)', toBase: (v) => v * 200, fromBase: (b) => b / 200 },
      { id: 'lb', label: 'Pound (lb)', toBase: (v) => v * 453.59237, fromBase: (b) => b / 453.59237 },
    ],
  },
  temp: {
    titleEn: 'Temperature',
    titleNe: 'तापक्रम',
    // Base = Celsius
    units: [
      { id: 'c', label: 'Celsius (°C)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'f', label: 'Fahrenheit (°F)', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (b) => (b * 9) / 5 + 32 },
      { id: 'k', label: 'Kelvin (K)', toBase: (v) => v - 273.15, fromBase: (b) => b + 273.15 },
    ],
  },
  data: {
    titleEn: 'Data Size',
    titleNe: 'डाटा साइज',
    // Base = MB
    units: [
      { id: 'mb', label: 'Megabyte (MB)', toBase: (v) => v, fromBase: (b) => b },
      { id: 'gb', label: 'Gigabyte (GB)', toBase: (v) => v * 1024, fromBase: (b) => b / 1024 },
      { id: 'tb', label: 'Terabyte (TB)', toBase: (v) => v * 1048576, fromBase: (b) => b / 1048576 },
      { id: 'kb', label: 'Kilobyte (KB)', toBase: (v) => v / 1024, fromBase: (b) => b * 1024 },
    ],
  },
};

export const TekmanCalculatorView: React.FC<TekmanCalculatorViewProps> = ({ language }) => {
  const ne = language === 'ne';
  const [tab, setTab] = useState<CalcTab>('scientific');

  // Scientific calculator state
  const [expression, setExpression] = useState<string>('');
  const [resultText, setResultText] = useState<string>('0');
  const [lastAns, setLastAns] = useState<number>(0);
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [showSci, setShowSci] = useState<boolean>(true);
  const [memory, setMemory] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem(MEMORY_KEY));
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  });
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  // Unit converter state
  const [convCat, setConvCat] = useState<ConvertCategory>('area');
  const [convValue, setConvValue] = useState<string>('1');
  const [fromUnitId, setFromUnitId] = useState<string>('ropani');
  const [toUnitId, setToUnitId] = useState<string>('sqft');

  // Finance (Loan EMI + Discount) state
  const [loanAmount, setLoanAmount] = useState<string>('1000000');
  const [loanRate, setLoanRate] = useState<string>('11.5');
  const [loanYears, setLoanYears] = useState<string>('5');
  const [origPrice, setOrigPrice] = useState<string>('2500');
  const [discPct, setDiscPct] = useState<string>('15');

  const saveHistory = (items: HistoryItem[]) => {
    setHistory(items);
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    } catch {
      // ignore quota error
    }
  };

  const saveMemory = (val: number) => {
    setMemory(val);
    try {
      window.localStorage.setItem(MEMORY_KEY, String(val));
    } catch {
      // ignore
    }
  };

  // Live preview evaluation while typing
  const livePreview = useMemo(() => {
    if (!expression.trim()) return '';
    const v = safeEvaluate(expression, angleMode, lastAns);
    if (!Number.isFinite(v)) return '';
    const fmt = formatResult(v);
    return fmt === expression ? '' : fmt;
  }, [expression, angleMode, lastAns]);

  const appendToken = useCallback((token: string) => {
    soundFx.tap();
    setExpression((prev) => (prev.length > 64 ? prev : prev + token));
  }, []);

  const handleClear = useCallback(() => {
    soundFx.tap();
    setExpression('');
    setResultText('0');
  }, []);

  const handleBackspace = useCallback(() => {
    soundFx.tap();
    setExpression((prev) => {
      // Delete full function token like "sin(" cleanly
      const fnTail = prev.match(/(asin|acos|atan|sqrt|sin|cos|tan|log|ln|ANS)\(?$/);
      if (fnTail) return prev.slice(0, -fnTail[0].length);
      return prev.slice(0, -1);
    });
  }, []);

  const handleEquals = useCallback(() => {
    if (!expression.trim()) return;
    soundFx.tap();
    const val = safeEvaluate(expression, angleMode, lastAns);
    const fmt = formatResult(val);
    setResultText(fmt);
    if (Number.isFinite(val)) {
      setLastAns(val);
      const item: HistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        expr: expression,
        result: fmt,
        at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      saveHistory([item, ...history].slice(0, 25));
      setExpression(fmt);
    }
  }, [expression, angleMode, lastAns, history]);

  // Memory helpers
  const getCurrentNumeric = () => {
    if (expression.trim()) {
      const v = safeEvaluate(expression, angleMode, lastAns);
      if (Number.isFinite(v)) return v;
    }
    const r = Number(resultText);
    return Number.isFinite(r) ? r : 0;
  };

  // Keyboard support for desktop users
  useEffect(() => {
    if (tab !== 'scientific') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (/^[0-9.()+\-*/^%]$/.test(e.key)) {
        e.preventDefault();
        const mapped = e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key;
        appendToken(mapped);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, appendToken, handleEquals, handleBackspace, handleClear]);

  // Reset selected units when category changes
  const handleSelectConvCat = (cat: ConvertCategory) => {
    soundFx.tap();
    setConvCat(cat);
    const list = UNIT_DEFS[cat].units;
    setFromUnitId(list[0].id);
    setToUnitId(cat === 'area' ? 'sqft' : list[1].id);
  };

  const convResult = useMemo(() => {
    const num = Number(convValue);
    if (!Number.isFinite(num)) return '0';
    const units = UNIT_DEFS[convCat].units;
    const fromU = units.find((u) => u.id === fromUnitId) ?? units[0];
    const toU = units.find((u) => u.id === toUnitId) ?? units[1];
    return formatResult(toU.fromBase(fromU.toBase(num)));
  }, [convCat, convValue, fromUnitId, toUnitId]);

  const emiStats = useMemo(() => {
    const P = Math.max(0, Number(loanAmount) || 0);
    const annual = Math.max(0, Number(loanRate) || 0);
    const n = Math.max(1, Math.round((Number(loanYears) || 0) * 12));
    const r = annual / 12 / 100;
    if (P === 0) return { emi: 0, total: 0, interest: 0 };
    if (r === 0) return { emi: P / n, total: P, interest: 0 };
    const factor = Math.pow(1 + r, n);
    const emi = (P * r * factor) / (factor - 1);
    const total = emi * n;
    return { emi, total, interest: total - P };
  }, [loanAmount, loanRate, loanYears]);

  const discStats = useMemo(() => {
    const price = Math.max(0, Number(origPrice) || 0);
    const pct = Math.min(100, Math.max(0, Number(discPct) || 0));
    const saved = (price * pct) / 100;
    return { saved, finalPrice: price - saved };
  }, [origPrice, discPct]);

  const sciButtons: Array<{ label: string; token?: string; action?: () => void; accent?: string }> = [
    { label: 'sin', token: 'sin(' },
    { label: 'cos', token: 'cos(' },
    { label: 'tan', token: 'tan(' },
    { label: 'log', token: 'log(' },
    { label: 'ln', token: 'ln(' },
    { label: '√', token: 'sqrt(' },
    { label: 'x²', token: '^2' },
    { label: 'xʸ', token: '^' },
    { label: 'x!', token: '!' },
    { label: 'π', token: 'π' },
    { label: 'e', token: 'e' },
    { label: '(', token: '(' },
    { label: ')', token: ')' },
    { label: '1/x', action: () => setExpression((p) => (p ? `1/(${p})` : '1/(')) },
    { label: 'ANS', token: 'ANS' },
  ];

  const mainKeys: Array<{ label: string; token?: string; action?: () => void; style: string }> = [
    { label: 'AC', action: handleClear, style: 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 font-bold' },
    { label: 'DEL', action: handleBackspace, style: 'bg-slate-800 text-amber-300 hover:bg-slate-700 font-semibold' },
    { label: '%', token: '%', style: 'bg-slate-800 text-teal-300 hover:bg-slate-700 font-semibold' },
    { label: '÷', token: '÷', style: 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xl font-bold' },

    { label: '7', token: '7', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '8', token: '8', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '9', token: '9', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '×', token: '×', style: 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xl font-bold' },

    { label: '4', token: '4', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '5', token: '5', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '6', token: '6', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '−', token: '−', style: 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xl font-bold' },

    { label: '1', token: '1', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '2', token: '2', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '3', token: '3', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '+', token: '+', style: 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xl font-bold' },

    { label: '00', token: '00', style: 'bg-slate-800/90 text-slate-200 hover:bg-slate-700 font-semibold' },
    { label: '0', token: '0', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-semibold' },
    { label: '.', token: '.', style: 'bg-slate-800/90 text-white hover:bg-slate-700 font-bold text-lg' },
    { label: '=', action: handleEquals, style: 'bg-amber-500 text-slate-950 hover:bg-amber-400 text-xl font-bold shadow-lg shadow-amber-500/20' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/40">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wider text-white sm:text-3xl">
                TEKMAN CALCULATOR
              </h1>
              <p className="text-xs text-slate-400 sm:text-sm">
                {ne
                  ? 'वैज्ञानिक हिसाब, नेपालको जग्गा/तौल रूपान्तरण, ऋण EMI र छुट क्याल्कुलेटर'
                  : 'Scientific math, Nepali land & unit converter, Loan EMI & discount tools'}
              </p>
            </div>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          {[
            { id: 'scientific' as const, labelNe: 'साइन्टिफिक', labelEn: 'Scientific', Icon: Calculator },
            { id: 'converter' as const, labelNe: 'एकाइ बदल्ने', labelEn: 'Converter', Icon: ArrowLeftRight },
            { id: 'finance' as const, labelNe: 'EMI र छुट', labelEn: 'EMI & %', Icon: Percent },
          ].map(({ id, labelNe, labelEn, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.tap();
                setTab(id);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{ne ? labelNe : labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'scientific' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Calculator Console */}
          <section className="flex flex-col gap-3 rounded-3xl bg-slate-900 p-4 ring-1 ring-slate-800 shadow-2xl sm:p-5 lg:col-span-2">
            {/* Brand Plate + DEG/RAD + Memory Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setAngleMode((m) => (m === 'DEG' ? 'RAD' : 'DEG'));
                  }}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono font-bold text-teal-300 ring-1 ring-slate-700 hover:bg-slate-700"
                >
                  {angleMode}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setShowSci((s) => !s);
                  }}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 font-medium text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700"
                >
                  {showSci ? (ne ? 'साइन्टिफिक लुकाऊ' : 'Hide Sci') : ne ? 'साइन्टिफिक' : 'Show Sci'}
                </button>
                {memory !== 0 && (
                  <span className="font-mono text-[11px] font-semibold text-amber-400">
                    M: {formatResult(memory)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {[
                  { label: 'MC', fn: () => saveMemory(0) },
                  { label: 'MR', fn: () => appendToken(formatResult(memory)) },
                  { label: 'M+', fn: () => saveMemory(memory + getCurrentNumeric()) },
                  { label: 'M−', fn: () => saveMemory(memory - getCurrentNumeric()) },
                ].map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => {
                      soundFx.tap();
                      m.fn();
                    }}
                    className="rounded-md bg-slate-950/70 px-2 py-1 font-mono text-[11px] font-semibold text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800 hover:text-white"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* LCD Screen */}
            <div className="flex min-h-[112px] flex-col justify-between rounded-2xl bg-[#07111C] p-4 ring-1 ring-slate-700/80 shadow-inner">
              <div className="flex items-center justify-between text-[11px] font-mono tracking-widest text-amber-400/75">
                <span>TEKMAN SCIENTIFIC</span>
                <span>{angleMode}</span>
              </div>
              <div className="mt-2 overflow-x-auto text-right font-mono text-lg text-slate-300 whitespace-nowrap sm:text-xl">
                {expression || '0'}
              </div>
              <div className="mt-1 flex items-baseline justify-end gap-3 overflow-x-auto text-right font-mono text-3xl font-bold tabular-nums text-white sm:text-4xl">
                {livePreview ? (
                  <span className="text-lg font-medium text-teal-400/80">= {livePreview}</span>
                ) : (
                  <span>{resultText}</span>
                )}
              </div>
            </div>

            {/* Scientific Keys */}
            {showSci && (
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {sciButtons.map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => (btn.action ? btn.action() : btn.token && appendToken(btn.token))}
                    className="min-h-[42px] rounded-xl bg-slate-950/80 text-xs font-mono font-semibold text-teal-200 ring-1 ring-slate-800 transition-transform active:scale-95 hover:bg-slate-800 sm:text-sm"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            )}

            {/* Primary Keypad */}
            <div className="grid grid-cols-4 gap-2">
              {mainKeys.map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => (k.action ? k.action() : k.token && appendToken(k.token))}
                  className={`flex min-h-[54px] items-center justify-center rounded-2xl text-lg transition-transform active:scale-[0.96] sm:min-h-[58px] ${k.style}`}
                >
                  {k.label === 'DEL' ? <Delete className="h-5 w-5" /> : k.label}
                </button>
              ))}
            </div>
          </section>

          {/* Calculation History */}
          <aside className="flex flex-col gap-3 rounded-3xl bg-slate-900 p-5 ring-1 ring-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="h-4 w-4 text-amber-400" />
                <span>{ne ? 'हिसाबको इतिहास' : 'History'}</span>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    saveHistory([]);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{ne ? 'मेटाऊ' : 'Clear'}</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {ne
                  ? 'तपाईंले गरेको हिसाब यहाँ सुरक्षित हुन्छ।'
                  : 'Your calculations will be saved here.'}
              </p>
            ) : (
              <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-1">
                {history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.tap();
                      setExpression(item.result);
                      setResultText(item.result);
                    }}
                    className="flex flex-col items-end rounded-xl bg-slate-950/70 px-3 py-2.5 text-right ring-1 ring-slate-800 transition-colors hover:bg-slate-800"
                  >
                    <span className="text-[11px] font-mono text-slate-400 break-all">
                      {item.expr}
                    </span>
                    <span className="mt-0.5 font-mono text-base font-bold text-amber-300 tabular-nums">
                      = {item.result}
                    </span>
                    <span className="text-[10px] text-slate-500">{item.at}</span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : tab === 'converter' ? (
        <section className="flex flex-col gap-5 rounded-3xl bg-slate-900 p-5 ring-1 ring-slate-800 sm:p-6">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(UNIT_DEFS) as ConvertCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectConvCat(cat)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  convCat === cat
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {ne ? UNIT_DEFS[cat].titleNe : UNIT_DEFS[cat].titleEn}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-slate-400">
                {ne ? 'मान हाल्नुहोस्' : 'From Value'}
              </label>
              <input
                type="number"
                value={convValue}
                onChange={(e) => setConvValue(e.target.value)}
                className="min-h-[50px] rounded-xl bg-slate-950 px-4 font-mono text-xl font-bold text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <select
                value={fromUnitId}
                onChange={(e) => setFromUnitId(e.target.value)}
                className="min-h-[44px] rounded-xl bg-slate-800 px-3 text-sm text-white ring-1 ring-slate-700"
              >
                {UNIT_DEFS[convCat].units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.tap();
                setFromUnitId(toUnitId);
                setToUnitId(fromUnitId);
              }}
              aria-label="Swap units"
              className="flex h-11 w-11 items-center justify-center self-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30 md:mb-12"
            >
              <ArrowLeftRight className="h-5 w-5" />
            </button>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-slate-400">
                {ne ? 'नतिजा' : 'Converted Result'}
              </label>
              <div className="flex min-h-[50px] items-center rounded-xl bg-[#07111C] px-4 font-mono text-xl font-bold tabular-nums text-teal-300 ring-1 ring-slate-700">
                {convResult}
              </div>
              <select
                value={toUnitId}
                onChange={(e) => setToUnitId(e.target.value)}
                className="min-h-[44px] rounded-xl bg-slate-800 px-3 text-sm text-white ring-1 ring-slate-700"
              >
                {UNIT_DEFS[convCat].units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {convCat === 'area' && (
            <p className="text-xs text-slate-400 border-t border-slate-800 pt-3">
              {ne
                ? 'सन्दर्भ: १ रोपनी = १६ आना = ६४ पैसा = २५६ दाम = ५,४७६ वर्ग फिट · १ बिघा = २० कट्ठा = ४०० धुर = ७२,९०० वर्ग फिट।'
                : 'Reference: 1 Ropani = 16 Aana = 64 Paisa = 256 Daam = 5,476 sq ft · 1 Bigha = 20 Kattha = 400 Dhur = 72,900 sq ft.'}
            </p>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Loan EMI Calculator */}
          <section className="flex flex-col gap-4 rounded-3xl bg-slate-900 p-5 ring-1 ring-slate-800">
            <h2 className="font-display text-lg font-bold text-white">
              {ne ? 'ऋण किस्ता (EMI) क्याल्कुलेटर' : 'Loan EMI Calculator'}
            </h2>
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>{ne ? 'ऋण रकम (रु.)' : 'Loan Principal (NPR)'}</span>
                <input
                  type="number"
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-slate-950 px-3 font-mono text-base text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs text-slate-300">
                  <span>{ne ? 'वार्षिक ब्याज (%)' : 'Interest Rate (%/yr)'}</span>
                  <input
                    type="number"
                    step="0.1"
                    value={loanRate}
                    onChange={(e) => setLoanRate(e.target.value)}
                    className="min-h-[44px] rounded-xl bg-slate-950 px-3 font-mono text-base text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate-300">
                  <span>{ne ? 'अवधि (वर्ष)' : 'Tenure (Years)'}</span>
                  <input
                    type="number"
                    step="0.5"
                    value={loanYears}
                    onChange={(e) => setLoanYears(e.target.value)}
                    className="min-h-[44px] rounded-xl bg-slate-950 px-3 font-mono text-base text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </label>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 rounded-2xl bg-[#07111C] p-4 ring-1 ring-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-400">{ne ? 'मासिक किस्ता (EMI)' : 'Monthly EMI'}</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-amber-400">
                  Rs. {Math.round(emiStats.emi).toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-slate-400">{ne ? 'जम्मा ब्याज' : 'Total Interest'}</span>
                <span className="font-mono font-semibold text-rose-300 tabular-nums">
                  Rs. {Math.round(emiStats.interest).toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-slate-400">{ne ? 'कुल भुक्तानी' : 'Total Payable'}</span>
                <span className="font-mono font-semibold text-teal-300 tabular-nums">
                  Rs. {Math.round(emiStats.total).toLocaleString('en-US')}
                </span>
              </div>
            </div>
          </section>

          {/* Discount & Percentage Calculator */}
          <section className="flex flex-col gap-4 rounded-3xl bg-slate-900 p-5 ring-1 ring-slate-800">
            <h2 className="font-display text-lg font-bold text-white">
              {ne ? 'छुट र प्रतिशत क्याल्कुलेटर' : 'Discount & Savings Calculator'}
            </h2>
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>{ne ? 'अंकित मूल्य (रु.)' : 'Original Price (NPR)'}</span>
                <input
                  type="number"
                  value={origPrice}
                  onChange={(e) => setOrigPrice(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-slate-950 px-3 font-mono text-base text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                <span>{ne ? 'छुट प्रतिशत (%)' : 'Discount (%)'}</span>
                <input
                  type="number"
                  value={discPct}
                  onChange={(e) => setDiscPct(e.target.value)}
                  className="min-h-[44px] rounded-xl bg-slate-950 px-3 font-mono text-base text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
            </div>

            <div className="mt-2 grid grid-cols-1 gap-2 rounded-2xl bg-[#07111C] p-4 ring-1 ring-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-400">{ne ? 'तिर्नुपर्ने मूल्य' : 'Final Price'}</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-emerald-400">
                  Rs. {Math.round(discStats.finalPrice).toLocaleString('en-US')}
                </span>
              </div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-slate-400">{ne ? 'बचत रकम' : 'You Save'}</span>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">
                  Rs. {Math.round(discStats.saved).toLocaleString('en-US')}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      <AdsterraInlineBanner language={language} />
    </div>
  );
};
