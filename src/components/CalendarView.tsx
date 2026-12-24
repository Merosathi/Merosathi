import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import type { Language, PlayerStats } from '../types/game';

interface CalendarViewProps {
  stats: PlayerStats;
  language: Language;
}

interface CalendarNote {
  id: string;
  dateKey: string; // YYYY-MM-DD
  text: string;
}

const NOTES_STORAGE_KEY = 'kheladi_calendar_notes_v1';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const BS_MONTHS_APPROX = [
  'Poush / Magh', 'Magh / Falgun', 'Falgun / Chaitra', 'Chaitra / Baisakh',
  'Baisakh / Jestha', 'Jestha / Asar', 'Asar / Shrawan', 'Shrawan / Bhadra',
  'Bhadra / Ashoj', 'Ashoj / Kartik', 'Kartik / Mangsir', 'Mangsir / Poush',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Fixed AD annual reference events (MM-DD)
const FIXED_EVENTS: Record<string, string> = {
  '01-01': 'English New Year',
  '01-14': 'Maghe Sankranti (approx.)',
  '02-19': 'Democracy Day (Nepal)',
  '04-14': 'Nepali New Year (Baisakh 1)',
  '05-29': 'Republic Day (Nepal)',
  '09-19': 'Constitution Day (Nepal)',
  '12-25': 'Christmas Day',
};

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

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

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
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

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; key: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, key: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, key });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const approxBsYear = viewMonth >= 3 ? viewYear + 57 : viewYear + 56;
  const selectedMonthDay = selectedKey.slice(5);
  const festivalLabel = FIXED_EVENTS[selectedMonthDay];
  const dayNotes = notes.filter((n) => n.dateKey === selectedKey);

  const handlePrev = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNext = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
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

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {ne ? 'क्यालेन्डर (AD / BS)' : 'Calendar'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {ne
              ? 'अंग्रेजी/नेपाली महिना, खेल खेलेको दिन र व्यक्तिगत नोट सुरक्षित राख्नुहोस्।'
              : 'Monthly calendar with Nepali BS reference, game play streaks, and personal reminders.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToday}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-medium text-slate-100 hover:bg-slate-700"
        >
          <CalendarIcon className="h-3.5 w-3.5 text-amber-400" />
          <span>Today</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Month Grid */}
        <section className="rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800 lg:col-span-2">
          <div className="flex items-center justify-between gap-3 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <div className="text-xs text-amber-400">
                Approx. {BS_MONTHS_APPROX[viewMonth]} {approxBsYear} BS
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous month"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next month"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400 pb-2">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className={wd === 'Sat' ? 'text-rose-400' : ''}>
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.key) {
                return <div key={`empty-${idx}`} className="h-11" />;
              }
              const isToday = cell.key === todayKey;
              const isSelected = cell.key === selectedKey;
              const played = playedDateSet.has(cell.key);
              const hasNote = notes.some((n) => n.dateKey === cell.key);
              const isHoliday = Boolean(FIXED_EVENTS[cell.key.slice(5)]);
              const isSat = idx % 7 === 6;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedKey(cell.key!)}
                  className={`relative flex h-12 flex-col items-center justify-center rounded-xl text-sm font-mono font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : isToday
                        ? 'bg-slate-800 text-amber-300 ring-1 ring-amber-400/60'
                        : isHoliday || isSat
                          ? 'text-rose-300 hover:bg-slate-800'
                          : 'text-slate-100 hover:bg-slate-800'
                  }`}
                >
                  <span>{cell.day}</span>
                  {(played || hasNote) && (
                    <span className="mt-0.5 flex items-center gap-1">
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

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-teal-400" />
              Game played
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Note saved
            </span>
            <span className="text-rose-300">Saturday / Holiday</span>
          </div>
        </section>

        {/* Selected Day Details & Notes */}
        <section className="flex flex-col gap-4 rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800">
          <div>
            <div className="text-xs text-slate-400">Selected Date</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
              {selectedKey}
            </div>
            {festivalLabel && (
              <div className="mt-1.5 text-xs font-medium text-rose-300">{festivalLabel}</div>
            )}
            {playedDateSet.has(selectedKey) && (
              <div className="mt-1 text-xs font-medium text-teal-400">
                Active play day recorded
              </div>
            )}
          </div>

          <form onSubmit={handleAddNote} className="flex flex-col gap-2">
            <label htmlFor="calendar-note" className="text-xs font-medium text-slate-300">
              Add note or reminder
            </label>
            <div className="flex gap-2">
              <input
                id="calendar-note"
                type="text"
                maxLength={60}
                placeholder="e.g. Call Break night with friends"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                className="min-h-[42px] flex-1 rounded-xl bg-slate-950 px-3 text-xs text-white ring-1 ring-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <button
                type="submit"
                aria-label="Add note"
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="flex flex-1 flex-col gap-2">
            {dayNotes.length === 0 ? (
              <p className="text-xs text-slate-500">No notes saved for this day.</p>
            ) : (
              dayNotes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 px-3 py-2.5 text-xs text-slate-100 ring-1 ring-slate-800"
                >
                  <span className="break-words">{n.text}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label="Delete note"
                    className="shrink-0 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
