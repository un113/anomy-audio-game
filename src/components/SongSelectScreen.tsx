import React, { useEffect, useState } from 'react';
import { SongConfig } from '../types';

interface SongSelectScreenProps {
  active: boolean;
  songs: SongConfig[];
  currentSong: SongConfig | null;
  onChooseSong: (song: SongConfig) => void;
  onBack: () => void;
}

const coverNotes = ['♪', '♫', '♬', '♩'];

export const SongSelectScreen: React.FC<SongSelectScreenProps> = ({
  active,
  songs,
  currentSong,
  onChooseSong,
  onBack,
}) => {
  const [previewSong, setPreviewSong] = useState<SongConfig | null>(currentSong);
  const [touchPreviewId, setTouchPreviewId] = useState<string | null>(null);

  useEffect(() => {
    setPreviewSong(currentSong ?? songs[0] ?? null);
  }, [currentSong, songs]);

  const handleChoose = (song: SongConfig) => {
    // Touch screens have no hover: the first tap previews, the next tap chooses.
    const canHover = window.matchMedia?.('(hover: hover)').matches ?? true;
    if (!canHover && touchPreviewId !== song.id) {
      setPreviewSong(song);
      setTouchPreviewId(song.id);
      return;
    }
    onChooseSong(song);
  };

  const previewIndex = previewSong ? songs.findIndex(song => song.id === previewSong.id) : -1;

  return (
    <section className={`screen song-select-screen ${active ? 'active' : ''}`} aria-label="楽曲選択">
      <header className="song-select-header">
        <div>
          <span className="song-select-kicker">ANOMY SOUND LIBRARY</span>
          <h1>演奏する曲を選ぶ</h1>
          <p><span className="hover-instruction">ジャケットにカーソルを合わせる</span><span className="touch-instruction">ジャケットをタップする</span>と、曲の情報が表示されます。</p>
        </div>
        <span className="song-select-count">{songs.length} SONG{songs.length === 1 ? '' : 'S'}</span>
      </header>

      <div className="song-select-layout">
        <aside className="song-preview-column" aria-label="選択中の曲の情報">
          {previewSong ? (
            <div className="floppy-info" key={previewSong.id} aria-live="polite">
              <div className="floppy-shell">
                <div className="floppy-topline"><span>ANOMY RECORDS</span><span>REC. {String(previewIndex + 1).padStart(2, '0')}</span></div>
                <div className="floppy-shutter" aria-hidden="true"><span /></div>
                <div className="floppy-label">
                  <span className="floppy-label-kicker">NOW PREVIEWING</span>
                  <strong>{previewSong.title}</strong>
                  <span className="floppy-track-count">{previewSong.tracks.length} パート</span>
                </div>
                <div className="floppy-bottom" aria-hidden="true"><span /><i /></div>
              </div>
              <p className="floppy-caption">この曲のパートを決めて、演奏の準備をします。</p>
            </div>
          ) : (
            <div className="floppy-empty">曲情報を準備しています…</div>
          )}
        </aside>

        <div className="song-library" role="group" aria-label="曲のジャケット一覧">
          {songs.map((song, index) => (
            <button
              type="button"
              className={`song-cover-button ${previewSong?.id === song.id ? 'previewing' : ''}`}
              key={song.id}
              aria-label={`${song.title}を選択`}
              aria-current={previewSong?.id === song.id ? 'true' : undefined}
              onMouseEnter={() => setPreviewSong(song)}
              onFocus={() => setPreviewSong(song)}
              onClick={() => handleChoose(song)}
            >
              <span className={`song-cover-art cover-palette-${index % 4}`} aria-hidden="true">
                <span className="cover-brand">ANOMY<br />SOUND</span>
                <span className="cover-symbol">{coverNotes[index % coverNotes.length]}</span>
                <span className="cover-edition">NO. {String(index + 1).padStart(2, '0')}</span>
              </span>
              <span className="song-cover-title">{song.title}</span>
            </button>
          ))}
          {songs.length === 0 && <p className="song-library-empty">楽曲がまだ登録されていません。</p>}
        </div>
      </div>

      <footer className="song-select-footer">
        <button type="button" className="song-select-back" onClick={onBack}>← ルームに戻る</button>
        <span><span className="hover-instruction">クリックで決定して、パート選択へ</span><span className="touch-instruction">もう一度タップすると決定します</span></span>
      </footer>
    </section>
  );
};
