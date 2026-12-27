import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type { Language, PlayerStats } from '../types/game';
import {
  AD_FIXED_EVENTS,
  AD_MONTHS_EN,
  AD_MONTHS_NE,
  adToBs,
  BS_FIXED_EVENTS,
  BS_MONTHS_EN,
  BS_MONTHS_NE,
  BS_SUPPORTED_MAX,
  BS_SUPPORTED_MIN,
  bsToAd,
  getBsMonthDays,
  toDateKey,
  toDevanagariDigits,
  WEEKDAYS_EN,
  WEEKDAYS_FULL_EN,
  WEEKDAYS_FULL_NE,
  WEEKDAYS_NE,
} from '../utils/nepaliDate';
import { AdsterraInlineBanner } from './AdsterraAds';

interface CalendarViewProps {
  stats: PlayerStats;
  language: Language;
}

interface CalendarNote {
  id: string;
  dateKey: string; // AD YYYY-MM-DD
  text: string;
}

type CalendarMode = 'both' | 'bs' | 'ad';

const NOTES_STORAGE_KEY = 'kheladi_calendar_notes_v1';

function loadNotes(): CalendarNote[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CalendarView: React.FC<CalendarViewProps> = ({ stats, language }) => {
  const ne = language === 'ne';
  const today = new Date();
  const todayKey = toDateKey(today);
  const todayBs = adToBs(today);

  const [mode, setMode] = useState<CalendarMode>('both');

  // English (AD) calendar viewport
  const [adYear, setAdYear] = useState(today.getFullYear());
  const [adMonth, setAdMonth] = useState(today.getMonth());

  // Nepali (BS) calendar viewport
  const [bsYear, setBsYear] = useState(todayBs.year);
  const [bsMonth, setBsMonth] = useState(todayBs.month); // 1..12

  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [notes, setNotes] = useState<CalendarNote[]>(() => loadNotes());
  const [noteInput, setNoteInput] = useState('');

  const saveNotes = (next: CalendarNote[]) => {
    setNotes(next);
    try {
      window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const playedDateSet = useMemo(() => {
    const s = new Set<string>();
    for (const r of stats.recentScores) {
      const d = new Date(r.date);
      if (!Number.isNaN(d.getTime())) s.add(toDateKey(d));
    }
    if (stats.lastPlayedDate) s.add(stats.lastPlayedDate);
    return s;
  }, [stats.recentScores, stats.lastPlayedDate]);

  // Build Nepali (BS) month grid
  const bsCells = useMemo(() => {
    const firstAd = bsToAd(bsYear, bsMonth, 1);
    const startWeekday = firstAd.getDay();
    const totalDays = getBsMonthDays(bsYear, bsMonth);
    const cells: Array<{
      bsDay: number | null;
      adDate: Date | null;
      key: string | null;
      holiday: boolean;
      eventText?: string;
    }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ bsDay: null, adDate: null, key: null, holiday: false });
    }
    for (let d = 1; d <= totalDays; d++) {
      const adDate = bsToAd(bsYear, bsMonth, d);
      const key = toDateKey(adDate);
      const bsMmDd = `${String(bsMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const adMmDd = key.slice(5);
      const bsEv = BS_FIXED_EVENTS[bsMmDd];
      const adEv = AD_FIXED_EVENTS[adMmDd];
      cells.push({
        bsDay: d,
        adDate,
        key,
        holiday: Boolean(bsEv?.holiday || adEv?.holiday),
        eventText: bsEv ? (ne ? bsEv.ne : bsEv.en) : adEv ? (ne ? adEv.ne : adEv.en) : undefined,
      });
    }
    return cells;
  }, [bsYear, bsMonth, ne]);

  // Build English (AD) month grid
  const adCells = useMemo(() => {
    const firstDay = new Date(adYear, adMonth, 1).getDay();
    const daysInMonth = new Date(adYear, adMonth + 1, 0).getDate();
    const cells: Array<{
      adDay: number | null;
      bsDay: number | null;
      bsMonth: number | null;
      key: string | null;
      holiday: boolean;
    }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ adDay: null, bsDay: null, bsMonth: null, key: null, holiday: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const adDate = new Date(adYear, adMonth, d);
      const key = toDateKey(adDate);
      const bs = adToBs(adDate);
      const bsMmDd = `${String(bs.month).padStart(2, '0')}-${String(bs.day).padStart(2, '0')}`;
      const adMmDd = key.slice(5);
      cells.push({
        adDay: d,
        bsDay: bs.day,
        bsMonth: bs.month,
        key,
        holiday: Boolean(BS_FIXED_EVENTS[bsMmDd]?.holiday || AD_FIXED_EVENTS[adMmDd]?.holiday),
      });
    }
    return cells;
  }, [adYear, adMonth]);

  // Selected date full details (both BS & AD!)
  const selectedAdDate = useMemo(() => {
    const [y, m, d] = selectedKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedKey]);

  const selectedBs = useMemo(() => adToBs(selectedAdDate), [selectedAdDate]);
  const selectedBsMmDd = `${String(selectedBs.month).padStart(2, '0')}-${String(selectedBs.day).padStart(2, '0')}`;
  const selectedAdMmDd = selectedKey.slice(5);
  const bsEvent = BS_FIXED_EVENTS[selectedBsMmDd];
  const adEvent = AD_FIXED_EVENTS[selectedAdMmDd];
  const dayNotes = notes.filter((n) => n.dateKey === selectedKey);

  // Sync both calendars when clicking any cell
  const handleSelectDateKey = (key: string) => {
    setSelectedKey(key);
    const [y, m, d] = key.split('-').map(Number);
    const clicked = new Date(y, (m || 1) - 1, d || 1);
    setAdYear(clicked.getFullYear());
    setAdMonth(clicked.getMonth());
    const bs = adToBs(clicked);
    if (bs.year >= BS_SUPPORTED_MIN && bs.year <= BS_SUPPORTED_MAX) {
      setBsYear(bs.year);
      setBsMonth(bs.month);
    }
  };

  const handleBsPrev = () => {
    if (bsMonth === 1) {
      if (bsYear > BS_SUPPORTED_MIN) {
        setBsYear((y) => y - 1);
        setBsMonth(12);
      }
    } else {
      setBsMonth((m) => m - 1);
    }
  };

  const handleBsNext = () => {
    if (bsMonth === 12) {
      if (bsYear < BS_SUPPORTED_MAX) {
        setBsYear((y) => y + 1);
        setBsMonth(1);
      }
    } else {
      setBsMonth((m) => m + 1);
    }
  };

  const handleAdPrev = () => {
    if (adMonth === 0) {
      setAdMonth(11);
      setAdYear((y) => y - 1);
    } else {
      setAdMonth((m) => m - 1);
    }
  };

  const handleAdNext = () => {
    if (adMonth === 11) {
      setAdMonth(0);
      setAdYear((y) => y + 1);
    } else {
      setAdMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    setAdYear(today.getFullYear());
    setAdMonth(today.getMonth());
    setBsYear(todayBs.year);
    setBsMonth(todayBs.month);
    setSelectedKey(todayKey);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    const next: CalendarNote[] = [
      { id: `${Date.now()}`, dateKey: selectedKey, text: trimmed },
      ...notes,
    ];
    saveNotes(next);
    setNoteInput('');
  };

  const handleDeleteNote = (id: string) => {
    saveNotes(notes.filter((n) => n.id !== id));
  };

  // Nepali BS range subtitle for AD header & vice versa
  const bsStartAd = bsToAd(bsYear, bsMonth, 1);
  const bsEndAd = bsToAd(bsYear, bsMonth, getBsMonthDays(bsYear, bsMonth));
  const adRangeLabel = `${AD_MONTHS_EN[bsStartAd.getMonth()].slice(0, 3)} / ${AD_MONTHS_EN[
    bsEndAd.getMonth()
  ].slice(0, 3)} ${bsEndAd.getFullYear()}`;

  const adStartBs = adToBs(new Date(adYear, adMonth, 1));
  const adEndBs = adToBs(new Date(adYear, adMonth + 1, 0));
  const bsRangeLabel = `${BS_MONTHS_NE[adStartBs.month - 1]} / ${BS_MONTHS_NE[adEndBs.month - 1]} ${toDevanagariDigits(adEndBs.year)}`;

  const showBothGrid = mode === 'both';

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {ne ? 'नेपाली र अंग्रेजी क्यालेन्डर' : 'Nepali & English Calendar'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ne
              ? `आज: ${BS_MONTHS_NE[todayBs.month - 1]} ${toDevanagariDigits(todayBs.day)}, ${toDevanagariDigits(todayBs.year)} बि.सं. · ${AD_MONTHS_EN[today.getMonth()]} ${today.getDate()}, ${today.getFullYear()} AD`
              : `Today: ${BS_MONTHS_EN[todayBs.month - 1]} ${todayBs.day}, ${todayBs.year} BS · ${AD_MONTHS_EN[today.getMonth()]} ${today.getDate()}, ${today.getFullYear()} AD`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
            {[
              { id: 'both' as const, labelNe: 'दुवै', labelEn: 'Both' },
              { id: 'bs' as const, labelNe: 'नेपाली (BS)', labelEn: 'Nepali (BS)' },
              { id: 'ad' as const, labelNe: 'अंग्रेजी (AD)', labelEn: 'English (AD)' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`min-h-[36px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === t.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {ne ? t.labelNe : t.labelEn}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToday}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
          >
            <CalendarIcon className="h-3.5 w-3.5 text-amber-400" />
            <span>{ne ? 'आज' : 'Today'}</span>
          </button>
        </div>
      </div>

      {/* Calendars Container */}
      <div className={`grid grid-cols-1 gap-6 ${showBothGrid ? 'lg:grid-cols-2' : ''}`}>
        {/* NEPALI (Bikram Sambat / BS) CALENDAR */}
        {(mode === 'bs' || mode === 'both') && (
          <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800 sm:p-5">
            <div className="flex items-center justify-between gap-3 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  {BS_MONTHS_NE[bsMonth - 1]} {toDevanagariDigits(bsYear)}{' '}
                  <span className="text-sm font-medium text-amber-400">
                    ({BS_MONTHS_EN[bsMonth - 1]} BS)
                  </span>
                </h2>
                <div className="text-xs text-slate-400">{adRangeLabel} AD</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleBsPrev}
                  disabled={bsYear === BS_SUPPORTED_MIN && bsMonth === 1}
                  aria-label="Previous Nepali month"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleBsNext}
                  disabled={bsYear === BS_SUPPORTED_MAX && bsMonth === 12}
                  aria-label="Next Nepali month"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[11px] font-semibold text-slate-400">
              {WEEKDAYS_NE.map((wd, i) => (
                <div key={wd} className={i === 6 ? 'text-rose-400' : ''}>
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {bsCells.map((cell, idx) => {
                if (!cell.bsDay || !cell.key || !cell.adDate) {
                  return <div key={`bs-empty-${idx}`} className="h-12 sm:h-14" />;
                }
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedKey;
                const played = playedDateSet.has(cell.key);
                const hasNote = notes.some((n) => n.dateKey === cell.key);
                const isSat = idx % 7 === 6;

                return (
                  <button
                    key={`bs-${cell.key}`}
                    type="button"
                    onClick={() => handleSelectDateKey(cell.key!)}
                    className={`relative flex h-12 flex-col items-center justify-center rounded-xl transition-colors sm:h-14 ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : isToday
                          ? 'bg-slate-800 text-amber-300 ring-1 ring-amber-400/70'
                          : cell.holiday || isSat
                            ? 'text-rose-300 hover:bg-slate-800'
                            : 'text-slate-100 hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-sm font-bold leading-none sm:text-base">
                      {toDevanagariDigits(cell.bsDay)}
                    </span>
                    <span
                      className={`mt-0.5 font-mono text-[10px] leading-none ${
                        isSelected ? 'text-slate-900/75' : 'text-slate-400'
                      }`}
                    >
                      {cell.adDate.getDate()}
                    </span>
                    {(played || hasNote) && (
                      <span className="absolute bottom-1 flex items-center gap-0.5">
                        {played && (
                          <span
                            className={`h-1 w-1 rounded-full ${
                              isSelected ? 'bg-slate-950' : 'bg-teal-400'
                            }`}
                          />
                        )}
                        {hasNote && (
                          <span
                            className={`h-1 w-1 rounded-full ${
                              isSelected ? 'bg-slate-950' : 'bg-amber-400'
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ENGLISH (Gregorian / AD) CALENDAR */}
        {(mode === 'ad' || mode === 'both') && (
          <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800 sm:p-5">
            <div className="flex items-center justify-between gap-3 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  {AD_MONTHS_EN[adMonth]} {adYear}{' '}
                  <span className="text-sm font-medium text-teal-400">
                    ({ne ? AD_MONTHS_NE[adMonth] : 'AD'})
                  </span>
                </h2>
                <div className="text-xs text-slate-400">{bsRangeLabel} बि.सं.</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAdPrev}
                  aria-label="Previous English month"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleAdNext}
                  aria-label="Next English month"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[11px] font-semibold text-slate-400">
              {WEEKDAYS_EN.map((wd, i) => (
                <div key={wd} className={i === 6 ? 'text-rose-400' : ''}>
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {adCells.map((cell, idx) => {
                if (!cell.adDay || !cell.key || !cell.bsDay) {
                  return <div key={`ad-empty-${idx}`} className="h-12 sm:h-14" />;
                }
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedKey;
                const played = playedDateSet.has(cell.key);
                const hasNote = notes.some((n) => n.dateKey === cell.key);
                const isSat = idx % 7 === 6;

                return (
                  <button
                    key={`ad-${cell.key}`}
                    type="button"
                    onClick={() => handleSelectDateKey(cell.key!)}
                    className={`relative flex h-12 flex-col items-center justify-center rounded-xl transition-colors sm:h-14 ${
                      isSelected
                        ? 'bg-teal-400 text-slate-950 font-bold'
                        : isToday
                          ? 'bg-slate-800 text-teal-300 ring-1 ring-teal-400/70'
                          : cell.holiday || isSat
                            ? 'text-rose-300 hover:bg-slate-800'
                            : 'text-slate-100 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono text-sm font-bold leading-none tabular-nums sm:text-base">
                      {cell.adDay}
                    </span>
                    <span
                      className={`mt-0.5 text-[10px] leading-none ${
                        isSelected ? 'text-slate-900/75' : 'text-amber-400/80'
                      }`}
                    >
                      {toDevanagariDigits(cell.bsDay)}
                    </span>
                    {(played || hasNote) && (
                      <span className="absolute bottom-1 flex items-center gap-0.5">
                        {played && (
                          <span
                            className={`h-1 w-1 rounded-full ${
                              isSelected ? 'bg-slate-950' : 'bg-teal-400'
                            }`}
                          />
                        )}
                        {hasNote && (
                          <span
                            className={`h-1 w-1 rounded-full ${
                              isSelected ? 'bg-slate-950' : 'bg-amber-400'
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <AdsterraInlineBanner language={language} />

      {/* Legend + Selected Date Details & Notes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="flex flex-col gap-3 rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800">
          <div className="text-xs font-medium text-slate-400">
            {ne ? 'छानिएको मिति (दुवै पात्रो)' : 'Selected Date (BS & AD)'}
          </div>
          <div className="font-display text-xl font-bold text-amber-300">
            {BS_MONTHS_NE[selectedBs.month - 1]} {toDevanagariDigits(selectedBs.day)},{' '}
            {toDevanagariDigits(selectedBs.year)} बि.सं.
          </div>
          <div className="font-mono text-base font-semibold text-teal-300 tabular-nums">
            {AD_MONTHS_EN[selectedAdDate.getMonth()]} {selectedAdDate.getDate()},{' '}
            {selectedAdDate.getFullYear()} AD
          </div>
          <div className="text-xs text-slate-300">
            {WEEKDAYS_FULL_NE[selectedAdDate.getDay()]} · {WEEKDAYS_FULL_EN[selectedAdDate.getDay()]}
          </div>

          {(bsEvent || adEvent) && (
            <div className="mt-1 space-y-1 border-t border-slate-800 pt-2.5 text-xs font-semibold text-rose-300">
              {bsEvent && <div>• {ne ? bsEvent.ne : `${bsEvent.en} (${bsEvent.ne})`}</div>}
              {adEvent && <div>• {ne ? adEvent.ne : `${adEvent.en} (${adEvent.ne})`}</div>}
            </div>
          )}

          {playedDateSet.has(selectedKey) && (
            <div className="text-xs font-medium text-teal-400">
              {ne ? 'यो दिन खेल खेलिएको छ।' : 'Active play day recorded.'}
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal-400" />
              {ne ? 'खेल खेलिएको' : 'Played'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {ne ? 'नोट राखिएको' : 'Note'}
            </span>
            <span className="text-rose-300">{ne ? 'शनिबार / बिदा' : 'Sat / Holiday'}</span>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800 lg:col-span-2">
          <form onSubmit={handleAddNote} className="flex flex-col gap-2">
            <label htmlFor="calendar-note" className="text-sm font-semibold text-white">
              {ne ? 'नोट वा सम्झना राख्नुहोस्' : 'Add Note or Reminder'}
            </label>
            <div className="flex gap-2">
              <input
                id="calendar-note"
                type="text"
                maxLength={80}
                placeholder={
                  ne ? 'जस्तै: साथीहरूसँग लुडो खेल्ने दिन' : 'e.g. Call Break night with friends'
                }
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl bg-slate-950 px-3.5 text-sm text-white ring-1 ring-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="submit"
                aria-label="Add note"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </form>

          <div className="flex flex-1 flex-col gap-2">
            {dayNotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                {ne ? 'यो दिनको लागि कुनै नोट राखिएको छैन।' : 'No notes saved for this day.'}
              </p>
            ) : (
              dayNotes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 ring-1 ring-slate-800"
                >
                  <span className="break-words">{n.text}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label="Delete note"
                    className="shrink-0 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
