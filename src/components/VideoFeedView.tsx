import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Film,
  Grid3X3,
  Heart,
  LayoutList,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Tv,
  Video,
  X,
} from 'lucide-react';
import type { Language } from '../types/game';
import { soundFx } from '../utils/sound';
import { AdsterraInlineBanner, AdsterraPreRollOverlay } from './AdsterraAds';
import type { MiniVideoItem } from './FloatingMiniVideo';

interface VideoFeedViewProps {
  language: Language;
  onPopOutMini?: (video: MiniVideoItem) => void;
}

type VideoSubTab = 'awareness' | 'telefilm' | 'film' | 'documentary' | 'saved';
type ViewMode = 'shorts' | 'grid';

interface VideoItem {
  id: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  published: string;
  thumbnail: string;
  url: string;
  category: string;
}

const SAVED_VIDEOS_KEY = 'merosathi_saved_videos_v1';
const CUSTOM_CHANNEL_KEY = 'merosathi_custom_yt_channel_v1';

const SUB_TABS: Array<{
  id: VideoSubTab;
  labelNe: string;
  labelEn: string;
  Icon: typeof Video;
}> = [
  { id: 'awareness', labelNe: 'सचेतना', labelEn: 'Awareness', Icon: Heart },
  { id: 'telefilm', labelNe: 'टेलिफिल्म', labelEn: 'Telefilm', Icon: Tv },
  { id: 'film', labelNe: 'फिल्म', labelEn: 'Film', Icon: Film },
  { id: 'documentary', labelNe: 'डकुमेन्ट्री', labelEn: 'Documentary', Icon: Video },
  { id: 'saved', labelNe: 'सेभ गरिएका', labelEn: 'Saved', Icon: Bookmark },
];

