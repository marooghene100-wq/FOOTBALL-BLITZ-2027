import React, { useRef, useState } from 'react';
import {
  Disc3,
  Film,
  Heart,
  ListMusic,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  TrendingUp,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  AUDIO_FILE_INPUT_ACCEPT,
  VIDEO_FILE_INPUT_ACCEPT,
  formatMusicTime,
  isSupportedVideoFile,
  musicPlayer,
  useSharedMusicPlayer,
  type MusicLibrarySection,
  type MusicPlaybackMode,
  type MusicTrack,
} from '../game/musicPlayer';

function nextPlaybackMode(mode: MusicPlaybackMode): MusicPlaybackMode {
  if (mode === 'shuffle') return 'loop-playlist';
  if (mode === 'loop-playlist') return 'loop-track';
  return 'shuffle';
}

function playbackModeLabel(mode: MusicPlaybackMode): string {
  if (mode === 'shuffle') return 'Random Rotation';
  if (mode === 'loop-playlist') return 'Loop Playlist';
  return 'Repeat Track';
}

/**
 * Crisp visual artwork badge for the 5 official Football Blitz 2027 soundtracks
 * and default cover art for player-imported custom music.
 */
export const MusicTrackArtwork: React.FC<{
  track: MusicTrack;
  size?: 'sm' | 'md' | 'lg';
  isPlaying?: boolean;
}> = ({ track, size = 'md', isPlaying = false }) => {
  const boxClass =
    size === 'sm'
      ? 'h-9 w-9 rounded-lg'
      : size === 'lg'
        ? 'h-16 w-16 rounded-2xl'
        : 'h-12 w-12 rounded-xl';
  const iconClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  const renderIcon = () => {
    switch (track.artworkTheme) {
      case 'no-limits':
        return <Trophy className={`${iconClass} text-amber-200 drop-shadow`} />;
      case 'this-is-our-time':
        return <Sparkles className={`${iconClass} text-sky-100 drop-shadow`} />;
      case 'from-the-bottom':
        return <TrendingUp className={`${iconClass} text-emerald-100 drop-shadow`} />;
      case 'cant-slow-down':
        return <Zap className={`${iconClass} text-amber-100 drop-shadow`} />;
      case 'we-own-the-night':
        return <Moon className={`${iconClass} text-indigo-100 drop-shadow`} />;
      case 'video-audio':
        return <Film className={`${iconClass} text-sky-100 drop-shadow`} />;
      default:
        return (
          <Disc3
            className={`${iconClass} text-white/95 drop-shadow ${
              isPlaying ? 'animate-spin' : ''
            }`}
            style={isPlaying ? { animationDuration: '5s' } : undefined}
          />
        );
    }
  };

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-white/20 flex items-center justify-center shadow-md ${boxClass}`}
      style={{ background: track.coverGradient }}
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_22%,rgba(255,255,255,0.28),transparent_62%)]" />
      {renderIcon()}
    </div>
  );
};

interface MusicPlayerOverlayProps {
  open: boolean;
  onClose: () => void;
  contextLabel?: string;
}

/**
 * Compact, unobtrusive Football Blitz 2027 Music Player Overlay used across
 * Menus, Career Mode, and Open World. Connects directly to the single shared musicPlayer instance.
 */
export const MusicPlayerOverlay: React.FC<MusicPlayerOverlayProps> = ({
  open,
  onClose,
  contextLabel = 'Now Playing',
}) => {
  const player = useSharedMusicPlayer();
  const [showTracks, setShowTracks] = useState(false);
  const [section, setSection] = useState<MusicLibrarySection>('soundtracks');
  const [pendingVideos, setPendingVideos] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const track = player.currentTrack;
  const isFav = player.settings.favouriteTrackIds.includes(track.id);
  const duration = Math.max(1, player.durationSec || track.durationSec || 1);
  const currentTime = Math.min(duration, Math.max(0, player.currentTimeSec));
  const sectionTracks =
    section === 'soundtracks'
      ? player.officialTracks
      : section === 'my-music'
        ? player.importedTracks
        : player.favouriteTracks;

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const videos = files.filter((f) => isSupportedVideoFile(f));
    const audioOnly = files.filter((f) => !isSupportedVideoFile(f));

    if (audioOnly.length > 0) {
      const res = await musicPlayer.importAudioFiles(audioOnly);
      if (res.imported.length > 0) {
        setSection('my-music');
        setShowTracks(true);
      }
    }
    if (videos.length > 0) {
      setPendingVideos(videos);
      setShowTracks(true);
    }
  };

  const handleConfirmPendingVideos = async (playImmediately: boolean) => {
    if (pendingVideos.length === 0) return;
    const filesToImport = pendingVideos;
    setPendingVideos([]);
    const res = await musicPlayer.importAudioFiles(filesToImport, {
      autoPlayFirst: playImmediately,
    });
    if (res.imported.length > 0) {
      setSection('my-music');
      setShowTracks(true);
    }
  };

  return (
    <div
      data-testid="music-player-overlay"
      className="fixed top-14 right-2.5 sm:top-16 sm:right-4 z-50 w-[min(92vw,340px)] rounded-2xl border border-sky-400/40 bg-[#0b1526]/96 text-white shadow-[0_18px_46px_rgba(0,0,0,0.72)] select-none"
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={AUDIO_FILE_INPUT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportChange(e);
        }}
      />
      <input
        ref={videoInputRef}
        data-testid="music-overlay-video-input"
        type="file"
        accept={VIDEO_FILE_INPUT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          void handleImportChange(e);
        }}
      />

      {/* Compact Top Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Music className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="font-display text-xs font-extrabold uppercase tracking-wider text-sky-200 truncate">
            {contextLabel}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="music-overlay-tracks-toggle"
            aria-label="Toggle track list"
            onClick={() => setShowTracks((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
              showTracks
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            <span>Tracks</span>
          </button>
          <button
            type="button"
            data-testid="music-overlay-close-btn"
            aria-label="Minimise music player"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-300 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Track Info + Controls */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <MusicTrackArtwork track={track} size="md" isPlaying={player.isPlaying} />
          <div className="min-w-0 flex-1">
            <div
              data-testid="music-overlay-title"
              className="truncate font-display text-sm font-extrabold tracking-wide text-white"
            >
              {track.title}
            </div>
            <div className="truncate text-[11px] font-semibold text-slate-300">
              {track.artist}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/90">
              {track.source === 'official'
                ? 'Official Soundtrack'
                : track.mediaKind === 'video'
                  ? 'My Music · Video Audio'
                  : 'My Music'}
            </div>
          </div>
          <button
            type="button"
            data-testid="music-overlay-fav-btn"
            aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
            onClick={() => musicPlayer.toggleFavourite(track.id)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border cursor-pointer ${
              isFav
                ? 'border-rose-400/60 bg-rose-500/20 text-rose-300'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-400 text-rose-400' : ''}`} />
          </button>
        </div>

        {/* Interactive Progress Bar */}
        <div className="space-y-1">
          <input
            type="range"
            aria-label="Track playback position"
            data-testid="music-overlay-progress"
            min={0}
            max={duration}
            step={1}
            value={Math.floor(currentTime)}
            onChange={(e) => musicPlayer.seek(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-emerald-400"
          />
          <div className="flex items-center justify-between font-clock text-[10px] font-bold text-slate-400 tabular-nums">
            <span>{formatMusicTime(currentTime)}</span>
            <span>{formatMusicTime(duration)}</span>
          </div>
        </div>

        {/* Transport Controls + Volume */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="music-overlay-mode-btn"
            aria-label={`Playback mode: ${playbackModeLabel(player.settings.playbackMode)}`}
            onClick={() =>
              musicPlayer.setPlaybackMode(nextPlaybackMode(player.settings.playbackMode))
            }
            className={`flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer ${
              player.settings.playbackMode === 'shuffle'
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-white/5 text-sky-300 hover:bg-white/12'
            }`}
            title={playbackModeLabel(player.settings.playbackMode)}
          >
            {player.settings.playbackMode === 'shuffle' ? (
              <Shuffle className="h-3.5 w-3.5" />
            ) : player.settings.playbackMode === 'loop-track' ? (
              <Repeat1 className="h-3.5 w-3.5" />
            ) : (
              <Repeat className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="music-overlay-prev-btn"
              aria-label="Previous track"
              onClick={() => {
                void musicPlayer.prevTrack('all', true);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="music-overlay-play-btn"
              aria-label={player.isPlaying ? 'Pause music' : 'Play music'}
              onClick={() => {
                void musicPlayer.togglePlay();
              }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-400 text-[#052010] shadow-md hover:brightness-110 cursor-pointer"
            >
              {player.isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="music-overlay-next-btn"
              aria-label="Next track"
              onClick={() => {
                void musicPlayer.nextTrack('all', true);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 w-24">
            {!player.settings.musicEnabled ||
            player.settings.musicVolume <= 0.01 ||
            player.isMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
            )}
            <input
              type="range"
              aria-label="Music volume"
              min={0}
              max={100}
              value={Math.round(player.settings.musicVolume * 100)}
              onChange={(e) => musicPlayer.setMusicVolume(Number(e.target.value) / 100)}
              className="h-1.5 w-full cursor-pointer accent-sky-400"
            />
          </div>
        </div>

        {!player.settings.musicEnabled && (
          <div className="rounded-lg border border-slate-500/40 bg-slate-800/70 px-2.5 py-1.5 text-[10px] font-semibold text-slate-200 flex items-center justify-between gap-2">
            <span>Menu soundtrack is turned off</span>
            <button
              type="button"
              onClick={() => musicPlayer.setMusicEnabled(true)}
              className="rounded bg-emerald-400/25 px-2 py-0.5 font-extrabold text-emerald-200 hover:bg-emerald-400/35 cursor-pointer"
            >
              Turn On
            </button>
          </div>
        )}

        {player.errorMessage && (
          <div className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[10px] font-semibold text-rose-200">
            {player.errorMessage}
          </div>
        )}
      </div>

      {/* Expandable Compact Track Picker */}
      {showTracks && (
        <div className="border-t border-white/10 px-3 py-2.5 space-y-2">
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['soundtracks', 'Soundtracks'],
                ['my-music', `My Music (${player.importedTracks.length})`],
                ['favourites', `Favs (${player.favouriteTracks.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`rounded-lg py-1 text-[10px] font-extrabold uppercase tracking-wide cursor-pointer ${
                  section === key
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-white/8 text-slate-300 hover:bg-white/14'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
            {sectionTracks.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-3 text-center text-[11px] text-slate-400">
                {section === 'my-music'
                  ? 'No imported tracks yet. Import audio (MP3, WAV, AAC, M4A) or upload a video (MP4, MOV, WEBM) to play its audio.'
                  : 'Tap the heart icon on any track to add it to Favourites.'}
              </div>
            ) : (
              sectionTracks.map((item) => {
                const active = item.id === track.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      void musicPlayer.selectTrack(item.id, true);
                    }}
                    className={`w-full flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left cursor-pointer ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/18 text-white'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <MusicTrackArtwork track={item} size="sm" isPlaying={active && player.isPlaying} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white">{item.title}</div>
                      <div className="truncate text-[10px] text-slate-400">{item.artist}</div>
                    </div>
                    <span className="font-clock text-[10px] text-slate-400 tabular-nums shrink-0">
                      {item.durationSec > 0 ? formatMusicTime(item.durationSec) : '--:--'}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {pendingVideos.length > 0 && (
            <div
              data-testid="music-overlay-video-choice"
              className="rounded-xl border border-sky-400/50 bg-sky-950/60 p-2.5 space-y-2"
            >
              <div className="flex items-start gap-2">
                <Film className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-extrabold text-white truncate">
                    {pendingVideos.length === 1
                      ? pendingVideos[0].name
                      : `${pendingVideos.length} videos selected`}
                  </div>
                  <div className="text-[10px] text-sky-200/85">
                    Play the audio track from this video offline without needing an audio file.
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="music-overlay-video-play-now"
                  onClick={() => {
                    void handleConfirmPendingVideos(true);
                  }}
                  className="rounded-lg bg-emerald-400 px-2 py-1.5 text-[10px] font-extrabold text-[#052010] hover:brightness-110 cursor-pointer"
                >
                  Play Audio
                </button>
                <button
                  type="button"
                  data-testid="music-overlay-video-save-only"
                  onClick={() => {
                    void handleConfirmPendingVideos(false);
                  }}
                  className="rounded-lg border border-sky-300/40 bg-sky-500/20 px-2 py-1.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 cursor-pointer"
                >
                  Add Only
                </button>
                <button
                  type="button"
                  onClick={() => setPendingVideos([])}
                  className="rounded-lg border border-white/15 bg-white/5 px-2 py-1.5 text-[10px] font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/18 py-1.5 px-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/28 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Import Audio</span>
            </button>
            <button
              type="button"
              data-testid="music-overlay-import-video-btn"
              onClick={() => videoInputRef.current?.click()}
              className="flex items-center justify-center gap-1 rounded-lg border border-sky-400/45 bg-sky-500/18 py-1.5 px-2 text-[10px] font-extrabold uppercase tracking-wider text-sky-200 hover:bg-sky-500/28 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Video Audio</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
