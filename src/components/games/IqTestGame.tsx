import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Brain, CheckCircle2, Play, RotateCcw, Trophy, Users, Volume2, VolumeX, XCircle } from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx } from '../../utils/sound';

interface IqTestGameProps {
  bestIq: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (iqScore: number, xp: number, labelNe: string, labelEn: string) => void;
}

interface BilingualQuestion {
  id: number;
  categoryEn: string;
  categoryNe: string;
  promptEn: string;
  promptNe: string;
  optionsEn: string[];
  optionsNe: string[];
  correct: number;
  explanationEn: string;
  explanationNe: string;
}

const QUESTION_BANK: BilingualQuestion[] = [
  {
    id: 1,
    categoryEn: 'Number Sequence',
    categoryNe: 'संख्या क्रम',
    promptEn: 'What number comes next?  2, 6, 12, 20, 30, ?',
    promptNe: 'अर्को संख्या कुन आउँछ?  २, ६, १२, २०, ३०, ?',
    optionsEn: ['38', '40', '42', '44'],
    optionsNe: ['३८', '४०', '४२', '४४'],
    correct: 2,
    explanationEn: 'The gaps grow by +2 each step: +4, +6, +8, +10, so +12 gives 42.',
    explanationNe: 'हरेक पटक अन्तर २ ले बढेको छ: +४, +६, +८, +१०, अब +१२ गर्दा ४२ हुन्छ।',
  },
  {
    id: 2,
    categoryEn: 'Odd One Out',
    categoryNe: 'फरक छान्नुहोस्',
    promptEn: 'Which word does not belong with the others?',
    promptNe: 'तलकामध्ये कुन शब्द अरूभन्दा फरक छ?',
    optionsEn: ['Triangle', 'Square', 'Circle', 'Cube'],
    optionsNe: ['त्रिभुज', 'वर्ग', 'वृत्त', 'घन (Cube)'],
    correct: 3,
    explanationEn: 'Cube is a 3D solid, while Triangle, Square, and Circle are 2D shapes.',
    explanationNe: 'घन ३D ठोस वस्तु हो, जबकि त्रिभुज, वर्ग र वृत्त २D आकृति हुन्।',
  },
  {
    id: 3,
    categoryEn: 'Logic',
    categoryNe: 'तर्क शक्ति',
    promptEn: 'If 5 machines make 5 items in 5 minutes, how long do 100 machines take to make 100 items?',
    promptNe: '५ वटा मेसिनले ५ मिनेटमा ५ वटा सामान बनाउँछन् भने १०० मेसिनले १०० सामान बनाउन कति मिनेट लाग्छ?',
    optionsEn: ['5 minutes', '20 minutes', '50 minutes', '100 minutes'],
    optionsNe: ['५ मिनेट', '२० मिनेट', '५० मिनेट', '१०० मिनेट'],
    correct: 0,
    explanationEn: 'Each machine makes 1 item in 5 minutes, so 100 machines still take 5 minutes.',
    explanationNe: 'हरेक मेसिनले १ सामान ५ मिनेटमा बनाउँछ, त्यसैले १०० मेसिनलाई पनि ५ मिनेट नै लाग्छ।',
  },
  {
    id: 4,
    categoryEn: 'Number Sequence',
    categoryNe: 'संख्या क्रम',
    promptEn: 'Find the missing value:  3, 9, 27, 81, ?',
    promptNe: 'छुटेको संख्या पत्ता लगाउनुहोस्:  ३, ९, २७, ८१, ?',
    optionsEn: ['162', '216', '243', '324'],
    optionsNe: ['१६२', '२१६', '२४३', '३२४'],
    correct: 2,
    explanationEn: 'Each number multiplies by 3: 81 × 3 = 243.',
    explanationNe: 'प्रत्येक संख्यालाई ३ ले गुणन गरिएको छ: ८१ × ३ = २४३।',
  },
  {
    id: 5,
    categoryEn: 'Analogy',
    categoryNe: 'सम्बन्ध तर्क',
    promptEn: 'Book is to Reading as Fork is to …',
    promptNe: 'किताब : पढ्नु :: काँटा (Fork) : …',
    optionsEn: ['Drawing', 'Writing', 'Eating', 'Stirring'],
    optionsNe: ['चित्र कोर्नु', 'लेख्नु', 'खानु', 'घोल्नु'],
    correct: 2,
    explanationEn: 'A book is used for reading, just as a fork is used for eating.',
    explanationNe: 'जसरी किताब पढ्न प्रयोग हुन्छ, त्यसैगरी काँटा खान प्रयोग हुन्छ।',
  },
  {
    id: 6,
    categoryEn: 'Pattern Math',
    categoryNe: 'अक्षर गणित',
    promptEn: 'If A = 1, B = 2, C = 3, what is the sum of CAT?',
    promptNe: 'यदि A = १, B = २, C = ३ हो भने CAT को जोड कति हुन्छ?',
    optionsEn: ['20', '22', '24', '26'],
    optionsNe: ['२०', '२२', '२४', '२६'],
    correct: 2,
    explanationEn: 'C (3) + A (1) + T (20) = 24.',
    explanationNe: 'C (३) + A (१) + T (२०) = २४।',
  },
  {
    id: 7,
    categoryEn: 'Quick Math',
    categoryNe: 'छिटो गणित',
    promptEn: 'A bat and ball cost 110 total. The bat costs 100 more than the ball. What is the ball price?',
    promptNe: 'ब्याट र बलको जम्मा मूल्य ११० छ। ब्याट बलभन्दा १०० ले महँगो छ भने बलको मूल्य कति हो?',
    optionsEn: ['5', '10', '15', '20'],
    optionsNe: ['५', '१०', '१५', '२०'],
    correct: 0,
    explanationEn: 'Ball = 5 and Bat = 105 (100 more than 5), totaling 110.',
    explanationNe: 'बल = ५ र ब्याट = १०५ (बलभन्दा १०० बढी), जम्मा ११०।',
  },
  {
    id: 8,
    categoryEn: 'Number Sequence',
    categoryNe: 'फिबोनाची क्रम',
    promptEn: 'What comes next?  1, 1, 2, 3, 5, 8, 13, ?',
    promptNe: 'अर्को संख्या कुन हो?  १, १, २, ३, ५, ८, १३, ?',
    optionsEn: ['18', '20', '21', '26'],
    optionsNe: ['१८', '२०', '२१', '२६'],
    correct: 2,
    explanationEn: 'Fibonacci: each number equals the sum of the previous two (8 + 13 = 21).',
    explanationNe: 'अघिल्ला दुई संख्याको जोड अर्को संख्या हुन्छ (८ + १३ = २१)।',
  },
  {
    id: 9,
    categoryEn: 'Geometry',
    categoryNe: 'ज्यामिति तर्क',
    promptEn: 'How many total sides do 3 hexagons and 2 pentagons have together?',
    promptNe: '३ वटा षट्भुज (Hexagon) र २ वटा पञ्चभुज (Pentagon) मा जम्मा कतिवटा भुजा हुन्छन्?',
    optionsEn: ['24', '26', '28', '30'],
    optionsNe: ['२४', '२६', '२८', '३०'],
    correct: 2,
    explanationEn: '3 × 6 (18) + 2 × 5 (10) = 28 sides.',
    explanationNe: '३ × ६ (१८) + २ × ५ (१०) = २८ भुजा।',
  },
  {
    id: 10,
    categoryEn: 'Calendar Logic',
    categoryNe: 'बार र समय',
    promptEn: 'If yesterday was Wednesday, what day is 2 days after tomorrow?',
    promptNe: 'हिजो बुधबार थियो भने भोलिपछि २ दिनपछिको बार कुन हुन्छ?',
    optionsEn: ['Saturday', 'Sunday', 'Monday', 'Tuesday'],
    optionsNe: ['शनिबार', 'आइतबार', 'सोमबार', 'मंगलबार'],
    correct: 1,
    explanationEn: 'Yesterday Wed → Today Thu → Tomorrow Fri → +2 days = Sunday.',
    explanationNe: 'हिजो बुध → आज बिही → भोलि शुक्र → २ दिनपछि आइतबार।',
  },
  {
    id: 11,
    categoryEn: 'Race Logic',
    categoryNe: 'तर्क पहेली',
    promptEn: 'You pass the runner in 2nd place during a race. What place are you in now?',
    promptNe: 'दौडमा तपाईंले दोस्रो स्थानको मान्छेलाई उछिन्नुभयो भने अब तपाईं कति औं स्थानमा हुनुहुन्छ?',
    optionsEn: ['1st place', '2nd place', '3rd place', '4th place'],
    optionsNe: ['पहिलो स्थान', 'दोस्रो स्थान', 'तेस्रो स्थान', 'चौथो स्थान'],
    correct: 1,
    explanationEn: 'Overtaking 2nd place puts you in 2nd place!',
    explanationNe: 'दोस्रो स्थानको मान्छेलाई उछिन्दा तपाईं दोस्रो स्थानमै पुग्नुहुन्छ।',
  },
  {
    id: 12,
    categoryEn: 'Direction Logic',
    categoryNe: 'दिशा ज्ञान',
    promptEn: 'Facing North, turn 90° right, then 180° left. Which direction do you face?',
    promptNe: 'उत्तरतिर फर्केर ९०° दायाँ घुम्नुहोस् र फेरि १८०° बायाँ घुम्नुहोस्। अब कुन दिशातर्फ फर्किनुभएको छ?',
    optionsEn: ['North', 'East', 'South', 'West'],
    optionsNe: ['उत्तर', 'पूर्व', 'दक्षिण', 'पश्चिम'],
    correct: 3,
    explanationEn: 'North → 90° right = East → 180° left = West.',
    explanationNe: 'उत्तर → ९०° दायाँ = पूर्व → १८०° बायाँ = पश्चिम।',
  },
];

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const TIME_PER_Q = 22;

