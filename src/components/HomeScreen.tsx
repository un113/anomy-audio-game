import React, { useState, useEffect, useRef } from 'react';
import * as Tone from 'tone';
import { AllAnomyEffects, AllAnomyStats, AnomyEffectId, SongConfig } from '../types';
import { ANOMY_SLOTS, NORMAL_INSTRUMENTS } from '../constants';
import { AnomyInstrument, PlayableInstrument, createAnomyInstrument, createInstrumentFromSelection } from '../audio';
import { playUiClick } from '../uiSound';
import { assetPath } from '../assetPath';
import { SongSelectScreen } from './SongSelectScreen';
import { PlayScreen } from './PlayScreen';

interface HomeScreenProps {
  active: boolean;
  onNavigate: (screen: 'play' | 'grow') => void;
  stats: AllAnomyStats;
  onUpdateStats: (stats: AllAnomyStats) => void;
  effects: AllAnomyEffects;
  onUpdateEffect: (anomyId: string, effect: AnomyEffectId | null) => void;
  songs: SongConfig[];
  setStatus: (status: string) => void;
  songSelectOpen: boolean;
  arrangementOpen: boolean;
  currentSong: SongConfig | null;
  formation: Record<number, string | null>;
  setFormation: React.Dispatch<React.SetStateAction<Record<number, string | null>>>;
  onStartPerformance: () => void;
  onCloseSongSelect: () => void;
  onChooseSong: (song: SongConfig) => void;
  onBackToSongSelect: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  active,
  onNavigate,
  stats,
  onUpdateStats,
  effects,
  onUpdateEffect,
  songs,
  setStatus,
  songSelectOpen,
  arrangementOpen,
  currentSong,
  formation,
  setFormation,
  onStartPerformance,
  onCloseSongSelect,
  onChooseSong,
  onBackToSongSelect,
}) => {
  // Anomy wandering state
  const [anomyX, setAnomyX] = useState<number>(270);
  const [facingLeft, setFacingLeft] = useState<boolean>(false);
  const [isJumping, setIsJumping] = useState<boolean>(false);
  const [isWalking, setIsWalking] = useState<boolean>(false);
  const [isSquishing, setIsSquishing] = useState<boolean>(false);

  // Modals
  const [activeModal, setActiveModal] = useState<'collection' | 'status' | 'search' | null>(null);
  const [currentInspectAnomy, setCurrentInspectAnomy] = useState<string>('anomy_1');
  const [searchStatus, setSearchStatus] = useState<string | null>(null);
  const [careTabOpen, setCareTabOpen] = useState(false);
  const [waveformValues, setWaveformValues] = useState<number[]>([]);
  const [isWaveformLive, setIsWaveformLive] = useState(false);

  const targetXRef = useRef<number>(270);
  const roomContentRef = useRef<HTMLDivElement>(null);
  const previewInstrumentRef = useRef<PlayableInstrument | null>(null);
  const previewTimeoutRef = useRef<number | null>(null);
  const waveformFrameRef = useRef<number | null>(null);

  const stopPreviewSound = () => {
    if (previewTimeoutRef.current !== null) window.clearTimeout(previewTimeoutRef.current);
    if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
    previewTimeoutRef.current = null;
    waveformFrameRef.current = null;
    if (previewInstrumentRef.current && !previewInstrumentRef.current.disposed) {
      previewInstrumentRef.current.dispose();
    }
    previewInstrumentRef.current = null;
    setIsWaveformLive(false);
    setWaveformValues([]);
  };

  // Wandering AI loop with natural breathing squish
  useEffect(() => {
    if (!active) return;

    const interval = setInterval(() => {
      const rand = Math.random();
      if (rand < 0.5) {
        // Walk to new target
        const newTarget = Math.floor(120 + Math.random() * 340);
        targetXRef.current = newTarget;
        setFacingLeft(newTarget < anomyX);
        setIsWalking(true);
        setIsSquishing(false);
      } else if (rand < 0.8) {
        // Stop and take a cute squishy breath!
        setIsWalking(false);
        setIsSquishing(true);
        setTimeout(() => setIsSquishing(false), 750);
      } else {
        // Little happy hop
        setIsWalking(false);
        setIsSquishing(false);
        setIsJumping(true);
        setTimeout(() => setIsJumping(false), 300);
      }
    }, 2800);

    return () => clearInterval(interval);
  }, [active, anomyX]);

  // Smooth walking animation frame
  useEffect(() => {
    if (!active || !isWalking) return;

    let animId: number;
    const walkStep = () => {
      setAnomyX(curr => {
        const diff = targetXRef.current - curr;
        if (Math.abs(diff) <= 2) {
          setIsWalking(false);
          return targetXRef.current;
        }
        const speed = 1.4;
        return curr + (diff > 0 ? speed : -speed);
      });
      animId = requestAnimationFrame(walkStep);
    };

    animId = requestAnimationFrame(walkStep);
    return () => cancelAnimationFrame(animId);
  }, [active, isWalking]);

  const clickSynthRef = useRef<AnomyInstrument | null>(null);
  const clickSynthKeyRef = useRef('');
  const clickTimeoutRef = useRef<number | null>(null);

  // Clean up click synth on unmount
  useEffect(() => {
    return () => {
      if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);
      if (previewTimeoutRef.current !== null) window.clearTimeout(previewTimeoutRef.current);
      if (waveformFrameRef.current !== null) cancelAnimationFrame(waveformFrameRef.current);
      if (previewInstrumentRef.current && !previewInstrumentRef.current.disposed) previewInstrumentRef.current.dispose();
      clickSynthKeyRef.current = '';
      if (clickSynthRef.current && !clickSynthRef.current.disposed) {
        try {
          clickSynthRef.current.dispose();
        } catch (e) {
          console.warn(e);
        }
      }
    };
  }, []);

  // Click Anomy
  const handleAnomyClick = async () => {
    setIsWalking(false);
    setIsSquishing(true);
    setIsJumping(true);
    setStatus('');
    try {
      await Tone.start();
      const synthKey = JSON.stringify([stats.anomy_1, effects.anomy_1]);
      if (clickSynthRef.current && clickSynthKeyRef.current !== synthKey) {
        clickSynthRef.current.dispose();
        clickSynthRef.current = null;
      }
      // Reuse existing synth and release overlapping voices to prevent distortion
      if (!clickSynthRef.current || clickSynthRef.current.disposed) {
        clickSynthRef.current = createAnomyInstrument('anomy_1', stats, effects);
        clickSynthKeyRef.current = synthKey;
      } else {
        clickSynthRef.current.releaseAll();
      }

      // Play cute musical chirp (pentatonic scale so consecutive clicks sound melodious)
      const pitches = ['C4', 'E4', 'G4', 'A4', 'C5'];
      const chosenPitch = pitches[Math.floor(Math.random() * pitches.length)];
      clickSynthRef.current.triggerAttackRelease(chosenPitch, '0.22');

      if (clickTimeoutRef.current) clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = setTimeout(() => {
        if (clickSynthRef.current && !clickSynthRef.current.disposed) {
          try {
            clickSynthRef.current.dispose();
          } catch (e) {
            console.warn(e);
          }
          clickSynthRef.current = null;
          clickSynthKeyRef.current = '';
        }
      }, 2500);
    } catch (e) {
      console.warn(e);
    }
    setTimeout(() => {
      setIsJumping(false);
      setIsSquishing(false);
    }, 400);
  };

  // Preview an instrument sound in collection
  const handlePreviewSound = async (itemId: string, phrase = false) => {
    stopPreviewSound();
    try {
      await Tone.start();
      const inst = await createInstrumentFromSelection(itemId, stats, effects);
      if (inst) {
        previewInstrumentRef.current = inst;
        const notes = phrase && itemId.startsWith('anomy_')
          ? ['C4', 'E4', 'G4', 'A4', 'G4', 'E4', 'C4']
          : ['C4'];
        const startAt = Tone.now();
        notes.forEach((note, index) => {
          inst.triggerAttackRelease(note, phrase ? '8n' : '0.4', startAt + index * 0.28);
        });

        if ('getWaveform' in inst && typeof inst.getWaveform === 'function') {
          setIsWaveformLive(true);
          let lastDraw = 0;
          const updateWaveform = (time: number) => {
            if (inst.disposed) return;
            if (time - lastDraw >= 33) {
              setWaveformValues(Array.from(inst.getWaveform()));
              lastDraw = time;
            }
            waveformFrameRef.current = requestAnimationFrame(updateWaveform);
          };
          waveformFrameRef.current = requestAnimationFrame(updateWaveform);
        }

        previewTimeoutRef.current = window.setTimeout(stopPreviewSound, phrase ? 3200 : 1500);
      }
    } catch (e) {
      console.warn(e);
    }
  };

  // Trigger search expedition
  const handleStartSearch = () => {
    setSearchStatus('探索に出発しました...');
    setTimeout(() => {
      setSearchStatus('探索から戻ってきました！新しいひらめきを得たようです✨');
      setStatus('探索完了！');
    }, 2500);
  };

  const anomy1Stats = stats['anomy_1'] || { softness: 0, echo: 0, brightness: 0 };
  const anomy2Stats = stats['anomy_2'] || { softness: 0, echo: 0, brightness: 0 };
  const inspectedStats = currentInspectAnomy === 'anomy_1' ? anomy1Stats : anomy2Stats;
  const waveformType: AnomyInstrument['waveformType'] = inspectedStats.softness >= 70
    ? 'sine'
    : inspectedStats.softness >= 35 ? 'triangle' : 'square';
  const baseWaveform = Array.from({ length: 96 }, (_, index) => {
    const phase = (index / 95) * Math.PI * 2;
    const sine = Math.sin(phase);
    if (waveformType === 'square') return sine >= 0 ? 0.9 : -0.9;
    if (waveformType === 'triangle') return (2 / Math.PI) * Math.asin(sine);
    return sine;
  });
  const visibleWaveform = isWaveformLive && waveformValues.length > 0 ? waveformValues : baseWaveform;
  const waveformPoints = visibleWaveform.map((value, index) =>
    `${(index / Math.max(1, visibleWaveform.length - 1)) * 320},${32 - value * 25}`
  ).join(' ');

  const handleFeed = (statName: 'softness' | 'echo' | 'brightness') => {
    const currentStats = stats.anomy_1 || { softness: 0, echo: 0, brightness: 0 };
    if (currentStats[statName] >= 100) return;
    onUpdateStats({
      ...stats,
      anomy_1: { ...currentStats, [statName]: Math.min(100, currentStats[statName] + 10) },
    });
    void handleAnomyClick();
  };

  useEffect(() => {
    if (!active) setCareTabOpen(false);
  }, [active]);

  useEffect(() => {
    const overlayOpen = songSelectOpen || arrangementOpen;
    roomContentRef.current?.toggleAttribute('inert', overlayOpen);
    if (overlayOpen) setCareTabOpen(false);
  }, [songSelectOpen, arrangementOpen]);

  return (
    <section id="homeScreen" className={`screen ${active ? 'active' : ''}`}>
      <div id="pixelStage">
        <div id="roomContent" ref={roomContentRef} aria-hidden={songSelectOpen || arrangementOpen}>
        {/* Layer 0: Sky and Floor */}
        <img src={assetPath('images/dot_bg.png')} alt="背景" className="pixel-layer layer-bg" />

        {/* Layer 2: Seamless Infinite Scrolling Clouds */}
        <div className="pixel-layer layer-clouds" />

        {/* Layer 3: Hanging Stars & Decorations */}
        <img src={assetPath('images/dot_stars.png')} alt="星" className="pixel-layer layer-stars" />

        {/* Interactive UI Icons on Right */}
        <button
          className="pixel-btn btn-play"
          onClick={() => { playUiClick(); onNavigate('play'); }}
          title="演奏モードへ"
        >
          <img src={assetPath('images/dot_btn_play.png')} alt="PLAY" />
        </button>

        <button
          className="pixel-btn btn-status"
          onClick={() => { playUiClick(); setActiveModal('status'); }}
          title="ステータス確認へ"
        >
          <img src={assetPath('images/dot_btn_status.png')} alt="STATUS" />
        </button>

        <button
          className="pixel-btn btn-care"
          onClick={() => { playUiClick(); setCareTabOpen(open => !open); }}
          title="お世話タブを開閉"
          aria-label="お世話タブを開閉"
          aria-expanded={careTabOpen}
          aria-controls="careFeedingTab"
        >
          <img src={assetPath('images/dot_btn_care.png')} alt="お世話" />
        </button>

        {/* Interactive UI Icons on Left */}
        <button
          className="pixel-btn btn-search"
          onClick={() => {
            playUiClick();
            setActiveModal('search');
            setSearchStatus(null);
          }}
          title="探索モードへ"
        >
          <img src={assetPath('images/dot_btn_search.png')} alt="探索" />
        </button>

        <button
          className="pixel-btn btn-chest"
          onClick={() => { playUiClick(); setActiveModal('collection'); }}
          title="コレクション確認（宝箱）"
        >
          <img src={assetPath('images/dot_btn_chest.png')} alt="宝箱" />
        </button>

        {/* Anomy Living Creature */}
        <div
          className={`anomy-creature ${isJumping ? 'hop' : ''} ${isWalking ? 'walk' : ''}`}
          style={{
            left: `${anomyX}px`,
            transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)',
          }}
          onClick={handleAnomyClick}
          title="クリックするとぷにっと鳴きます♪"
        >
          <div className={`anomy-sprite ${isSquishing ? 'squishing' : ''}`} />
        </div>


        {careTabOpen && (
          <div className="care-feeding-tab" id="careFeedingTab" aria-label="アノミーのお世話">
            <div className="care-feeding-header">
              <strong>お世話</strong>
              <button type="button" className="care-tab-close" onClick={() => setCareTabOpen(false)} aria-label="お世話タブを閉じる">×</button>
            </div>
            <div className="care-food-list">
              <button type="button" className="care-food" onClick={() => handleFeed('softness')}><img src={assetPath('images/food.png')} alt="" /><span>やわらか餌</span></button>
              <button type="button" className="care-food" onClick={() => handleFeed('echo')}><img src={assetPath('images/food2.png')} alt="" /><span>ひびき餌</span></button>
              <button type="button" className="care-food" onClick={() => handleFeed('brightness')}><img src={assetPath('images/food3.png')} alt="" /><span>あかるさ餌</span></button>
            </div>
          </div>
        )}
        </div>

        <SongSelectScreen
          active={active && songSelectOpen}
          songs={songs}
          currentSong={currentSong}
          onChooseSong={onChooseSong}
          onClose={onCloseSongSelect}
        />
        <PlayScreen
          active={active && arrangementOpen}
          currentSong={currentSong}
          formation={formation}
          setFormation={setFormation}
          stats={stats}
          setStatus={setStatus}
          onStartPerformance={onStartPerformance}
          onBackToSongSelect={onBackToSongSelect}
        />
      </div>

      {/* Modal: Collection (宝箱) */}
      {activeModal === 'collection' && (
        <div className="pixel-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="pixel-modal" onClick={e => e.stopPropagation()}>
            <div className="pixel-modal-header">
              <h3>📦 コレクション図鑑</h3>
              <button className="pixel-modal-close" onClick={() => setActiveModal(null)}>
                ✕
              </button>
            </div>
            <p className="pixel-modal-desc">集めたアノミーや楽器をタップして音を試聴できます。</p>
            <div className="collection-grid">
              <div className="collection-category">
                <h4>アノミー</h4>
                <div className="collection-items">
                  {ANOMY_SLOTS.map(a => (
                    <div
                      key={a.id}
                      className="collection-card"
                      onClick={() => handlePreviewSound(a.id)}
                    >
                      <img src={a.icon} alt={a.name} />
                      <span>{a.name}</span>
                      <small>試聴 ▶</small>
                    </div>
                  ))}
                </div>
              </div>
              <div className="collection-category">
                <h4>通常楽器</h4>
                <div className="collection-items">
                  {NORMAL_INSTRUMENTS.map(inst => (
                    <div
                      key={inst.id}
                      className="collection-card"
                      onClick={() => handlePreviewSound(inst.id)}
                    >
                      <img src={inst.icon} alt={inst.name} />
                      <span>{inst.name}</span>
                      <small>試聴 ▶</small>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Status (ステータス確認) */}
      {activeModal === 'status' && (
        <div className="pixel-modal-backdrop" onClick={() => { stopPreviewSound(); setActiveModal(null); }}>
          <div className="pixel-modal" onClick={e => e.stopPropagation()}>
            <div className="pixel-modal-header">
              <h3>📊 アノミーステータス確認</h3>
              <button className="pixel-modal-close" onClick={() => { stopPreviewSound(); setActiveModal(null); }}>
                ✕
              </button>
            </div>

            <div className="status-selector">
              <button
                className={`target-btn ${currentInspectAnomy === 'anomy_1' ? 'active' : ''}`}
                onClick={() => { stopPreviewSound(); setCurrentInspectAnomy('anomy_1'); }}
              >
                アノミー1
              </button>
              <button
                className={`target-btn ${currentInspectAnomy === 'anomy_2' ? 'active' : ''}`}
                onClick={() => { stopPreviewSound(); setCurrentInspectAnomy('anomy_2'); }}
              >
                アノミー2
              </button>
            </div>

            <div className="status-inspect-content">
              {currentInspectAnomy === 'anomy_1' ? (
                <div className="status-bars">
                  <div className="stat-row">
                    <span className="stat-label">やわらかさ (Softness):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-softness"
                        style={{ width: `${anomy1Stats.softness}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy1Stats.softness}/100</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">ひびき (Echo):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-echo"
                        style={{ width: `${anomy1Stats.echo}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy1Stats.echo}/100</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">あかるさ (Brightness):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-brightness"
                        style={{ width: `${anomy1Stats.brightness}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy1Stats.brightness}/100</span>
                  </div>
                </div>
              ) : (
                <div className="status-bars">
                  <div className="stat-row">
                    <span className="stat-label">やわらかさ (Softness):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-softness"
                        style={{ width: `${anomy2Stats.softness}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy2Stats.softness}/100</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">ひびき (Echo):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-echo"
                        style={{ width: `${anomy2Stats.echo}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy2Stats.echo}/100</span>
                  </div>
                  <div className="stat-row">
                    <span className="stat-label">あかるさ (Brightness):</span>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill fill-brightness"
                        style={{ width: `${anomy2Stats.brightness}%` }}
                      />
                    </div>
                    <span className="stat-val">{anomy2Stats.brightness}/100</span>
                  </div>
                </div>
              )}

              <section className="status-waveform-panel" aria-label="アノミーの波形表示">
                <div className="status-waveform-heading">
                  <strong>{isWaveformLive ? '実際の出力波形' : '基本波形'}</strong>
                  <span>{isWaveformLive ? '試聴中' : waveformType === 'sine' ? 'SINE / なめらか' : waveformType === 'triangle' ? 'TRIANGLE / やわらか' : 'SQUARE / はっきり'}</span>
                </div>
                <svg className={`status-waveform ${isWaveformLive ? 'live' : ''}`} viewBox="0 0 320 64" role="img" aria-label={isWaveformLive ? '現在鳴っている音の波形' : `${waveformType}の基本波形`} preserveAspectRatio="none">
                  <line x1="0" y1="32" x2="320" y2="32" className="waveform-center-line" />
                  <polyline points={waveformPoints} className="waveform-line" />
                </svg>
                <span className="status-waveform-hint">音を聴くと、フィルターや効果を通った音の波形を表示します</span>
              </section>

              <section className="effect-equipment" aria-label="音のアクセサリー">
                <div className="effect-equipment-heading">
                  <strong>音のアクセサリー</strong>
                  <span>{effects[currentInspectAnomy] === 'vibrato' ? 'ゆらぎ' : effects[currentInspectAnomy] === 'radio' ? '古いラジオ' : 'なし'}</span>
                </div>
                <div className="effect-equipment-options" role="group" aria-label="装備する音の効果">
                  <button type="button" className={`effect-option ${!effects[currentInspectAnomy] ? 'selected' : ''}`} aria-pressed={!effects[currentInspectAnomy]} onClick={() => onUpdateEffect(currentInspectAnomy, null)}>
                    <strong>なし</strong><small>素の音色</small>
                  </button>
                  <button type="button" className={`effect-option ${effects[currentInspectAnomy] === 'vibrato' ? 'selected' : ''}`} aria-pressed={effects[currentInspectAnomy] === 'vibrato'} onClick={() => onUpdateEffect(currentInspectAnomy, 'vibrato')}>
                    <strong>ゆらぎ</strong><small>音程がやさしく揺れる</small>
                  </button>
                  <button type="button" className={`effect-option ${effects[currentInspectAnomy] === 'radio' ? 'selected' : ''}`} aria-pressed={effects[currentInspectAnomy] === 'radio'} onClick={() => onUpdateEffect(currentInspectAnomy, 'radio')}>
                    <strong>古いラジオ</strong><small>帯域・ノイズの加工</small>
                  </button>
                </div>
              </section>

              <div style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
                <button
                  className="target-btn active"
                  style={{ flex: 1 }}
                  onClick={() => onNavigate('grow')}
                >
                  お世話して育てる ➜
                </button>
                <button
                  className="target-btn"
                  style={{ flex: 1 }}
                  onClick={() => handlePreviewSound(currentInspectAnomy, true)}
                >
                  音を聴く ♫
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Search (探索モード) */}
      {activeModal === 'search' && (
        <div className="pixel-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="pixel-modal" onClick={e => e.stopPropagation()}>
            <div className="pixel-modal-header">
              <h3>🧭 探索モード</h3>
              <button className="pixel-modal-close" onClick={() => setActiveModal(null)}>
                ✕
              </button>
            </div>
            <p className="pixel-modal-desc">
              アノミーを探索に向かわせることで、新しい楽器や餌を入手できます。
            </p>

            <div style={{ padding: '16px 0', textAlign: 'center' }}>
              <img
                src={assetPath('images/dot_anomy.png')}
                alt="探索アノミー"
                style={{ width: '60px', imageRendering: 'pixelated', marginBottom: '12px' }}
              />
              <p style={{ margin: '8px 0', fontSize: '14px', color: '#555' }}>
                {searchStatus || '探索先を選択して出発させましょう！'}
              </p>
              <button
                className="target-btn active"
                style={{ marginTop: '10px', padding: '10px 24px', fontSize: '14px' }}
                onClick={handleStartSearch}
                disabled={searchStatus === '探索に出発しました...'}
              >
                🌲 音の森へ探索に出発！
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