function loadSavedVideos(): VideoItem[] {
  try {
    const raw = window.localStorage.getItem(SAVED_VIDEOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({ language, onPopOutMini }) => {
  const ne = language === 'ne';

  const [subTab, setSubTab] = useState<VideoSubTab>('awareness');
  const [viewMode, setViewMode] = useState<ViewMode>('shorts');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [preRollId, setPreRollId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [savedVideos, setSavedVideos] = useState<VideoItem[]>(() => loadSavedVideos());

  // Optional custom YouTube Channel ID for auto-syncing user's own awareness uploads
  const [showChannelBox, setShowChannelBox] = useState<boolean>(false);
  const [customChannelId, setCustomChannelId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(CUSTOM_CHANNEL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [channelInput, setChannelInput] = useState<string>(customChannelId);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const autoPlayEnabledRef = useRef<boolean>(false);
  const [visibleIndex, setVisibleIndex] = useState<number>(0);

  const fetchVideos = useCallback(
    async (category: VideoSubTab, query: string, refresh = false, channelOverride?: string) => {
      if (category === 'saved') {
        setVideos(savedVideos);
        setLoading(false);
        setError('');
        return;
      }

      setLoading(true);
      setError('');
      setPlayingId(null);
      setPreRollId(null);

      try {
        const params = new URLSearchParams({ category });
        if (query.trim()) params.set('q', query.trim());
        const ch =
          channelOverride !== undefined
            ? channelOverride
            : category === 'awareness' && !query.trim()
              ? customChannelId
              : '';
        if (ch) params.set('channelId', ch);
        if (refresh) params.set('refresh', '1');

        const resp = await fetch(`/api/youtube-feed?${params.toString()}`);
        const data = (await resp.json()) as {
          items?: VideoItem[];
          updatedAt?: number;
          error?: string;
        };
        if (!resp.ok) {
          setError(data.error || (ne ? 'भिडिओ लोड हुन सकेन।' : 'Could not load videos.'));
          setVideos([]);
          return;
        }
        setVideos(Array.isArray(data.items) ? data.items : []);
        setUpdatedAt(data.updatedAt ?? Date.now());
        setVisibleIndex(0);
        feedContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        setError(
          ne
            ? 'इन्टरनेट वा सर्भर जडानमा समस्या भयो। फेरि प्रयास गर्नुहोस्।'
            : 'Network error while fetching YouTube videos.',
        );
        setVideos([]);
      } finally {
        setLoading(false);
      }
    },
    [customChannelId, ne, savedVideos],
  );

  // Auto-load videos whenever sub-tab or search query changes
  useEffect(() => {
    void fetchVideos(subTab, activeQuery, false);
  }, [subTab, activeQuery, fetchVideos]);

  // Keep saved list synced when viewing Saved sub-tab
  useEffect(() => {
    if (subTab === 'saved') {
      setVideos(savedVideos);
    }
  }, [subTab, savedVideos]);

  // Lock background scroll & support Escape key while in full-screen Shorts mode
  useEffect(() => {
    if (!isFullScreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isFullScreen]);

  // Track which Shorts card is centered so hand-scrolling immediately auto-plays the active video
  useEffect(() => {
    if (viewMode !== 'shorts' || videos.length === 0) return;
    const container = feedContainerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number((entry.target as HTMLElement).dataset.idx);
            const vid = (entry.target as HTMLElement).dataset.vid;
            if (Number.isFinite(idx)) setVisibleIndex(idx);
            if (vid && autoPlayEnabledRef.current) {
              setPreRollId((prev) => (prev && prev !== vid ? null : prev));
              setPlayingId(vid);
            } else {
              setPlayingId((prev) => (prev && prev !== vid ? null : prev));
              setPreRollId((prev) => (prev && prev !== vid ? null : prev));
            }
          }
        }
      },
      { root: container, threshold: [0.55] },
    );

    cardRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [viewMode, videos, isFullScreen]);

  // Show Adsterra Skip Ad every 5 minutes during active video playback (never at the start)
  useEffect(() => {
    if (!playingId || preRollId) return;
    const FIVE_MINUTES_MS = 5 * 60 * 1000;
    const activeVid = playingId;
    const timer = window.setTimeout(() => {
      setPlayingId(null);
      setPreRollId(activeVid);
    }, FIVE_MINUTES_MS);
    return () => window.clearTimeout(timer);
  }, [playingId, preRollId]);

  const handleCopyLink = useCallback(async (video: VideoItem) => {
    soundFx.tap();
    try {
      await navigator.clipboard.writeText(video.url);
    } catch {
      // Fallback copy via textarea for older WebViews
      const ta = document.createElement('textarea');
      ta.value = video.url;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // noop
      }
      document.body.removeChild(ta);
    }
    setCopiedId(video.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === video.id ? null : prev));
    }, 2000);
  }, []);

  const handleToggleSave = useCallback((video: VideoItem) => {
    soundFx.tap();
    setSavedVideos((prev) => {
      const exists = prev.some((v) => v.id === video.id);
      const next = exists ? prev.filter((v) => v.id !== video.id) : [video, ...prev];
      try {
        window.localStorage.setItem(SAVED_VIDEOS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  const scrollToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(videos.length - 1, nextIdx));
    const targetVideo = videos[clamped];
    if (!targetVideo) return;
    soundFx.tap();
    autoPlayEnabledRef.current = true;
    const el = cardRefs.current.get(targetVideo.id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setVisibleIndex(clamped);
    setPreRollId(null);
    setPlayingId(targetVideo.id);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundFx.tap();
    if (subTab === 'saved') setSubTab('awareness');
    setActiveQuery(searchInput.trim());
  };

  const handleSaveCustomChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = channelInput.trim();
    if (cleaned && !/^UC[a-zA-Z0-9_-]{20,26}$/.test(cleaned)) {
      setError(
        ne
          ? 'सही YouTube Channel ID हाल्नुहोस् (जस्तै UCxxxxxxxx...)'
          : 'Enter a valid YouTube Channel ID starting with UC...',
      );
      return;
    }
    setCustomChannelId(cleaned);
    try {
      if (cleaned) window.localStorage.setItem(CUSTOM_CHANNEL_KEY, cleaned);
      else window.localStorage.removeItem(CUSTOM_CHANNEL_KEY);
    } catch {
      // ignore
    }
    setShowChannelBox(false);
    setSubTab('awareness');
    setActiveQuery('');
    void fetchVideos('awareness', '', true, cleaned);
  };

  const isSaved = (id: string) => savedVideos.some((v) => v.id === id);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 pb-24 pt-4 md:px-6 md:pb-12 md:pt-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {ne ? 'नेपाली भिडिओ हब' : 'Nepali Video Hub'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
            {ne
              ? 'YouTube का सचेतना, टेलिफिल्म, फिल्म र डकुमेन्ट्री भिडिओहरू — सर्ट्स/टिकटक शैलीमा स्क्रोल गरेर हेर्नुहोस्।'
              : 'Auto-updating YouTube Awareness, Telefilm, Film & Documentary videos in a vertical Shorts feed.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('shorts')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'shorts'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              <span>{ne ? 'सर्ट्स' : 'Shorts'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              <span>{ne ? 'ग्रिड' : 'Grid'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.tap();
              void fetchVideos(subTab, activeQuery, true);
            }}
            aria-label={ne ? 'ताजा गर्नुहोस्' : 'Refresh'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setShowChannelBox((s) => !s)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-slate-800 px-3 text-xs font-medium text-amber-300 hover:bg-slate-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{ne ? 'च्यानल जोड्नुहोस्' : 'Channel Feed'}</span>
          </button>
        </div>
      </div>

      {/* Optional Custom YouTube Channel RSS Connector */}
      {showChannelBox && (
        <form
          onSubmit={handleSaveCustomChannel}
          className="flex flex-col gap-2 rounded-2xl bg-slate-900 p-4 ring-1 ring-amber-500/30 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            placeholder={
              ne
                ? 'आफ्नै YouTube Channel ID हाल्नुहोस् (UC...) — खाली राखेमा स्वचालित खोज चल्छ'
                : 'Optional YouTube Channel ID (UC...) for auto-syncing your uploads'
            }
            className="min-h-[42px] flex-1 rounded-xl bg-slate-950 px-3.5 text-xs text-white ring-1 ring-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              {ne ? 'सेभ गर्नुहोस्' : 'Save'}
            </button>
            {customChannelId && (
              <button
                type="button"
                onClick={() => {
                  setChannelInput('');
                  setCustomChannelId('');
                  try {
                    window.localStorage.removeItem(CUSTOM_CHANNEL_KEY);
                  } catch {
                    // ignore
                  }
                  void fetchVideos('awareness', '', true, '');
                }}
                className="min-h-[42px] rounded-xl bg-slate-800 px-3 text-xs text-slate-300 hover:bg-slate-700"
              >
                {ne ? 'हटाऊ' : 'Reset'}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-slate-900 p-1.5 ring-1 ring-slate-800">
        {SUB_TABS.map(({ id, labelNe, labelEn, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.tap();
                setSubTab(id);
                setActiveQuery('');
                setSearchInput('');
              }}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{ne ? labelNe : labelEn}</span>
              {id === 'saved' && savedVideos.length > 0 && (
                <span className="ml-0.5 font-mono text-[10px] opacity-80">
                  ({savedVideos.length})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Live YouTube Search Bar */}
      <form onSubmit={handleSearchSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={
              ne
                ? 'कुनै पनि सचेतना भिडिओ, टेलिफिल्म, फिल्म वा डकुमेन्ट्री खोज्नुहोस्...'
                : 'Search Nepali awareness videos, telefilms, films, documentaries...'
            }
            className="min-h-[44px] w-full rounded-xl bg-slate-900 pl-10 pr-9 text-sm text-white ring-1 ring-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setActiveQuery('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
        >
          {ne ? 'खोज्नुहोस्' : 'Search'}
        </button>
      </form>

      {updatedAt && subTab !== 'saved' && !loading && videos.length > 0 && (
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            {ne
              ? `${videos.length} वटा YouTube भिडिओ · स्वत: अपडेट`
              : `${videos.length} live YouTube videos · Auto-updated`}
          </span>
          <span className="font-mono">
            {new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-2xl bg-rose-950/50 px-4 py-3 text-xs text-rose-200 ring-1 ring-rose-500/30">
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="mx-auto flex h-[480px] w-full max-w-[430px] flex-col items-center justify-center gap-3 rounded-3xl bg-slate-900 ring-1 ring-slate-800">
          <RefreshCw className="h-7 w-7 animate-spin text-amber-400" />
          <p className="text-xs text-slate-300">
            {ne ? 'नयाँ YouTube भिडिओहरू लोड हुँदैछन्...' : 'Fetching latest YouTube videos...'}
          </p>
        </div>
      ) : videos.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-3xl bg-slate-900 px-6 py-16 text-center ring-1 ring-slate-800">
          <Video className="h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-300">
            {subTab === 'saved'
              ? ne
                ? 'अहिलेसम्म कुनै भिडिओ सेभ गरिएको छैन।'
                : 'No saved videos yet.'
              : ne
                ? 'भिडिओ भेटिएन। अर्को शब्द खोज्नुहोस् वा Refresh गर्नुहोस्।'
                : 'No videos found. Try another keyword or tap Refresh.'}
          </p>
        </div>
      ) : viewMode === 'shorts' ? (
        /* TikTok / YouTube Shorts Vertical Snap-Scroll Theater (Regular or Edge-to-Edge Full Screen) */
        <div
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col bg-black'
              : 'relative mx-auto flex w-full max-w-[460px] flex-col items-center'
          }
        >
          {/* Floating Exit / Controls bar when in Full Screen */}
          {isFullScreen && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 pb-6 pt-safe pt-3">
              <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                <span className="text-amber-400">
                  {SUB_TABS.find((t) => t.id === subTab)?.[ne ? 'labelNe' : 'labelEn']}
                </span>
                <span className="font-mono opacity-75">
                  {visibleIndex + 1}/{videos.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFullScreen(false)}
                className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black/70 px-3.5 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-amber-500 hover:text-slate-950"
              >
                <Minimize2 className="h-4 w-4" />
                <span>{ne ? 'सानो बनाऊ' : 'Exit Full'}</span>
              </button>
            </div>
          )}

          <div
            ref={feedContainerRef}
            onScroll={() => {
              autoPlayEnabledRef.current = true;
            }}
            onTouchStart={() => {
              autoPlayEnabledRef.current = true;
            }}
            onWheel={() => {
              autoPlayEnabledRef.current = true;
            }}
            className={
              isFullScreen
                ? 'h-full w-full snap-y snap-mandatory overflow-y-auto bg-black scroll-smooth'
                : 'h-[calc(100dvh-230px)] min-h-[470px] max-h-[760px] w-full snap-y snap-mandatory overflow-y-auto rounded-3xl bg-black ring-1 ring-slate-800 shadow-2xl scroll-smooth'
            }
          >
            {videos.map((v, idx) => {
              const isPlaying = playingId === v.id;
              const isPreRoll = preRollId === v.id && !isPlaying;
              const saved = isSaved(v.id);
              const copied = copiedId === v.id;
              return (
                <div
                  key={v.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(v.id, el);
                    else cardRefs.current.delete(v.id);
                  }}
                  data-vid={v.id}
                  data-idx={idx}
                  className="relative flex h-full w-full snap-start snap-always flex-col justify-center overflow-hidden bg-slate-950"
                >
                  {/* Adsterra Pre-Roll Skip Ad, Video Player, or Thumbnail */}
                  {isPreRoll ? (
                    <AdsterraPreRollOverlay
                      language={language}
                      videoTitle={v.title}
                      thumbnail={v.thumbnail}
                      onComplete={() => {
                        setPreRollId(null);
                        setPlayingId(v.id);
                      }}
                    />
                  ) : isPlaying ? (
                    <iframe
                      title={v.title}
                      src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className={
                        isFullScreen
                          ? 'h-full w-full border-0 bg-black'
                          : 'h-[58%] w-full border-0 bg-black sm:h-[62%]'
                      }
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.tap();
                        autoPlayEnabledRef.current = true;
                        setPreRollId(null);
                        setPlayingId(v.id);
                      }}
                      className="group relative flex h-full w-full items-center justify-center overflow-hidden bg-black text-left"
                    >
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/90" />
                      <span className="absolute flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/95 text-slate-950 shadow-[0_0_30px_rgba(245,158,11,0.5)] transition-transform group-hover:scale-110">
                        <Play className="ml-1 h-7 w-7 fill-current" />
                      </span>
                    </button>
                  )}

                  {/* Top subtle index & Fullscreen button (normal mode) */}
                  {!isFullScreen && (
                    <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between">
                      <div className="pointer-events-none flex items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                        <span className="text-amber-400">
                          {SUB_TABS.find((t) => t.id === subTab)?.[ne ? 'labelNe' : 'labelEn']}
                        </span>
                        <span className="opacity-60">
                          {idx + 1}/{videos.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.tap();
                          autoPlayEnabledRef.current = true;
                          setPlayingId(v.id);
                          setPreRollId(null);
                          setIsFullScreen(true);
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-black/65 px-3 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm hover:bg-amber-500 hover:text-slate-950"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        <span>{ne ? 'फुल स्क्रिन' : 'Full Screen'}</span>
                      </button>
                    </div>
                  )}

                  {/* Right Vertical Shorts/TikTok Action Rail */}
                  <div className="absolute bottom-24 right-3 z-20 flex flex-col items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(v)}
                      className="flex flex-col items-center gap-1"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
                          copied
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-black/60 text-white hover:bg-amber-500 hover:text-slate-950'
                        }`}
                      >
                        {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
                      </span>
                      <span className="text-[10px] font-semibold text-white drop-shadow">
                        {copied ? (ne ? 'कपी भयो!' : 'Copied!') : ne ? 'लिंक कपी' : 'Copy'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSave(v)}
                      className="flex flex-col items-center gap-1"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-colors ${
                          saved
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-black/60 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Bookmark className={`h-5 w-5 ${saved ? 'fill-current' : ''}`} />
                      </span>
                      <span className="text-[10px] font-semibold text-white drop-shadow">
                        {saved ? (ne ? 'सेभ भयो' : 'Saved') : ne ? 'सेभ' : 'Save'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlayingId(null);
                        setPreRollId(null);
                        onPopOutMini?.({
                          id: v.id,
                          title: v.title,
                          channel: v.channel,
                          url: v.url,
                        });
                      }}
                      className="flex flex-col items-center gap-1"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-teal-500 hover:text-slate-950">
                        <PictureInPicture2 className="h-5 w-5" />
                      </span>
                      <span className="text-[10px] font-semibold text-white drop-shadow">
                        {ne ? 'पोर्टेबल' : 'Mini'}
                      </span>
                    </button>

                    <a
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center gap-1"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md hover:bg-rose-600">
                        <ExternalLink className="h-5 w-5" />
                      </span>
                      <span className="text-[10px] font-semibold text-white drop-shadow">
                        YouTube
                      </span>
                    </a>
                  </div>

                  {/* Bottom Title, Channel & Copy Link Pill */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-4 pr-20">
                    <div className="text-xs font-semibold text-amber-400">{v.channel}</div>
                    <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-white sm:text-base">
                      {v.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                      {v.duration && <span>{v.duration}</span>}
                      {v.views && <span>· {v.views}</span>}
                      {v.published && <span>· {v.published}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Quick Up/Down Navigation */}
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              disabled={visibleIndex === 0}
              onClick={() => scrollToIndex(visibleIndex - 1)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-slate-800 px-3.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40"
            >
              <ChevronUp className="h-4 w-4" />
              <span>{ne ? 'अघिल्लो' : 'Prev'}</span>
            </button>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {visibleIndex + 1} / {videos.length}
            </span>
            <button
              type="button"
              disabled={visibleIndex >= videos.length - 1}
              onClick={() => scrollToIndex(visibleIndex + 1)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              <span>{ne ? 'अर्को भिडिओ' : 'Next'}</span>
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Fast Thumbnail Grid View */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => {
            const copied = copiedId === v.id;
            const saved = isSaved(v.id);
            return (
              <article
                key={v.id}
                className="flex flex-col overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-800"
              >
                <button
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    autoPlayEnabledRef.current = true;
                    setViewMode('shorts');
                    setPreRollId(null);
                    setPlayingId(v.id);
                    window.setTimeout(() => {
                      cardRefs.current.get(v.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }}
                  className="group relative aspect-video w-full overflow-hidden bg-black"
                >
                  <img
                    src={v.thumbnail}
                    alt={v.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-lg">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </span>
                  </span>
                  {v.duration && (
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {v.duration}
                    </span>
                  )}
                </button>

                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <div className="text-[11px] font-medium text-amber-400">{v.channel}</div>
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                    {v.title}
                  </h3>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(v)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        copied
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? (ne ? 'कपी भयो!' : 'Copied!') : ne ? 'लिंक कपी' : 'Copy Link'}</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onPopOutMini?.({
                            id: v.id,
                            title: v.title,
                            channel: v.channel,
                            url: v.url,
                          })
                        }
                        aria-label={ne ? 'पोर्टेबल प्लेयर' : 'Portable mini player'}
                        title={ne ? 'पोर्टेबल प्लेयर' : 'Portable mini player'}
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-teal-300 hover:bg-slate-700"
                      >
                        <PictureInPicture2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSave(v)}
                        aria-label="Save video"
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                          saved ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AdsterraInlineBanner language={language} className="pt-2" />
    </div>
  );
};