export const IqTestGame: React.FC<IqTestGameProps> = ({
  bestIq,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const [iqLang, setIqLang] = useState<'both' | 'en' | 'ne'>('both');
  const [playerCount, setPlayerCount] = useState<1 | 2 | 3 | 4>(1);
  const [stage, setStage] = useState<'title' | 'playing' | 'result'>('title');
  const [questions, setQuestions] = useState<BilingualQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [scores, setScores] = useState<number[]>([0]);
  const [selected, setSelected] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(TIME_PER_Q);
  const reportedRef = useRef(false);

  const showEn = iqLang === 'both' || iqLang === 'en';
  const showNe = iqLang === 'both' || iqLang === 'ne';
  const currentPlayer = playerCount === 1 ? 0 : qIndex % playerCount;
  const totalQ = playerCount === 1 ? 12 : playerCount * 3; // 6 for 2P, 9 for 3P, 12 for 4P
  const currentQ = questions[qIndex];

  const startTest = useCallback(() => {
    const pool = shuffle(QUESTION_BANK).slice(0, totalQ);
    setQuestions(pool);
    setQIndex(0);
    setScores(Array(playerCount).fill(0));
    setSelected(null);
    setTimeLeft(TIME_PER_Q);
    reportedRef.current = false;
    setStage('playing');
    soundFx.tap();
  }, [playerCount, totalQ]);

  const finishTest = useCallback(
    (finalScores: number[]) => {
      setStage('result');
      const maxCorrect = Math.max(...finalScores);
      if (playerCount === 1) {
        const iq = 78 + finalScores[0] * 5;
        if (finalScores[0] >= 6) soundFx.hurray();
        else soundFx.sadCry();
        if (!reportedRef.current) {
          reportedRef.current = true;
          onFinish(
            iq,
            25 + finalScores[0] * 5,
            `${formatNum(finalScores[0], 'ne')}/${formatNum(totalQ, 'ne')} सही · IQ ${formatNum(iq, 'ne')}`,
            `${finalScores[0]}/${totalQ} correct · IQ ${iq}`,
          );
        }
      } else {
        const p1Won = finalScores[0] >= maxCorrect && maxCorrect > 0;
        if (maxCorrect > 0) soundFx.hurray();
        else soundFx.sadCry();
        if (!reportedRef.current) {
          reportedRef.current = true;
          onFinish(
            85 + maxCorrect * 10,
            p1Won ? 65 : 30,
            `${playerCount} साथीबीच IQ खेल`,
            `${playerCount}-Player IQ Match`,
          );
        }
      }
    },
    [playerCount, totalQ, onFinish],
  );

  useEffect(() => {
    if (stage !== 'playing' || selected !== null) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          soundFx.move();
          setSelected(-1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [stage, selected]);

  const handleChoose = (optIdx: number) => {
    if (selected !== null || !currentQ) return;
    setSelected(optIdx);
    if (optIdx === currentQ.correct) {
      setScores((prev) => prev.map((s, i) => (i === currentPlayer ? s + 1 : s)));
      soundFx.coin();
    } else {
      soundFx.move();
    }
  };

  const handleNext = () => {
    if (qIndex + 1 >= totalQ) {
      finishTest(scores);
    } else {
      setQIndex((i) => i + 1);
      setSelected(null);
      setTimeLeft(TIME_PER_Q);
    }
  };

  const topScore = Math.max(...scores, 0);
  const winners = scores
    .map((s, i) => (s === topScore ? `Player ${i + 1}` : null))
    .filter(Boolean) as string[];
  const soloIq = 78 + (scores[0] ?? 0) * 5;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-12 pt-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800/90 px-3.5 text-sm font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{language === 'ne' ? 'फर्कनुहोस्' : 'Back'}</span>
        </button>

        {/* Language Toggle inside IQ Test */}
        <div className="flex items-center gap-0.5 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800 text-xs">
          {([
            { id: 'both', label: 'EN + ने' },
            { id: 'en', label: 'EN' },
            { id: 'ne', label: 'नेपाली' },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setIqLang(opt.id)}
              className={`min-h-[32px] rounded-lg px-2.5 font-medium whitespace-nowrap ${
                iqLang === opt.id ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {stage === 'title' && (
        <div className="flex flex-col items-center rounded-3xl bg-slate-900 p-7 text-center ring-1 ring-slate-800">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30">
            <Brain className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
            {showEn ? 'IQ Test' : 'आइक्यु टेस्ट'}
            {iqLang === 'both' ? ' · आइक्यु टेस्ट' : ''}
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
            {showEn && 'Play solo or challenge 2–4 friends in turns! '}
            {showNe && 'एक्लै वा २–४ जना साथीहरूसँग पालैपालो IQ खेल खेल्नुहोस्!'}
          </p>

          {/* Player Count Selector */}
          <div className="mt-5 flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="h-3.5 w-3.5" />
              <span>Players / खेलाडी संख्या</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([1, 2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setPlayerCount(cnt)}
                  className={`min-h-[42px] rounded-xl px-4 text-xs font-semibold transition-colors ${
                    playerCount === cnt
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {cnt === 1 ? '1P Solo' : `${cnt}P`}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 text-xs text-slate-400 tabular-nums">
            Best IQ: {bestIq || '--'} · {playerCount === 1 ? '12 questions' : `${playerCount * 3} questions (3 each)`}
          </div>

          <button
            type="button"
            onClick={startTest}
            className="mt-6 inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{iqLang === 'ne' ? 'खेल सुरु गर्नुहोस्' : 'Start Test'}</span>
          </button>
        </div>
      )}

      {stage === 'playing' && currentQ && (
        <div className="flex flex-col gap-4 rounded-3xl bg-slate-900 p-5 ring-1 ring-slate-800 sm:p-6">
          {/* Scoreboard for 2-4 Friends */}
          {playerCount > 1 && (
            <div className={`grid gap-2 text-center text-xs tabular-nums ${playerCount === 2 ? 'grid-cols-2' : playerCount === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>
              {scores.map((sc, i) => (
                <div
                  key={i}
                  className={`rounded-xl py-2 px-1 ring-1 ${
                    currentPlayer === i
                      ? 'bg-amber-500/20 text-amber-300 ring-amber-400 font-bold'
                      : 'bg-slate-950/60 text-slate-400 ring-slate-800'
                  }`}
                >
                  <div>Player {i + 1}</div>
                  <div className="font-mono text-sm text-white">{sc}</div>
                </div>
              ))}
            </div>
          )}

          {/* Turn & Timer */}
          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>
              {playerCount > 1 ? `Player ${currentPlayer + 1} Turn · ` : ''}
              Q{qIndex + 1}/{totalQ}
            </span>
            <span className={`font-mono font-bold ${timeLeft <= 6 ? 'text-rose-400' : 'text-amber-400'}`}>
              {timeLeft}s
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${((qIndex + 1) / totalQ) * 100}%` }}
            />
          </div>

          {/* Bilingual Prompt */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-teal-400">
              {showEn && currentQ.categoryEn}
              {iqLang === 'both' ? ' · ' : ''}
              {showNe && currentQ.categoryNe}
            </div>
            {showEn && (
              <h3 className="font-display text-lg font-semibold leading-snug text-white sm:text-xl">
                {currentQ.promptEn}
              </h3>
            )}
            {showNe && (
              <p className={`${showEn ? 'text-sm text-slate-200' : 'text-lg font-semibold text-white'} leading-relaxed`}>
                {currentQ.promptNe}
              </p>
            )}
          </div>

          {/* Options */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {currentQ.optionsEn.map((optEn, oi) => {
              const optNe = currentQ.optionsNe[oi];
              const isPicked = selected === oi;
              const isCorrect = oi === currentQ.correct;
              let style = 'bg-slate-950/70 text-slate-100 ring-slate-700 hover:bg-slate-800';
              if (selected !== null) {
                if (isCorrect) style = 'bg-teal-500/20 text-teal-200 ring-teal-400';
                else if (isPicked) style = 'bg-rose-500/20 text-rose-200 ring-rose-400';
                else style = 'bg-slate-950/40 text-slate-500 ring-slate-800';
              }
              return (
                <button
                  key={oi}
                  type="button"
                  onClick={() => handleChoose(oi)}
                  disabled={selected !== null}
                  className={`flex min-h-[54px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-left text-sm font-medium ring-1 transition-colors ${style}`}
                >
                  <div>
                    {showEn && <div>{optEn}</div>}
                    {showNe && (
                      <div className={showEn ? 'text-xs opacity-80' : ''}>{optNe}</div>
                    )}
                  </div>
                  {selected !== null && isCorrect && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
                  )}
                  {selected !== null && isPicked && !isCorrect && (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Explanation & Next */}
          {selected !== null && (
            <div className="flex flex-col gap-2.5 rounded-2xl bg-slate-950/80 p-4 ring-1 ring-slate-800">
              <div
                className={`text-xs font-semibold ${
                  selected === currentQ.correct ? 'text-teal-400' : 'text-rose-400'
                }`}
              >
                {selected === currentQ.correct
                  ? 'Correct! / सही उत्तर!'
                  : selected === -1
                    ? 'Time up! / समय सकियो!'
                    : 'Wrong! / गलत उत्तर!'}
              </div>
              {showEn && <p className="text-xs text-slate-300">{currentQ.explanationEn}</p>}
              {showNe && <p className="text-xs text-slate-200">{currentQ.explanationNe}</p>}
              <button
                type="button"
                onClick={handleNext}
                className="mt-1 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                {qIndex + 1 >= totalQ ? 'See Results / नतिजा हेर्नुहोस्' : 'Next / अर्को प्रश्न'}
              </button>
            </div>
          )}
        </div>
      )}

      {stage === 'result' && (
        <div className="flex flex-col items-center rounded-3xl bg-slate-900 p-7 text-center ring-1 ring-slate-800">
          <Trophy className="h-10 w-10 text-amber-400" />
          {playerCount === 1 ? (
            <>
              <div className="mt-3 text-xs font-medium text-teal-400">
                {soloIq >= 120
                  ? 'Sharp Mind! / तीक्ष्ण बुद्धि!'
                  : soloIq >= 100
                    ? 'Great Job! / राम्रो स्कोर!'
                    : 'Keep Practicing! / अभ्यास जारी राख्नुहोस्!'}
              </div>
              <div className="mt-1 font-mono text-5xl font-bold tabular-nums text-amber-400">
                {soloIq}
              </div>
              <div className="mt-1 text-sm text-slate-200">
                {scores[0]}/{totalQ} correct · {formatNum(scores[0], 'ne')}/{formatNum(totalQ, 'ne')} सही
              </div>
            </>
          ) : (
            <>
              <div className="mt-3 text-sm font-semibold text-amber-300">
                Hurray! Winner: {winners.join(' & ')}
              </div>
              <div className="mt-4 grid w-full max-w-sm gap-2">
                {scores.map((sc, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm ring-1 ${
                      sc === topScore
                        ? 'bg-amber-500/15 text-amber-200 ring-amber-400/60 font-bold'
                        : 'bg-slate-950/60 text-slate-300 ring-slate-800'
                    }`}
                  >
                    <span>Player {i + 1}</span>
                    <span className="font-mono tabular-nums">{sc}/3 pts</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={startTest}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again / पुनः खेल्नुहोस्</span>
          </button>
        </div>
      )}
    </div>
  );
};
