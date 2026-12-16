import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { Midi } from '@tonejs/midi';
import { AllAnomyEffects, AllAnomyStats, SongConfig } from '../types';
import { createInstrumentFromSelection, PlayableInstrument } from '../audio';
import { findItemById } from '../constants';

type PerformancePhase = 'entrance' | 'loading' | 'playing' | 'finished' | 'error';

interface MidiNoteVisual {
  name: string;
  time: number;
  duration: number;
  midi: number;
  velocity: number;
}

interface MidiTrackVisual {
  name: string;
  notes: MidiNoteVisual[];
}

const formatTime = (seconds: number) => {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
};

interface PerformanceScreenProps {
  active: boolean;
  song: SongConfig | null;
  formation: Record<number, string | null>;
  stats: AllAnomyStats;
  effects: AllAnomyEffects;
  onBackToArrangement: () => void;
  setStatus: (status: string) => void;
}

export const PerformanceScreen: React.FC<PerformanceScreenProps> = ({
  active,
  song,
  formation,
  stats,
  effects,
  onBackToArrangement,
  setStatus,
}) => {
  const [phase, setPhase] = useState<PerformancePhase>('entrance');
  const [elapsed, setElapsed] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [midiTracks, setMidiTracks] = useState<MidiTrackVisual[]>([]);
  const [anomyVolume, setAnomyVolume] = useState(100);
  const anomyVolumeRef = useRef(100);
  const instrumentsRef = useRef<(PlayableInstrument | null)[]>([]);
  const eventIdsRef = useRef<number[]>([]);
  const bgmPlayerRef = useRef<Tone.Player | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const clearPlayback = useCallback(() => {
    Tone.Transport.stop();
    eventIdsRef.current.forEach(id => Tone.Transport.clear(id));
    eventIdsRef.current = [];
    Tone.Transport.seconds = 0;
    if (bgmPlayerRef.current) {
      bgmPlayerRef.current.dispose();
      bgmPlayerRef.current = null;
    }
    instrumentsRef.current.forEach(instrument => {
      if (instrument && !instrument.disposed) instrument.dispose();
    });
    instrumentsRef.current = [];
  }, []);

  const startPlayback = useCallback(async () => {
    if (!song) return;
    setPhase('loading');
    setStatus(`${song.title}を準備しています…`);
    clearPlayback();

    try {
      const midi = await Midi.fromUrl(song.filename);
      setMidiTracks(midi.tracks.map((track, index) => ({
        name: song.tracks[index]?.name ?? `MIDI ${index + 1}`,
        notes: track.notes.map(note => ({
          name: note.name,
          time: note.time,
          duration: note.duration,
          midi: note.midi,
          velocity: note.velocity,
        })),
      })));
      if (song.bgm) {
        const player = new Tone.Player(song.bgm).toDestination();
        bgmPlayerRef.current = player;
        await Tone.loaded();
        player.volume.value = -15;
        player.sync().start(0);
      }

      const instruments: (PlayableInstrument | null)[] = [];
      for (let index = 0; index < song.tracks.length; index += 1) {
        const instrument = await createInstrumentFromSelection(formation[index] ?? null, stats, effects);
        if (instrument && 'setVolume' in instrument) instrument.setVolume(anomyVolumeRef.current / 100);
        instruments.push(instrument);
      }
      instrumentsRef.current = instruments;
      Tone.Transport.bpm.value = midi.header.tempos[0]?.bpm || 120;
      Tone.Transport.seconds = 0;

      midi.tracks.forEach((track, index) => {
        const instrument = instruments[index];
        if (!instrument) return;
        track.notes.forEach(note => {
          const eventId = Tone.Transport.schedule(time => {
            instrument.triggerAttackRelease(note.name, note.duration, time, note.velocity);
          }, note.time);
          eventIdsRef.current.push(eventId);
        });
      });

      const duration = Math.max(midi.duration, bgmPlayerRef.current?.buffer.duration ?? 0);
      setTotalDuration(duration);
      const endId = Tone.Transport.schedule(time => {
        Tone.Draw.schedule(() => {
          clearPlayback();
          setElapsed(duration);
          setPhase('finished');
          setStatus('演奏が終わりました');
        }, time);
      }, duration + 0.5);
      eventIdsRef.current.push(endId);

      setPhase('playing');
      setStatus(`${song.title}を演奏中`);
      Tone.Transport.start();
    } catch (error) {
      console.error('Failed to play song:', error);
      clearPlayback();
      setPhase('error');
      setStatus('曲の再生に失敗しました');
    }
  }, [clearPlayback, effects, formation, setStatus, song, stats]);

  const handleAnomyVolumeChange = (value: number) => {
    anomyVolumeRef.current = value;
    setAnomyVolume(value);
    instrumentsRef.current.forEach(instrument => {
      if (instrument && 'setVolume' in instrument) instrument.setVolume(value / 100);
    });
  };

  useEffect(() => {
    if (!active) return;
    setPhase('entrance');
    setElapsed(0);
    setTotalDuration(0);
    setMidiTracks([]);
    timeoutRef.current = window.setTimeout(() => { void startPlayback(); }, 1000);
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      clearPlayback();
    };
  }, [active, clearPlayback, startPlayback]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = window.setInterval(() => {
      setElapsed(Tone.Transport.seconds);
    }, 100);
    return () => window.clearInterval(interval);
  }, [phase]);

  const assignedNames = song?.tracks.map((_, index) => {
    const itemId = formation[index];
    return itemId ? findItemById(itemId)?.name : null;
  }).filter(Boolean) ?? [];
  const progress = totalDuration > 0 ? Math.min(100, Math.round((elapsed / totalDuration) * 100)) : 0;
  const allNotes = midiTracks.flatMap(track => track.notes);
  const lowestPitch = allNotes.reduce((lowest, note) => Math.min(lowest, note.midi), 127);
  const highestPitch = allNotes.reduce((highest, note) => Math.max(highest, note.midi), 0);
  const pitchSpan = Math.max(1, highestPitch - lowestPitch);
  const tickStep = totalDuration > 40 ? 10 : 5;
  const timeTicks = totalDuration > 0
    ? Array.from({ length: Math.floor(totalDuration / tickStep) + 1 }, (_, index) => index * tickStep)
    : [];
  const playheadPercent = totalDuration > 0 ? Math.min(100, Math.max(0, (elapsed / totalDuration) * 100)) : 0;

  return (
    <section className={`screen performance-screen ${active ? 'active' : ''} ${phase}`} aria-label="演奏画面">
      <header className="performance-header">
        <div><span className="arrange-kicker">NOW PLAYING</span><h1>{song?.title ?? '演奏'}</h1><p>{assignedNames.join(' ・ ') || 'メンバーを編成してください'}</p></div>
        <span className={`performance-state ${phase}`}>{phase === 'entrance' ? '登場' : phase === 'loading' ? '準備中' : phase === 'playing' ? '演奏中' : phase === 'finished' ? '演奏終了' : '再生できません'}</span>
      </header>
      <div className={`performance-stage ${phase}`}>
        <div className="performance-debug-heading">
          <strong>MIDI / PLAYBACK DEBUG</strong>
          <span>横＝時間　縦＝音の高さ　棒＝MIDIノート</span>
        </div>
        {midiTracks.length > 0 && totalDuration > 0 ? (
          <div className="performance-timeline" aria-label="MIDIノートと再生位置">
            <div className="performance-timeline-row performance-timeline-axis">
              <span className="performance-track-label">時間</span>
              <div className="performance-timeline-lane">
                {timeTicks.map(time => (
                  <span className="performance-time-tick" key={time} style={{ left: `${(time / totalDuration) * 100}%` }}>{formatTime(time)}</span>
                ))}
              </div>
            </div>
            {midiTracks.map((track, trackIndex) => (
              <div className="performance-timeline-row" key={`${track.name}-${trackIndex}`}>
                <span className="performance-track-label" title={`${track.name} (${track.notes.length} notes)`}>
                  {track.name}<small>{track.notes.length}音</small>
                </span>
                <div className="performance-timeline-lane">
                  {timeTicks.map(time => (
                    <span className="performance-timeline-gridline" key={time} style={{ left: `${(time / totalDuration) * 100}%` }} />
                  ))}
                  {track.notes.map((note, noteIndex) => (
                    <span
                      className={`performance-midi-note ${phase === 'playing' && elapsed >= note.time && elapsed <= note.time + note.duration ? 'active' : ''}`}
                      key={`${noteIndex}-${note.time}`}
                      title={`${note.name} / ${formatTime(note.time)} / ${note.duration.toFixed(2)}秒`}
                      style={{
                        left: `${(note.time / totalDuration) * 100}%`,
                        width: `${Math.max((note.duration / totalDuration) * 100, 0.35)}%`,
                        bottom: `${10 + ((note.midi - lowestPitch) / pitchSpan) * 76}%`,
                        opacity: 0.5 + note.velocity * 0.5,
                      }}
                    />
                  ))}
                  <span className="performance-playhead" style={{ left: `${playheadPercent}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="performance-debug-empty" aria-live="polite">
            {phase === 'error' ? 'MIDIを読み込めませんでした' : 'MIDIを読み込んでいます…'}
          </div>
        )}
        <div className="performance-debug-footer">
          <span>再生位置 {formatTime(elapsed)} / {formatTime(totalDuration)}</span>
          <span>赤線＝現在位置　色の濃さ＝ベロシティ</span>
        </div>
      </div>
      <div className="performance-progress">
        <div className="performance-progress-label"><span>{phase === 'playing' ? '伴奏とメロディを再生中' : phase === 'finished' ? '演奏が終わりました' : '曲の準備をしています'}</span><span>{formatTime(elapsed)} / {formatTime(totalDuration)}</span></div>
        <div className="performance-progress-track" role="progressbar" aria-label="曲の進行状況" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>
      </div>
      <div className="performance-volume-debug" aria-label="アノミー音量デバッグ">
        <label htmlFor="anomy-volume">アノミー音量 <strong>{anomyVolume}%</strong></label>
        <input id="anomy-volume" type="range" min="0" max="200" step="5" value={anomyVolume} onChange={event => handleAnomyVolumeChange(Number(event.target.value))} />
        <button type="button" onClick={() => handleAnomyVolumeChange(100)}>標準に戻す</button>
        <small>伴奏の音量は変わりません</small>
      </div>
      <footer className="performance-footer">
        <button type="button" className="performance-back" onClick={() => { clearPlayback(); setStatus('編成を調整できます'); onBackToArrangement(); }}>編成に戻る</button>
        {(phase === 'finished' || phase === 'error') && <button type="button" className="performance-replay" onClick={() => { setPhase('entrance'); setElapsed(0); timeoutRef.current = window.setTimeout(() => { void startPlayback(); }, 700); }}>もう一度演奏</button>}
      </footer>
    </section>
  );
};
