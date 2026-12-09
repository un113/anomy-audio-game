import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SongConfig } from '../types';
import { assetPath } from '../assetPath';

interface SongSelectScreenProps {
  active: boolean;
  songs: SongConfig[];
  currentSong: SongConfig | null;
  onChooseSong: (song: SongConfig) => void;
  onClose: () => void;
}

const SONGS_PER_PAGE = 6;
const PAGE_SLOTS = [
  { x: 0, y: 0 },
  { x: 83, y: 0 },
  { x: 165, y: 0 },
  { x: 0, y: 83 },
  { x: 83, y: 83 },
  { x: 165, y: 83 },
];
const FLOPPY_HUES = [0, 48, -48, 100, 165, 225, 285];

export const SongSelectScreen: React.FC<SongSelectScreenProps> = ({
  active,
  songs,
  currentSong,
  onChooseSong,
  onClose,
}) => {
  const [previewSong, setPreviewSong] = useState<SongConfig | null>(currentSong);
  const [touchPreviewId, setTouchPreviewId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const previewIndex = previewSong ? songs.findIndex(song => song.id === previewSong.id) : -1;
  const pageCount = Math.max(1, Math.ceil(songs.length / SONGS_PER_PAGE));
  const pageSongs = useMemo(
    () => songs.slice(page * SONGS_PER_PAGE, (page + 1) * SONGS_PER_PAGE),
    [page, songs],
  );

  useEffect(() => {
    if (!active) return;
    const initialSong = currentSong ?? songs[0] ?? null;
    setPreviewSong(initialSong);
    setPage(initialSong ? Math.floor(songs.findIndex(song => song.id === initialSong.id) / SONGS_PER_PAGE) : 0);
    setTouchPreviewId(null);
    closeButtonRef.current?.focus({ preventScroll: true });
  }, [active, currentSong, songs]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, onClose]);

  if (!active) return null;

  const handleChoose = (song: SongConfig) => {
    const canHover = window.matchMedia?.('(hover: hover)').matches ?? true;
    if (!canHover && touchPreviewId !== song.id) {
      setPreviewSong(song);
      setTouchPreviewId(song.id);
      return;
    }
    onChooseSong(song);
  };

  const changePage = (nextPage: number) => {
    const boundedPage = Math.max(0, Math.min(pageCount - 1, nextPage));
    setPage(boundedPage);
    setPreviewSong(songs[boundedPage * SONGS_PER_PAGE] ?? null);
    setTouchPreviewId(null);
  };

  const floppyHue = FLOPPY_HUES[Math.max(0, previewIndex) % FLOPPY_HUES.length];
  const floppyStyle = { '--floppy-hue': `${floppyHue}deg` } as React.CSSProperties;

  return (
    <div className="song-select-overlay" role="dialog" aria-modal="true" aria-label="楽曲を選ぶ">
      <div className="song-select-art" aria-hidden="true">
        <img className="song-select-layer" src={assetPath('images/song-select/frame.png')} alt="" />
        <img className="song-select-layer" src={assetPath('images/song-select/music-panel.png')} alt="" />
        <img className="song-select-layer" src={assetPath('images/song-select/close-icon.png')} alt="" />
        {pageSongs.slice(0, SONGS_PER_PAGE).map((song, slotIndex) => (
          <img
            className="song-select-layer"
            key={`slot-${song.id}`}
            src={assetPath(`images/song-select/music-slot-${slotIndex + 1}.png`)}
            alt=""
          />
        ))}
      </div>

      {previewSong && (
        <div className="floppy-info" key={previewSong.id} style={floppyStyle} aria-live="polite">
          <img className="song-select-layer floppy-body-layer" src={assetPath('images/song-select/floppy-body.png')} alt="" />
          <img className="song-select-layer" src={assetPath('images/song-select/floppy-jacket-placeholder.png')} alt="" />
          {previewSong.coverImage && (
            <img
              className="floppy-jacket-art"
              src={previewSong.coverImage}
              alt={`${previewSong.title}のジャケット`}
            />
          )}
          <img className="song-select-layer floppy-label-layer" src={assetPath('images/song-select/floppy-label.png')} alt="" />
          <div className="floppy-label-copy">
            <span className="floppy-label-kicker">NOW SELECTING</span>
            <strong>{previewSong.title}</strong>
            <span>{previewSong.tracks.length} パート</span>
          </div>
        </div>
      )}

      <div className="song-library" role="group" aria-label="楽曲一覧">
        {pageSongs.map((song, slotIndex) => {
          const slot = PAGE_SLOTS[slotIndex];
          const globalIndex = page * SONGS_PER_PAGE + slotIndex;
          return (
            <button
              type="button"
              className={`song-cover-button ${previewSong?.id === song.id ? 'previewing' : ''}`}
              key={song.id}
              style={{ left: slot.x, top: slot.y }}
              aria-label={`${song.title}を選択`}
              aria-current={previewSong?.id === song.id ? 'true' : undefined}
              title={`${song.title}を選択`}
              onMouseEnter={() => setPreviewSong(song)}
              onFocus={() => setPreviewSong(song)}
              onClick={() => handleChoose(song)}
            >
              {song.coverImage ? (
                <img className="song-cover-image" src={song.coverImage} alt="" />
              ) : (
                <span className={`song-cover-fallback cover-palette-${globalIndex % 4}`} aria-hidden="true">
                  <span>♪</span>
                </span>
              )}
            </button>
          );
        })}
        {songs.length === 0 && <p className="song-library-empty">楽曲がまだ登録されていません。</p>}
      </div>

      <div className="music-panel-title" aria-hidden="true">MUSIC SELECT</div>

      <div className="song-select-hint" aria-live="polite">
        {previewSong ? (
          <>
            <span className="song-hover-hint">カーソルを合わせると曲情報が切り替わります</span>
            <span className="song-touch-hint">タップで曲情報を表示、もう一度タップで決定</span>
          </>
        ) : '曲を登録するとここに表示されます'}
      </div>

      {pageCount > 1 && (
        <nav className="song-page-controls" aria-label="楽曲一覧ページ">
          <button type="button" onClick={() => changePage(page - 1)} disabled={page === 0} aria-label="前の曲一覧">‹</button>
          <span>{page + 1} / {pageCount}</span>
          <button type="button" onClick={() => changePage(page + 1)} disabled={page + 1 >= pageCount} aria-label="次の曲一覧">›</button>
        </nav>
      )}

      <button ref={closeButtonRef} type="button" className="song-select-close" onClick={onClose} aria-label="ルームに戻る">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
};

