import React, { useMemo, useState } from 'react';
import { AllAnomyStats, SongConfig, PlayableItem } from '../types';
import { ANOMY_SLOTS, NORMAL_INSTRUMENTS, findItemById } from '../constants';
import { assetPath } from '../assetPath';

interface PlayScreenProps {
  active: boolean;
  currentSong: SongConfig | null;
  formation: Record<number, string | null>;
  setFormation: React.Dispatch<React.SetStateAction<Record<number, string | null>>>;
  stats: AllAnomyStats;
  setStatus: (status: string) => void;
  onStartPerformance: () => void;
  onBackToSongSelect: () => void;
}

const SLOT_POSITIONS = [
  { left: 41, top: 55 }, { left: 183, top: 55 },
  { left: 41, top: 195 }, { left: 183, top: 195 },
];

export const PlayScreen: React.FC<PlayScreenProps> = ({
  active, currentSong, formation, setFormation, stats, setStatus, onStartPerformance,
  onBackToSongSelect,
}) => {
  const [selectedTrack, setSelectedTrack] = useState(0);
  const allItems: PlayableItem[] = useMemo(() => [...ANOMY_SLOTS, ...NORMAL_INSTRUMENTS], []);
  const allowedItems = useMemo(() => {
    if (!currentSong) return [];
    if (currentSong.availableInstruments?.length) {
      return currentSong.availableInstruments.map(findItemById).filter((item): item is PlayableItem => Boolean(item));
    }
    const types = new Set(currentSong.tracks.map(track => track.slotType));
    return allItems.filter(item => types.has(item.type));
  }, [allItems, currentSong]);
  const track = currentSong?.tracks[selectedTrack];
  const choices = track ? allowedItems.filter(item => item.type === track.slotType) : [];
  const assignedCount = Object.values(formation).filter(Boolean).length;

  const assignItem = (item: PlayableItem) => {
    if (!track) return;
    const assignedElsewhere = item.type === 'anomy'
      ? Object.entries(formation).find(([index, id]) => Number(index) !== selectedTrack && id === item.id)
      : undefined;
    if (assignedElsewhere) {
      const sourceTrack = Number(assignedElsewhere[0]);
      const displacedId = formation[selectedTrack];
      setFormation(previous => ({
        ...previous,
        [selectedTrack]: item.id,
        [sourceTrack]: displacedId ?? null,
      }));
      const displacedItem = displacedId ? findItemById(displacedId) : null;
      setStatus(displacedItem
        ? `${item.name}と${displacedItem.name}を入れ替えました`
        : `${item.name}を別のパートへ移しました`);
      return;
    }
    setFormation(previous => ({ ...previous, [selectedTrack]: item.id }));
    setStatus(`${track.name}に${item.name}を編成しました`);
  };

  return (
    <section id="playScreen" className={`screen ${active ? 'active' : ''} arrangement-screen`} role="dialog" aria-modal="true" aria-label="演奏の編成">
      <header className="arrange-header">
        <span className="arrange-kicker">曲を選んで編成</span>
        <span className="arrange-song-title">{currentSong?.title}</span>
      </header>

      {currentSong ? (
        <div className="arrangement-canvas" aria-label={`${currentSong.title}の編成`}>
          <img className="arrange-art-layer" src={assetPath('images/arrangement/frame.png')} alt="" />
          <img className="arrange-art-layer" src={assetPath('images/arrangement/inventory-panel.png')} alt="" />
          <div className="arrange-slot-layer" role="group" aria-label="編成するパート">
            {Array.from({ length: Math.min(4, currentSong.tracks.length) }, (_, index) => {
              const part = currentSong.tracks[index];
              const itemId = formation[index];
              const item = itemId ? findItemById(itemId) : null;
              const position = SLOT_POSITIONS[index];
              return (
                <button
                  type="button"
                  key={`${currentSong.id}-${index}`}
                  className={`arrange-slot ${part.slotType} ${selectedTrack === index ? 'selected' : ''} ${item ? 'assigned' : ''}`}
                  style={{ left: position.left, top: position.top }}
                  aria-pressed={selectedTrack === index}
                  aria-label={`${part.name}、${part.slotType === 'anomy' ? 'アノミー' : '楽器'}パート。担当: ${item?.name ?? '未設定'}`}
                  onClick={() => setSelectedTrack(index)}
                >
                  <img className="arrange-slot-art" style={{ left: -position.left, top: -position.top }} src={assetPath(`images/arrangement/slot-${index + 1}.png`)} alt="" />
                  <span className="arrange-slot-content">
                    {item && <img className={`arrange-member-icon ${item.id}`} src={item.icon} alt="" />}
                    <span className="arrange-slot-name">{item?.name ?? '＋'}<small>{part.name}</small></span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="arrange-tray" role="group" aria-label={`${track?.name ?? ''}に編成できる候補`}>
            <div className={`arrange-tray-title ${track?.slotType ?? 'anomy'}`}>
              {track ? `${track.name}に編成` : '候補を選択'}
            </div>
            <div className="arrange-choice-grid">
              {choices.map(item => {
                const isAssigned = formation[selectedTrack] === item.id;
                const assignedElsewhere = item.type === 'anomy' && Object.entries(formation).some(([index, id]) => Number(index) !== selectedTrack && id === item.id);
                return (
                  <button key={item.id} type="button" className={`arrange-choice ${item.type} ${item.id} ${isAssigned ? 'chosen' : ''} ${assignedElsewhere ? 'swap-available' : ''}`} aria-pressed={isAssigned} title={assignedElsewhere ? 'クリックすると担当パートを入れ替えます' : undefined} onClick={() => assignItem(item)}>
                    <img src={item.icon} alt="" />
                    <span>{item.name}</span>
                    {assignedElsewhere
                      ? <small>クリックで入れ替え</small>
                      : item.type === 'anomy' && <small>やわらかさ {stats[item.id]?.softness ?? 0}・ひびき {stats[item.id]?.echo ?? 0}</small>}
                  </button>
                );
              })}
            </div>
            {choices.length === 0 && <p className="arrange-empty">このパートに編成できる候補がありません</p>}
          </div>

          <button type="button" className="arrange-start-button" disabled={assignedCount === 0} onClick={onStartPerformance}>
            演奏スタート <span aria-hidden="true">▶</span>
          </button>
          <span className="arrange-part-count">{assignedCount}/{currentSong.tracks.length}</span>
        </div>
      ) : <p className="loading-song">曲を読み込み中…</p>}
      <button type="button" className="arrange-back-button" onClick={onBackToSongSelect} aria-label="曲選択画面に戻る" title="曲選択画面に戻る">
        <img src={assetPath('images/song-select/close-icon.png')} alt="" />
        <span aria-hidden="true">×</span>
      </button>
    </section>
  );
};
