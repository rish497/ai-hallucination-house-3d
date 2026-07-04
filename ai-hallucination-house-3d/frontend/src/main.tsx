import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import './styles.css';

type Hallucination = {
  title: string;
  message: string;
  visual: string;
  audio: string;
  severity: number;
  source: string;
};

type GameStatus = 'menu' | 'briefing' | 'playing' | 'won' | 'lost' | 'settings';

type Objective = {
  id: string;
  label: string;
  room: string;
  trigger: string;
};

type GeneratedMonsterInfo = {
  id: string;
  name: string;
  health: number;
  maxHealth: number;
  trait: string;
};

type Settings = {
  scrollSpeed?: number;
  inputOffset?: number;
  fov: number;
  difficulty: number;
};

const API_URL = 'http://127.0.0.1:8000';

const rooms = [
  'security office',
  'north hall',
  'prompt pantry',
  'dataset storage',
  'citation closet',
  'loading dock of impossible facts',
];

const objectives: Objective[] = [
  {
    id: 'office',
    label: 'Reboot the lying office monitors',
    room: 'security office',
    trigger: 'the security monitors reboot and display impossible confidence scores',
  },
  {
    id: 'pantry',
    label: 'Collect the cursed prompt card',
    room: 'prompt pantry',
    trigger: 'the prompt pantry autocompletes a monster into the room',
  },
  {
    id: 'dataset',
    label: 'Scan the dataset storage racks',
    room: 'dataset storage',
    trigger: 'the dataset racks begin repeating the player path',
  },
  {
    id: 'citation',
    label: 'Recover one fake citation',
    room: 'citation closet',
    trigger: 'the citation closet invents a source with teeth',
  },
  {
    id: 'dock',
    label: 'Open the impossible-facts loading dock',
    room: 'loading dock of impossible facts',
    trigger: 'the loading dock receives a shipment of wrong answers',
  },
];

const monsterPrefixes = ['Token', 'Citation', 'Prompt', 'Dataset', 'Autocomplete', '404', 'Context', 'Fineprint'];
const monsterBodies = ['Mimic', 'Eater', 'Rot', 'Crawler', 'Witness', 'Liar', 'Index', 'Null'];
const monsterTraits = [
  'hallucinates extra limbs',
  'attacks when not watched',
  'lies through the cameras',
  'regenerates from bad prompts',
  'splits into fake citations',
  'gets faster near monitors',
];

const localHallucinations: Hallucination[] = [
  {
    title: 'Autocomplete With Teeth',
    message: 'A sentence finishes itself on the wall. It is smiling.',
    visual: 'text_bleed',
    audio: 'reversed_voice',
    severity: 52,
    source: 'local-game',
  },
  {
    title: 'Camera Claims Perfect Accuracy',
    message: 'The feed says the room is empty while something waves from inside it.',
    visual: 'camera_clone',
    audio: 'static_laugh',
    severity: 58,
    source: 'local-game',
  },
  {
    title: 'Terms Accepted',
    message: 'A popup agrees to haunt you on your behalf.',
    visual: 'paper_swarm',
    audio: 'paper_scrape',
    severity: 48,
    source: 'local-game',
  },
  {
    title: 'The Hallway Quantizes',
    message: 'The hallway snaps into low confidence polygons and forgets which way is out.',
    visual: 'warped_hall',
    audio: 'bending_metal',
    severity: 66,
    source: 'local-game',
  },
];

function createAudioEngine() {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let ambience: { oscillators: OscillatorNode[]; noise: AudioBufferSourceNode; gain: GainNode } | null = null;
  let unlocked = false;

  function ensure() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    return ctx;
  }

  function makeNoise(seconds: number) {
    const audio = ensure();
    const buffer = audio.createBuffer(1, Math.max(1, Math.floor(audio.sampleRate * seconds)), audio.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.82 + (Math.random() * 2 - 1) * 0.18;
      data[i] = last;
    }
    return buffer;
  }

  function unlock() {
    const audio = ensure();
    if (audio.state === 'suspended') void audio.resume();
    if (!unlocked) {
      unlocked = true;
      playBlip(140, 0.04, 0.025, 'sine');
      startAmbience();
    }
  }

  function envelope(gain: GainNode, volume: number, hold: number, release: number) {
    const audio = ensure();
    gain.gain.cancelScheduledValues(audio.currentTime);
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + hold + release);
  }

  function playBlip(freq: number, seconds: number, volume = 0.045, type: OscillatorType = 'sine') {
    if (!master) return;
    const audio = ensure();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.35), audio.currentTime + seconds);
    envelope(gain, volume, seconds * 0.35, seconds * 0.65);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(audio.currentTime + seconds + 0.05);
  }

  function playNoise(seconds: number, volume = 0.07, filterFreq = 620, filterType: BiquadFilterType = 'bandpass') {
    if (!master) return;
    const audio = ensure();
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = makeNoise(seconds);
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.8;
    envelope(gain, volume, seconds * 0.45, seconds * 0.55);
    source.connect(filter).connect(gain).connect(master);
    source.start();
    source.stop(audio.currentTime + seconds + 0.05);
  }

  function startAmbience() {
    if (ambience || !master) return;
    const audio = ensure();
    const gain = audio.createGain();
    gain.gain.value = 0.018;
    const oscillators = [38, 57, 91].map((freq, i) => {
      const osc = audio.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = i * 7;
      osc.connect(gain);
      osc.start();
      return osc;
    });
    const noise = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    noise.buffer = makeNoise(3);
    noise.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    noise.connect(filter).connect(gain);
    noise.start();
    gain.connect(master);
    ambience = { oscillators, noise, gain };
  }

  return {
    unlock,
    step() {
      unlock();
      playNoise(0.08, 0.028, 140, 'lowpass');
      playBlip(56 + Math.random() * 18, 0.07, 0.014, 'triangle');
    },
    cameraToggle(active: boolean) {
      unlock();
      playNoise(active ? 0.32 : 0.14, active ? 0.08 : 0.04, active ? 1150 : 540);
      playBlip(active ? 560 : 240, 0.1, 0.035);
    },
    gunshot() {
      unlock();
      playNoise(0.1, 0.13, 1200);
      playBlip(95, 0.12, 0.09, 'sawtooth');
      window.setTimeout(() => playNoise(0.07, 0.055, 260, 'lowpass'), 35);
    },
    jumpscare() {
      unlock();
      playNoise(0.42, 0.16, 1550);
      playBlip(54, 0.38, 0.1, 'sawtooth');
      window.setTimeout(() => playBlip(36, 0.32, 0.08, 'sine'), 80);
    },
    hallucination(kind: string, severity: number) {
      unlock();
      const amount = Math.min(1, Math.max(0.25, severity / 100));
      if (kind === 'static_laugh' || kind === 'reversed_voice') {
        playNoise(0.75, 0.08 * amount, 820);
        playBlip(155, 0.55, 0.06 * amount, 'triangle');
      } else if (kind === 'alarm_blip') {
        for (let i = 0; i < 4; i++) window.setTimeout(() => playBlip(520, 0.1, 0.045 * amount), i * 150);
      } else if (kind === 'slow_knock') {
        for (let i = 0; i < 3; i++) window.setTimeout(() => playNoise(0.08, 0.1 * amount, 100, 'lowpass'), i * 360);
      } else if (kind === 'paper_scrape') {
        playNoise(0.9, 0.07 * amount, 1800, 'highpass');
      } else if (kind === 'bending_metal') {
        playBlip(82, 0.85, 0.07 * amount, 'triangle');
        playNoise(0.55, 0.08 * amount, 520);
      } else {
        playNoise(0.55, 0.06 * amount, 700);
        playBlip(210, 0.35, 0.04 * amount, 'triangle');
      }
    },
    stop() {
      if (ambience) {
        ambience.oscillators.forEach((osc) => osc.stop());
        ambience.noise.stop();
        ambience.gain.disconnect();
        ambience = null;
      }
      if (ctx) void ctx.close();
      ctx = null;
      master = null;
    },
  };
}

function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const [status, setStatus] = useState<GameStatus>('menu');
  const [locked, setLocked] = useState(false);
  const [health, setHealth] = useState(100);
  const [power, setPower] = useState(100);
  const [aiOnline, setAiOnline] = useState(false);
  const [cameraView, setCameraView] = useState(false);
  const [eventLog, setEventLog] = useState<string[]>(['Start the shift. Find evidence. Do not trust the monsters.']);
  const [hallucination, setHallucination] = useState<Hallucination | null>(null);
  const [screenFx, setScreenFx] = useState('idle');
  const [score, setScore] = useState(0);
  const [judgement, setJudgement] = useState('READY');
  const [settings, setSettings] = useState<Settings>({ fov: 78, difficulty: 1 });
  const hitRef = useRef(new Set<string>());
  const [currentRoomName, setCurrentRoomName] = useState('security office');
  const [completedObjectives, setCompletedObjectives] = useState<string[]>([]);
  const [evidence, setEvidence] = useState(0);
  const [threat, setThreat] = useState(18);
  const [shiftElapsed, setShiftElapsed] = useState(0);
  const [gunCooldown, setGunCooldown] = useState(0);
  const [activeMonster, setActiveMonster] = useState<GeneratedMonsterInfo | null>(null);
  const [defeatedMonsters, setDefeatedMonsters] = useState(0);
  const targetDefeats = 5;

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((r) => r.json())
      .then((d) => setAiOnline(Boolean(d.ai_enabled)))
      .catch(() => setAiOnline(false));
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    gameRef.current = createGame(mountRef.current, {
      onLockChange: setLocked,
      onCameraChange: setCameraView,
      onRoomChange: (room) => {
        setCurrentRoomName(room);
        addLog(`Entered ${room}.`);
      },
      onJumpscare: () => {
        setHealth((s) => Math.max(0, s - 10));
        triggerHallucination('something moved behind the glass');
      },
      onMonsterSpawn: (monster) => {
        setActiveMonster(monster);
        setThreat((t) => Math.max(t, 52));
        addLog(`${monster.name} generated: ${monster.trait}.`);
      },
      onMonsterDamaged: (monster) => {
        setActiveMonster(monster);
        setThreat((t) => Math.max(0, t - 7));
      },
      onMonsterAttack: (monster) => {
        setActiveMonster(monster);
        setHealth((h) => Math.max(0, h - 14));
        setThreat((t) => Math.min(100, t + 12));
        showHallucination({
          title: `${monster.name} Attacks`,
          message: `The generated hallucination clips through reality and hits you. Trait: ${monster.trait}.`,
          visual: 'face_wall',
          audio: 'static_laugh',
          severity: 74,
          source: 'monster-generator',
        }, false);
      },
      onMonsterDefeated: (monster) => {
        setActiveMonster(null);
        setDefeatedMonsters((count) => {
          const nextCount = count + 1;
          if (nextCount < targetDefeats) {
            addLog('Generating the next AI hallucination bot...');
            window.setTimeout(() => gameRef.current?.spawnGeneratedMonster(), 1250);
          }
          return nextCount;
        });
        setScore((s) => s + 500);
        setThreat((t) => Math.max(0, t - 28));
        addLog(`${monster.name} destabilized. Bot sample captured.`);
      },
    });
    return () => gameRef.current?.dispose();
  }, []);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      setPower((p) => Math.max(0, p - (cameraView ? 1.5 : 0.55)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, cameraView]);

  useEffect(() => {
    if (status !== 'playing') return;
    const interval = window.setInterval(() => {
      if (!activeMonster) {
        gameRef.current?.spawnGeneratedMonster();
      } else {
        triggerHallucination('the active monster rewrote its own mesh');
      }
      setThreat((t) => Math.min(100, t + 12 * settings.difficulty));
    }, Math.max(6500, 14500 - settings.difficulty * 2500));
    return () => window.clearInterval(interval);
  }, [status, settings.difficulty, activeMonster]);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      setShiftElapsed((t) => t + 1);
      setThreat((t) => Math.min(100, t + (cameraView ? 0.4 : 0.9) * settings.difficulty));
      setGunCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, cameraView, settings.difficulty]);

  useEffect(() => {
    if (status !== 'playing') return;
    if (threat >= 100) {
      setThreat(58);
      if (!activeMonster) gameRef.current?.spawnGeneratedMonster();
      else gameRef.current?.enrageMonster();
    }
  }, [threat, status, activeMonster]);

  useEffect(() => {
    if (status !== 'playing') return;
    if (health <= 0) {
      setStatus('lost');
      gameRef.current?.setFrozen(true);
      addLog('Health reached zero. The hallucinations wrote you into the missing-person report.');
    }
    if (power <= 0) {
      setStatus('lost');
      gameRef.current?.setFrozen(true);
      addLog('Power reached zero. The cameras stayed on anyway. That is worse.');
    }
  }, [health, power, status]);

  useEffect(() => {
    gameRef.current?.setFov(settings.fov);
  }, [settings.fov]);

  useEffect(() => {
    if (status !== 'playing') return;
    const onActionKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      if (key === 'c') {
        event.preventDefault();
        collectEvidence();
      }
      if (key === 'f') {
        event.preventDefault();
        useGunAttack();
      }
      if (key === ' ') {
        event.preventDefault();
        useGunAttack();
      }
      if (key === 'x') {
        event.preventDefault();
        attemptExtract();
      }
    };
    window.addEventListener('keydown', onActionKey);
    return () => window.removeEventListener('keydown', onActionKey);
  }, [status, currentRoomName, completedObjectives, evidence, gunCooldown]);

  useEffect(() => {
    if (status !== 'playing') return;
  }, [status]);

  function addLog(text: string) {
    setEventLog((items) => [text, ...items].slice(0, 6));
  }

  function showHallucination(data: Hallucination, drain = true) {
    setHallucination(data);
    setScreenFx(data.visual);
    addLog(`${data.title}: ${data.message}`);
    gameRef.current?.applyHallucination(data.visual, data.severity, data.audio);
    if (drain) setHealth((h) => Math.max(0, h - Math.round(data.severity / 18)));
    window.setTimeout(() => {
      setHallucination(null);
      setScreenFx('idle');
    }, 5200);
  }

  function triggerHallucination(trigger: string) {
    const item = localHallucinations[Math.floor(Math.random() * localHallucinations.length)];
    showHallucination({
      ...item,
      message: `${item.message} Trigger: ${trigger}.`,
      severity: Math.min(92, item.severity + Math.floor(Math.random() * 15)),
    });
  }

  async function requestApiFlavor(trigger: string) {
    const room = gameRef.current?.getRoom() || currentRoomName;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 2200);
    try {
      const res = await fetch(`${API_URL}/hallucination`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room, sanity: Math.round(health), hour: 1, trigger }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`hallucination request failed: ${res.status}`);
      showHallucination((await res.json()) as Hallucination);
    } catch {
      triggerHallucination(trigger);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  const corruption = Math.max(0, 100 - health);
  const threatLabel = activeMonster ? 'FIGHT BACK' : health < 35 ? 'PROMPT BREACH' : threat > 72 ? 'MONSTER CLOSE' : cameraView ? 'CAMERA LIED' : 'GENERATING';

  function currentObjective() {
    return objectives.find((objective) => !completedObjectives.includes(objective.id));
  }

  function startShift() {
    setStatus('briefing');
    setHealth(100);
    setPower(100);
    setThreat(18);
    setEvidence(0);
    setScore(0);
    setActiveMonster(null);
    setDefeatedMonsters(0);
    setShiftElapsed(0);
    setCompletedObjectives([]);
    setHallucination(null);
    setScreenFx('boot');
    setEventLog(['Briefing loaded. The AI hallucinations are already moving.']);
    gameRef.current?.focusRoom('security office');
    gameRef.current?.setFrozen(true);
  }

  function beginShift() {
    setStatus('playing');
    setEventLog(['Shift started. Generate hallucination monsters, fight them, and survive.']);
    gameRef.current?.reset();
    gameRef.current?.focusRoom('security office');
    gameRef.current?.setFrozen(false);
    gameRef.current?.lockPointer();
    window.setTimeout(() => gameRef.current?.spawnGeneratedMonster(), 900);
    window.setTimeout(() => setScreenFx('idle'), 1200);
  }

  function collectEvidence() {
    if (activeMonster) {
      addLog('A generated monster is already active. Fight it first.');
      setThreat((t) => Math.min(100, t + 6));
      return;
    }
    setEvidence((value) => value + 1);
    setThreat((t) => Math.min(100, t + 20));
    gameRef.current?.spawnGeneratedMonster();
  }

  function useGunAttack() {
    if (gunCooldown > 0) {
      addLog(`Gun reloading for ${gunCooldown}s.`);
      return;
    }
    setGunCooldown(1);
    setPower((p) => Math.max(0, p - 2));
    const result = gameRef.current?.damageMonster(34);
    if (!result) setThreat((t) => Math.max(0, t - 24));
    setScreenFx('shadow_flash');
    window.setTimeout(() => setScreenFx('idle'), 450);
    addLog(result ? 'Bullet hit the generated bot.' : 'Shot fired into the hallucination static.');
  }

  function attemptExtract() {
    if (defeatedMonsters < targetDefeats) {
      addLog(`Extraction denied. Defeat ${targetDefeats - defeatedMonsters} more generated monsters.`);
      return;
    }
    if (currentRoomName !== 'security office') {
      addLog('Return to the security office to upload the evidence.');
      return;
    }
    setStatus('won');
    gameRef.current?.setFrozen(true);
  }

  return (
    <main className={`fx-${screenFx} ${cameraView ? 'cameraActive' : ''}`}>
      <div ref={mountRef} className="gameCanvas" />
      <div className="vfxLayer">
        <span className="vfxBar one" />
        <span className="vfxBar two" />
        <span className="vfxBar three" />
      </div>

      <div className="hud topLeft">
        <div className="brand">Hallucination Shift</div>
        <div className="nightStatus">
          <span>{status === 'playing' ? `BOTS ${defeatedMonsters}/${targetDefeats}` : '12 AM'}</span>
          <b>{threatLabel}</b>
        </div>
        <div className="meterRow"><span>Health</span><b>{Math.round(health)}%</b></div>
        <div className="meter"><i style={{ width: `${health}%` }} /></div>
        <div className="meterRow"><span>Power</span><b>{Math.round(power)}%</b></div>
        <div className="meter power"><i style={{ width: `${power}%` }} /></div>
        <div className="meterRow"><span>Corruption</span><b>{Math.round(corruption)}%</b></div>
        <div className="meter corruption"><i style={{ width: `${corruption}%` }} /></div>
        <div className="meterRow"><span>Threat</span><b>{Math.round(threat)}%</b></div>
        <div className="meter threat"><i style={{ width: `${threat}%` }} /></div>
        <div className="caseStats">
          <span>Room {currentRoomName}</span>
          <span>Time {Math.floor(shiftElapsed / 60)}:{String(shiftElapsed % 60).padStart(2, '0')}</span>
          <span>Defeated {defeatedMonsters}/{targetDefeats}</span>
        </div>
        <div className="backendLine">AI feed: <b className={aiOnline ? 'good' : 'bad'}>{aiOnline ? 'Live' : 'Fallback'}</b></div>
      </div>

      <div className="hud topRight">
        <div className="panelTitle">Night Console</div>
        <div>WASD: patrol</div>
        <div>Mouse: look</div>
        <div>E: cameras</div>
        <div>C: generate bot</div>
        <div>F / Space: shoot bot</div>
        <div>X: extract</div>
        <div>Generated monsters can attack. Fight them back.</div>
        <button
          className="panicButton"
          onClick={() => status === 'playing' && collectEvidence()}
        >
          Generate Bot
        </button>
        <button
          className="panicButton"
          onClick={() => status === 'playing' && useGunAttack()}
        >
          Shoot Bot
        </button>
        <button
          className="panicButton"
          onClick={() => status === 'playing' && attemptExtract()}
        >
          Extract
        </button>
      </div>

      <div className="crosshair"><span /></div>

      {cameraView && (
        <div className="cameraOverlay">
          <div className="cameraLabel">CAMERA FEED // Reality confidence: unstable</div>
          <div className="cameraGrid">
            <span>CAM 1A</span><span>CAM 1B</span><span>CAM 2A</span><span>CAM ??</span>
          </div>
        </div>
      )}

      {hallucination && (
        <div className={`hallucination severity${hallucination.severity > 65 ? 'High' : 'Low'}`}>
          <div className="source">Generated by {hallucination.source}</div>
          <h2>{hallucination.title}</h2>
          <p>{hallucination.message}</p>
        </div>
      )}

      <div className="logPanel">
        {eventLog.map((item, idx) => <div key={idx}>{item}</div>)}
      </div>

      {status === 'playing' && (
        <div className="objectivePanel monsterPanel">
          <div className="objectiveTitle">AI Hallucination Generated Bot</div>
          <div className="objectiveCurrent">
            {activeMonster ? `${activeMonster.name} // ${activeMonster.trait}` : 'No active monster // the house is generating one'}
          </div>
          {activeMonster ? (
            <div className="monsterHealth">
              <span>Monster Stability</span>
              <b>{Math.max(0, Math.round(activeMonster.health))}/{activeMonster.maxHealth}</b>
              <i style={{ width: `${Math.max(0, (activeMonster.health / activeMonster.maxHealth) * 100)}%` }} />
            </div>
          ) : (
            <div className="monsterHealth idle">
              <span>Generator Status</span>
              <b>Building a new wrong answer...</b>
              <i style={{ width: `${threat}%` }} />
            </div>
          )}
          <div className="objectiveList">
            <div className={defeatedMonsters >= 1 ? 'done' : ''}><b>{defeatedMonsters >= 1 ? 'DONE' : 'LOCKED'}</b><span>Destabilize the first generated bot</span></div>
            <div className={defeatedMonsters >= 3 ? 'done' : ''}><b>{defeatedMonsters >= 3 ? 'DONE' : 'LOCKED'}</b><span>Survive three unique bot builds</span></div>
            <div className={defeatedMonsters >= targetDefeats ? 'done' : ''}><b>{defeatedMonsters >= targetDefeats ? 'DONE' : 'OPEN'}</b><span>Defeat {targetDefeats} bots, then extract</span></div>
          </div>
        </div>
      )}

      {status === 'menu' && (
        <div className="screen centerScreen titleMenu">
          <h1>Hallucination House</h1>
          <p>
            A first-person horror game where the house procedurally generates AI hallucination monsters.
            Each monster gets a weird body, trait, health bar, and attack behavior. Fight them back, survive, then extract.
          </p>
          <div className="menuButtons">
            <button onClick={startShift}>Start Shift</button>
            <button onClick={() => setStatus('settings')}>Settings</button>
          </div>
          <p className="small">The monster bodies and attacks run locally. The API is not needed for the core game.</p>
        </div>
      )}

      {status === 'briefing' && (
        <div className="screen cutsceneScreen">
          <div className="cutscenePanel">
            <span>Night 1 // Hallucination Containment</span>
            <h1>Fight The Generated Monsters</h1>
            <p>
              The house is generating monsters from bad prompts, fake citations, and impossible camera feeds.
              They generate as random 3D bodies, stalk you, attack when close, and can be destabilized with bullets.
            </p>
            <p className="small">F or Space damages active monsters. Cameras slow generation but drain power. Defeat five monsters and return to the office to extract.</p>
            <button onClick={beginShift}>Enter House</button>
          </div>
        </div>
      )}

      {status === 'settings' && (
        <div className="screen centerScreen menuScreen">
          <h1>Settings</h1>
          <div className="settingsGrid">
            <label>FOV <input type="range" min="62" max="98" step="1" value={settings.fov} onChange={(e) => setSettings((s) => ({ ...s, fov: Number(e.target.value) }))} /></label>
            <label>Difficulty <input type="range" min="0.7" max="1.8" step="0.1" value={settings.difficulty} onChange={(e) => setSettings((s) => ({ ...s, difficulty: Number(e.target.value) }))} /></label>
          </div>
          <p className="small">Controls: WASD move, mouse look, E cameras, F/Space shoot, buttons collect/extract.</p>
          <button onClick={() => setStatus('menu')}>Back</button>
        </div>
      )}

      {status === 'playing' && !locked && (
        <div className="screen clickScreen" onClick={() => gameRef.current?.lockPointer()}>
          Click to capture mouse and continue the shift.
        </div>
      )}

      {status === 'won' && (
        <div className="screen centerScreen win">
          <h1>Evidence Uploaded</h1>
          <p>You defeated enough generated hallucination monsters to prove the house is broken. The report is now arguing with your antivirus.</p>
          <button onClick={() => setStatus('menu')}>Main Menu</button>
        </div>
      )}

      {status === 'lost' && (
        <div className="screen centerScreen lose">
          <h1>Shift Failed</h1>
          <p>The hallucination monsters generated a version of you that clocked out first.</p>
          <button onClick={startShift}>Retry Shift</button>
          <button onClick={() => setStatus('menu')}>Main Menu</button>
        </div>
      )}
    </main>
  );
}

function createGame(container: HTMLDivElement, callbacks: {
  onLockChange: (locked: boolean) => void;
  onCameraChange: (active: boolean) => void;
  onRoomChange: (room: string) => void;
  onJumpscare: () => void;
  onMonsterSpawn: (monster: GeneratedMonsterInfo) => void;
  onMonsterDamaged: (monster: GeneratedMonsterInfo) => void;
  onMonsterAttack: (monster: GeneratedMonsterInfo) => void;
  onMonsterDefeated: (monster: GeneratedMonsterInfo) => void;
}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050507);
  scene.fog = new THREE.Fog(0x050507, 7, 34);

  const camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
  camera.position.set(0, 1.7, 6);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  container.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x3f4658, 0.48);
  scene.add(ambient);

  const flashlight = new THREE.SpotLight(0xa7fff0, 28, 22, Math.PI / 7, 0.45, 1.4);
  flashlight.position.copy(camera.position);
  flashlight.target.position.set(0, 1.7, -1);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(1024, 1024);
  scene.add(flashlight, flashlight.target);

  scene.add(camera);
  const weaponGroup = new THREE.Group();
  const gunBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.18, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x11131a, roughness: 0.34, metalness: 0.55 }),
  );
  gunBody.position.set(0.32, -0.26, -0.58);
  const gunBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.46, 12),
    new THREE.MeshStandardMaterial({ color: 0x232735, roughness: 0.28, metalness: 0.7 }),
  );
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0.32, -0.21, -0.9);
  const gunGrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.32, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x08090d, roughness: 0.6, metalness: 0.25 }),
  );
  gunGrip.position.set(0.32, -0.45, -0.48);
  gunGrip.rotation.x = -0.28;
  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 0.42, 8),
    new THREE.MeshBasicMaterial({ color: 0xffdf5a, transparent: true, opacity: 0, depthWrite: false }),
  );
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0.32, -0.21, -1.16);
  weaponGroup.add(gunBody, gunBarrel, gunGrip, muzzleFlash);
  camera.add(weaponGroup);

  const redLight = new THREE.PointLight(0xff1744, 0.8, 18);
  redLight.position.set(-8, 2.2, -9);
  scene.add(redLight);

  const objects: THREE.Object3D[] = [];
  const clock = new THREE.Clock();
  const audio = createAudioEngine();
  const keys = new Set<string>();
  let yaw = 0;
  let pitch = 0;
  let frozen = true;
  let cameraMode = false;
  let currentRoom = 'security office';
  let visualEffect = '';
  let effectTimer = 0;
  let jumpscareCooldown = 0;
  let stepTimer = 0;
  let muzzleTimer = 0;

  function makeCanvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    draw(ctx, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  function makeLabelTexture(label: string, color = '#7dffda') {
    return makeCanvasTexture((ctx, size) => {
      ctx.fillStyle = '#071012';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(125,255,218,.65)';
      ctx.lineWidth = 12;
      ctx.strokeRect(18, 18, size - 36, size - 36);
      ctx.fillStyle = color;
      ctx.font = '900 64px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, size / 2, size / 2);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (let y = 0; y < size; y += 18) ctx.fillRect(0, y, size, 3);
    });
  }

  const checkerTexture = makeCanvasTexture((ctx, size) => {
    const cell = size / 8;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#111218' : '#222530';
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }
  });
  checkerTexture.repeat.set(8, 12);

  const staticTexture = makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = '#021315';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2200; i++) {
      const v = Math.floor(90 + Math.random() * 165);
      ctx.fillStyle = `rgba(${v},255,225,${Math.random() * 0.45})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 7, 1 + Math.random() * 5);
    }
    ctx.fillStyle = 'rgba(255,40,95,.55)';
    ctx.font = '900 48px Arial';
    ctx.fillText('NO INPUT / TOO MUCH INPUT', 34, size - 52);
  });

  const materials = {
    wall: new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.86, metalness: 0.08 }),
    floor: new THREE.MeshStandardMaterial({ map: checkerTexture, color: 0x8c91a0, roughness: 0.92 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x2e323e, roughness: 0.65, metalness: 0.25 }),
    monitor: new THREE.MeshStandardMaterial({ map: staticTexture, color: 0x5fffe5, emissive: 0x00ffaa, emissiveIntensity: 0.95 }),
    red: new THREE.MeshStandardMaterial({ color: 0x35070b, emissive: 0xff0033, emissiveIntensity: 0.45, roughness: 0.62 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe4bf45, emissive: 0xffcc33, emissiveIntensity: 0.18, roughness: 0.55 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.75, metalness: 0.45 }),
    glowPink: new THREE.MeshStandardMaterial({ color: 0xff4c91, emissive: 0xff006f, emissiveIntensity: 1.4, roughness: 0.42 }),
    glowCyan: new THREE.MeshStandardMaterial({ color: 0x69fff0, emissive: 0x00ffd0, emissiveIntensity: 1.25, roughness: 0.38 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xd7d0b4, roughness: 0.7 }),
  };

  function box(name: string, pos: [number, number, number], scale: [number, number, number], mat: THREE.Material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(scale[0], scale[1], scale[2]), mat);
    mesh.position.set(...pos);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    objects.push(mesh);
    return mesh;
  }

  box('floor', [0, -0.05, -8], [24, 0.1, 34], materials.floor);
  box('ceiling', [0, 4, -8], [24, 0.12, 34], materials.trim);
  box('back wall', [0, 2, -25], [24, 4, 0.3], materials.wall);
  box('front wall', [0, 2, 9], [24, 4, 0.3], materials.wall);
  box('left wall', [-12, 2, -8], [0.3, 4, 34], materials.wall);
  box('right wall', [12, 2, -8], [0.3, 4, 34], materials.wall);

  // Corridors and office props
  box('security desk', [0, 0.75, 4.2], [5.2, 1.1, 1.4], materials.trim);
  box('desk lip', [0, 1.35, 3.45], [5.7, 0.18, 0.18], materials.yellow);
  box('monitor A', [-1.6, 1.65, 3.6], [1.3, 0.85, 0.12], materials.monitor);
  box('monitor B', [0, 1.7, 3.5], [1.3, 0.9, 0.12], materials.monitor);
  box('monitor C', [1.6, 1.65, 3.6], [1.3, 0.85, 0.12], materials.monitor);
  box('keyboard', [0, 1.36, 4.05], [2.7, 0.08, 0.5], materials.cable);
  box('coffee of dread', [2.25, 1.55, 4.1], [0.42, 0.55, 0.42], materials.red);

  const camSignMat = new THREE.MeshStandardMaterial({ map: makeLabelTexture('CAM 1A'), emissive: 0x00ffaa, emissiveIntensity: 0.55 });
  const promptSignMat = new THREE.MeshStandardMaterial({ map: makeLabelTexture('PROMPT', '#ffec7d'), emissive: 0xffcc33, emissiveIntensity: 0.4 });
  const errorSignMat = new THREE.MeshStandardMaterial({ map: makeLabelTexture('404', '#ff6f9f'), emissive: 0xff006f, emissiveIntensity: 0.55 });
  box('camera room sign', [-8, 2.7, -8], [2.6, 0.55, 0.12], camSignMat);
  box('storage sign', [8, 2.7, -15], [2.6, 0.55, 0.12], promptSignMat);
  box('citation closet sign', [0, 2.55, -23.5], [2.4, 0.55, 0.12], errorSignMat);

  const roomLabelMats = [
    new THREE.MeshStandardMaterial({ map: makeLabelTexture('PANTRY', '#ffec7d'), emissive: 0xffcc33, emissiveIntensity: 0.35 }),
    new THREE.MeshStandardMaterial({ map: makeLabelTexture('DATA', '#7dffda'), emissive: 0x00ffaa, emissiveIntensity: 0.35 }),
    new THREE.MeshStandardMaterial({ map: makeLabelTexture('DOCK', '#ff6f9f'), emissive: 0xff006f, emissiveIntensity: 0.35 }),
  ];
  box('prompt pantry wall a', [-5.8, 2, -12.5], [0.25, 3.2, 5.6], materials.wall);
  box('prompt pantry wall b', [-9.6, 2, -12.5], [0.25, 3.2, 5.6], materials.wall);
  box('prompt pantry sign', [-7.7, 2.45, -9.7], [2.3, 0.48, 0.1], roomLabelMats[0]);
  box('dataset rack 1', [6.2, 1.15, -10.2], [1.3, 2.25, 0.55], materials.glowCyan);
  box('dataset rack 2', [8.2, 1.15, -10.2], [1.3, 2.25, 0.55], materials.glowCyan);
  box('dataset sign', [7.2, 2.75, -8.2], [2.3, 0.48, 0.1], roomLabelMats[1]);
  box('citation shelf left', [-3.3, 1.5, -21.8], [0.7, 2.8, 3.8], materials.paper);
  box('citation shelf right', [3.3, 1.5, -21.8], [0.7, 2.8, 3.8], materials.paper);
  box('impossible dock pallet', [7.8, 0.45, -22.3], [3.6, 0.85, 2.2], materials.yellow);
  box('impossible dock sign', [7.8, 2.6, -20.3], [2.3, 0.48, 0.1], roomLabelMats[2]);

  for (let i = 0; i < 8; i++) {
    box(`hall rib ${i}`, [-6 + i * 1.7, 2.1, -5], [0.1, 3.8, 0.2], materials.trim);
    box(`right hall rib ${i}`, [-6 + i * 1.7, 2.1, -16], [0.1, 3.8, 0.2], materials.trim);
    box(`ceiling cable ${i}`, [-5.5 + i * 1.6, 3.72, -10.5], [0.12, 0.12, 11.5], materials.cable);
    box(`floor warning ${i}`, [-8.7 + i * 2.5, 0.02, -1.2], [1.1, 0.035, 0.18], i % 2 ? materials.yellow : materials.red);
  }

  box('left door', [-9.5, 1.8, 1.4], [2.0, 3.5, 0.28], materials.red);
  box('right door', [9.5, 1.8, 1.4], [2.0, 3.5, 0.28], materials.red);
  box('left door teeth top', [-9.5, 3.68, 1.2], [2.2, 0.18, 0.32], materials.yellow);
  box('left door teeth bottom', [-9.5, -0.02, 1.2], [2.2, 0.18, 0.32], materials.yellow);
  box('right door teeth top', [9.5, 3.68, 1.2], [2.2, 0.18, 0.32], materials.yellow);
  box('right door teeth bottom', [9.5, -0.02, 1.2], [2.2, 0.18, 0.32], materials.yellow);

  const fanGroup = new THREE.Group();
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.18, 24), materials.cable);
  fanHub.rotation.x = Math.PI / 2;
  fanGroup.add(fanHub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1.3), materials.trim);
    blade.position.z = 0.62;
    blade.rotation.y = i * Math.PI / 2;
    fanGroup.add(blade);
  }
  fanGroup.position.set(0, 3.82, 1.1);
  scene.add(fanGroup);

  const ghostGroup = new THREE.Group();
  const ghostBody = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, emissive: 0x99ffee, emissiveIntensity: 1.2 }));
  ghostGroup.add(ghostBody);
  ghostGroup.position.set(0, 2, -16);
  ghostGroup.visible = false;
  scene.add(ghostGroup);

  type MonsterRig = {
    id: string;
    name: string;
    trait: string;
    group: THREE.Group;
    home: THREE.Vector3;
    phase: number;
    anger: number;
    health: number;
    maxHealth: number;
    attackCooldown: number;
    hitFlash: number;
    healthFill: THREE.Mesh;
    healthBar: THREE.Group;
    generated: boolean;
    eyes: THREE.Mesh[];
    shards: THREE.Mesh[];
  };

  const monsters: MonsterRig[] = [];
  const damageFloaters: { mesh: THREE.Mesh; ttl: number; velocity: THREE.Vector3 }[] = [];
  const bulletTracers: { mesh: THREE.Mesh; ttl: number }[] = [];

  function monsterInfo(monster: MonsterRig): GeneratedMonsterInfo {
    return {
      id: monster.id,
      name: monster.name,
      health: monster.health,
      maxHealth: monster.maxHealth,
      trait: monster.trait,
    };
  }

  function createMonster(name: string, color: number, home: THREE.Vector3, phase: number, generated = false, trait = 'patrols the hallway') {
    const group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.22, emissive: color, emissiveIntensity: 0.18 });
    const wire = new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.28 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.45, 0.55), skin);
    body.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.68), skin);
    head.position.y = 2.05;
    head.rotation.z = phase * 0.18;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.035, 8, 28), wire);
    halo.position.y = 2.48;
    halo.rotation.x = Math.PI / 2;
    group.add(body, head, halo);

    const eyes: THREE.Mesh[] = [];
    [-0.24, 0.24].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.08), eyeMat);
      eye.position.set(x, 2.08, 0.38);
      eyes.push(eye);
      group.add(eye);
    });

    const shards: THREE.Mesh[] = [];
    const words = ['TRUE?', 'AS AN AI', 'SOURCE?', 'CONFIDENT', '404'];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshStandardMaterial({
        map: makeLabelTexture(words[i], i % 2 ? '#ffec7d' : '#7dffda'),
        emissive: i % 2 ? 0xffcc33 : 0x00ffaa,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.82,
      });
      const shard = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.035), mat);
      shard.position.set(Math.sin(i * 1.7) * 0.95, 1.25 + i * 0.25, Math.cos(i * 1.4) * 0.52);
      shard.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      shards.push(shard);
      group.add(shard);
    }

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 0.2), skin);
    leftArm.position.set(-0.78, 1.12, 0);
    leftArm.rotation.z = 0.45;
    const rightArm = leftArm.clone();
    rightArm.position.x = 0.78;
    rightArm.rotation.z = -0.45;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.28), skin);
    legs.position.y = 0.18;
    group.add(leftArm, rightArm, legs);

    const healthBar = new THREE.Group();
    const healthBack = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.14, 0.035),
      new THREE.MeshBasicMaterial({ color: 0x160107, transparent: true, opacity: 0.86 }),
    );
    const healthFill = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.08, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x63ffe2, transparent: true, opacity: 0.96 }),
    );
    healthFill.position.z = 0.012;
    healthBar.add(healthBack, healthFill);
    healthBar.position.y = 3.08;
    healthBar.visible = generated;
    group.add(healthBar);

    group.name = name;
    group.position.copy(home);
    group.visible = true;
    scene.add(group);
    const maxHealth = generated ? 90 + Math.floor(Math.random() * 45) : 100;
    const rig = {
      id: `${name.toLowerCase().replace(/\s+/g, '-')}-${Math.floor(Math.random() * 99999)}`,
      name,
      trait,
      group,
      home,
      phase,
      anger: generated ? 0.8 : 0,
      health: maxHealth,
      maxHealth,
      attackCooldown: 2.5,
      hitFlash: 0,
      healthFill,
      healthBar,
      generated,
      eyes,
      shards,
    };
    monsters.push(rig);
    return rig;
  }

  function makeDamageTexture(text: string) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '900 44px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#120005';
    ctx.strokeText(text, 128, 48);
    ctx.fillStyle = '#ffdf5a';
    ctx.fillText(text, 128, 48);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function spawnDamageFloater(amount: number, position: THREE.Vector3) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshBasicMaterial({ map: makeDamageTexture(`-${amount}`), transparent: true, depthWrite: false }),
    );
    mesh.position.copy(position).add(new THREE.Vector3(0, 2.35, 0));
    scene.add(mesh);
    damageFloaters.push({ mesh, ttl: 0.85, velocity: new THREE.Vector3((Math.random() - 0.5) * 0.32, 1.35, 0) });
  }

  function spawnBulletTracer(targetPosition?: THREE.Vector3) {
    const start = new THREE.Vector3(0.32, -0.21, -1.08).applyMatrix4(camera.matrixWorld);
    const fallback = new THREE.Vector3(0, 0, -16).applyMatrix4(camera.matrixWorld);
    const end = targetPosition ? targetPosition.clone().add(new THREE.Vector3(0, 1.45, 0)) : fallback;
    const direction = end.clone().sub(start);
    const length = Math.max(0.4, direction.length());
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.006, length, 8),
      new THREE.MeshBasicMaterial({ color: 0xffdf5a, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    scene.add(mesh);
    bulletTracers.push({ mesh, ttl: 0.16 });
    muzzleTimer = 0.12;
    weaponGroup.position.z = 0.08;
    weaponGroup.rotation.x = 0.08;
    audio.gunshot();
  }

  createMonster('Token Mimic', 0xff4c91, new THREE.Vector3(-6.4, 0, -11.5), 0.1);
  createMonster('Citation Eater', 0x59f0ff, new THREE.Vector3(6.8, 0, -17.5), 1.6);
  createMonster('Prompt Rot', 0xffd34d, new THREE.Vector3(0, 0, -23), 3.2);

  function createGeneratedMonster() {
    const name = `${monsterPrefixes[Math.floor(Math.random() * monsterPrefixes.length)]} ${monsterBodies[Math.floor(Math.random() * monsterBodies.length)]}`;
    const trait = monsterTraits[Math.floor(Math.random() * monsterTraits.length)];
    const color = new THREE.Color().setHSL(Math.random(), 0.88, 0.58).getHex();
    const angle = Math.random() * Math.PI * 2;
    const distance = 8 + Math.random() * 8;
    const home = new THREE.Vector3(Math.sin(angle) * distance, 0, -8 - Math.random() * 15);
    home.x = Math.max(-9.5, Math.min(9.5, home.x));
    home.z = Math.max(-23, Math.min(4, home.z));
    const rig = createMonster(name, color, home, Math.random() * 6, true, trait);
    const extraParts = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < extraParts; i++) {
      const geometry = i % 3 === 0
        ? new THREE.ConeGeometry(0.16 + Math.random() * 0.18, 0.7 + Math.random() * 0.7, 5)
        : i % 3 === 1
          ? new THREE.TorusGeometry(0.18 + Math.random() * 0.2, 0.035, 6, 14)
          : new THREE.BoxGeometry(0.16 + Math.random() * 0.34, 0.16 + Math.random() * 0.7, 0.16 + Math.random() * 0.34);
      const part = new THREE.Mesh(geometry, materials.glowPink);
      part.position.set(Math.sin(i * 2.1) * (0.7 + Math.random() * 0.7), 0.7 + Math.random() * 1.8, Math.cos(i) * 0.45);
      part.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      rig.group.add(part);
    }
    callbacks.onMonsterSpawn(monsterInfo(rig));
    visualEffect = 'red_static';
    effectTimer = 2.2;
    return rig;
  }

  const textPanels: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const panel = box(`paper ${i}`, [Math.random() * 16 - 8, 1.2 + Math.random() * 2, -6 - Math.random() * 16], [0.8, 0.05, 0.55], materials.paper) as THREE.Mesh;
    panel.rotation.set(Math.random(), Math.random(), Math.random());
    panel.visible = false;
    textPanels.push(panel);
  }

  const sparkGeometry = new THREE.BufferGeometry();
  const sparkPositions = new Float32Array(180 * 3);
  for (let i = 0; i < sparkPositions.length; i += 3) {
    sparkPositions[i] = Math.random() * 22 - 11;
    sparkPositions[i + 1] = Math.random() * 3.6 + 0.2;
    sparkPositions[i + 2] = -24 + Math.random() * 31;
  }
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparks = new THREE.Points(
    sparkGeometry,
    new THREE.PointsMaterial({
      color: 0xffdf5a,
      size: 0.055,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(sparks);

  const errorGlyphs: THREE.Mesh[] = [];
  ['NULL', '404', 'SOURCE?', 'I SAW YOU', 'TOKEN LIMIT', 'REAL?'].forEach((label, i) => {
    const mat = new THREE.MeshStandardMaterial({
      map: makeLabelTexture(label, i % 2 ? '#ffec7d' : '#ff6f9f'),
      emissive: i % 2 ? 0xffcc33 : 0xff006f,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0,
    });
    const glyph = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 0.035), mat);
    glyph.position.set(Math.sin(i * 1.8) * 7, 1.2 + (i % 3) * 0.75, -5 - i * 2.8);
    glyph.rotation.set(0.2, i * 0.5, -0.1);
    glyph.visible = false;
    scene.add(glyph);
    errorGlyphs.push(glyph);
  });

  const onResize = () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener('resize', onResize);

  document.addEventListener('pointerlockchange', () => {
    callbacks.onLockChange(document.pointerLockElement === renderer.domElement);
  });

  const onMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement || frozen) return;
    yaw -= event.movementX * 0.0025;
    pitch -= event.movementY * 0.0025;
    pitch = Math.max(-1.2, Math.min(1.2, pitch));
  };
  document.addEventListener('mousemove', onMouseMove);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 'e') {
      cameraMode = !cameraMode;
      callbacks.onCameraChange(cameraMode);
      visualEffect = cameraMode ? 'red_static' : visualEffect;
      effectTimer = cameraMode ? Math.max(effectTimer, 0.6) : effectTimer;
      audio.cameraToggle(cameraMode);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function updateRoom() {
    const p = camera.position;
    let next = 'security office';
    if (p.z < -13 && p.x > 3) next = 'storage corridor';
    else if (p.z < -10 && p.x < -3) next = 'camera room';
    else if (p.z < -8) next = 'north hall';
    else if (Math.abs(p.x) > 7 && p.z < 4) next = 'side checkpoint';
    if (next !== currentRoom) {
      currentRoom = next;
      callbacks.onRoomChange(next);
    }
  }

  function applyMovement(dt: number) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    if (frozen || document.pointerLockElement !== renderer.domElement) return;
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const dir = new THREE.Vector3();
    if (keys.has('w')) dir.add(forward);
    if (keys.has('s')) dir.sub(forward);
    if (keys.has('d')) dir.add(right);
    if (keys.has('a')) dir.sub(right);
    if (dir.lengthSq() > 0) {
      dir.normalize().multiplyScalar(dt * (cameraMode ? 1.5 : 4.2));
      camera.position.add(dir);
      camera.position.x = Math.max(-10.6, Math.min(10.6, camera.position.x));
      camera.position.z = Math.max(-23.5, Math.min(7.6, camera.position.z));
      stepTimer -= dt;
      camera.position.y = 1.7 + Math.sin(clock.elapsedTime * 10) * (cameraMode ? 0.015 : 0.035);
      if (stepTimer <= 0) {
        stepTimer = cameraMode ? 0.62 : 0.38;
        audio.step();
      }
    } else {
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.7, 12, dt);
      stepTimer = Math.min(stepTimer, 0.08);
    }
  }

  function updateEffects(dt: number, elapsed: number) {
    fanGroup.rotation.y += dt * 9;
    const fxStrength = THREE.MathUtils.damp(
      (sparks.material as THREE.PointsMaterial).opacity,
      effectTimer > 0 || cameraMode ? 0.75 : 0,
      3.5,
      dt,
    );
    (sparks.material as THREE.PointsMaterial).opacity = fxStrength;
    sparks.rotation.y += dt * (0.04 + fxStrength * 0.2);
    sparks.rotation.z = Math.sin(elapsed * 0.7) * 0.04;
    errorGlyphs.forEach((glyph, i) => {
      const visible = effectTimer > 0 && (visualEffect === 'text_bleed' || visualEffect === 'red_static' || visualEffect === 'camera_clone' || visualEffect === 'face_wall');
      glyph.visible = visible;
      const mat = glyph.material as THREE.MeshStandardMaterial;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, visible ? 0.76 : 0, 4, dt);
      glyph.rotation.y += dt * (0.45 + i * 0.05);
      glyph.position.y += Math.sin(elapsed * 2.2 + i) * 0.006;
    });
    if (jumpscareCooldown > 0) jumpscareCooldown -= dt;
    if (Math.random() < 0.002 && jumpscareCooldown <= 0 && !frozen) {
      jumpscareCooldown = 12;
      ghostGroup.visible = true;
      ghostGroup.position.set(camera.position.x + Math.sin(yaw) * 1.5, 1.9, camera.position.z - 3.2);
      audio.jumpscare();
      callbacks.onJumpscare();
      window.setTimeout(() => { ghostGroup.visible = false; }, 900);
    }

    monsters.forEach((monster, i) => {
      if (monster.attackCooldown > 0) monster.attackCooldown -= dt;
      if (monster.hitFlash > 0) monster.hitFlash = Math.max(0, monster.hitFlash - dt * 2.9);
      const active = monster.generated ? 1 : effectTimer > 0 ? 1 : 0;
      const desiredAnger = active ? 1 : 0.12;
      monster.anger = THREE.MathUtils.damp(monster.anger, desiredAnger, 2.4, dt);
      const behind = new THREE.Vector3(0, 0, monster.generated ? -1.8 : -2.8 - i * 1.4).applyEuler(camera.rotation);
      behind.y = 0;
      const stalkTarget = new THREE.Vector3(camera.position.x + behind.x, 0, camera.position.z + behind.z);
      const homeTarget = monster.home.clone();
      homeTarget.y = Math.sin(elapsed * 1.8 + monster.phase) * 0.12;
      const targetPosition = monster.generated ? stalkTarget : stalkTarget.lerp(monster.home, 0.45);
      monster.group.position.lerp(active ? targetPosition : homeTarget, dt * (monster.generated ? 0.32 + monster.anger * 0.22 : active ? 0.72 : 0.35));
      monster.group.lookAt(camera.position.x, 1.25, camera.position.z);
      const wobble = 1 + Math.sin(elapsed * (5.5 + i) + monster.phase) * 0.03 + monster.anger * 0.12;
      const hitPulse = monster.hitFlash * 0.5;
      monster.group.scale.set(wobble + hitPulse, 1 + monster.anger * 0.18 + hitPulse, wobble + hitPulse);
      if (monster.generated) {
        const healthPct = Math.max(0, Math.min(1, monster.health / monster.maxHealth));
        monster.healthBar.visible = monster.group.visible && monster.health > 0;
        monster.healthBar.quaternion.copy(camera.quaternion);
        monster.healthBar.scale.setScalar(1 + monster.hitFlash * 0.45);
        monster.healthFill.scale.x = Math.max(0.001, healthPct);
        monster.healthFill.position.x = -0.74 * (1 - healthPct);
        (monster.healthFill.material as THREE.MeshBasicMaterial).color.setHex(
          healthPct > 0.55 ? 0x63ffe2 : healthPct > 0.25 ? 0xffdf5a : 0xff315f,
        );
        const distanceToPlayer = monster.group.position.distanceTo(new THREE.Vector3(camera.position.x, 0, camera.position.z));
        if (distanceToPlayer < 2.05 && monster.attackCooldown <= 0 && !frozen) {
          monster.attackCooldown = 2.6;
          audio.jumpscare();
          visualEffect = 'face_wall';
          effectTimer = Math.max(effectTimer, 1.8);
          callbacks.onMonsterAttack(monsterInfo(monster));
        }
      }
      monster.eyes.forEach((eye, eyeIndex) => {
        eye.scale.x = 1 + Math.sin(elapsed * 18 + eyeIndex + monster.phase) * 0.35;
        eye.visible = Math.sin(elapsed * (7 + monster.anger * 13) + eyeIndex) > -0.72;
      });
      monster.shards.forEach((shard, shardIndex) => {
        shard.rotation.x += dt * (0.7 + shardIndex * 0.16 + monster.anger);
        shard.rotation.y += dt * (0.5 + monster.anger * 1.4);
        shard.position.y += Math.sin(elapsed * 2.6 + shardIndex) * 0.004;
      });
    });

    for (let i = damageFloaters.length - 1; i >= 0; i--) {
      const floater = damageFloaters[i];
      floater.ttl -= dt;
      floater.mesh.position.addScaledVector(floater.velocity, dt);
      floater.mesh.quaternion.copy(camera.quaternion);
      const material = floater.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, floater.ttl / 0.85);
      floater.mesh.scale.setScalar(1 + (1 - material.opacity) * 0.35);
      if (floater.ttl <= 0) {
        scene.remove(floater.mesh);
        floater.mesh.geometry.dispose();
        material.map?.dispose();
        material.dispose();
        damageFloaters.splice(i, 1);
      }
    }

    for (let i = bulletTracers.length - 1; i >= 0; i--) {
      const tracer = bulletTracers[i];
      tracer.ttl -= dt;
      const material = tracer.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, tracer.ttl / 0.16);
      if (tracer.ttl <= 0) {
        scene.remove(tracer.mesh);
        tracer.mesh.geometry.dispose();
        material.dispose();
        bulletTracers.splice(i, 1);
      }
    }

    if (muzzleTimer > 0) muzzleTimer = Math.max(0, muzzleTimer - dt);
    (muzzleFlash.material as THREE.MeshBasicMaterial).opacity = muzzleTimer > 0 ? muzzleTimer / 0.12 : 0;
    muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.45);
    weaponGroup.position.z = THREE.MathUtils.damp(weaponGroup.position.z, 0, 16, dt);
    weaponGroup.rotation.x = THREE.MathUtils.damp(weaponGroup.rotation.x, 0, 18, dt);

    if (effectTimer > 0) {
      effectTimer -= dt;
      scene.fog!.near = visualEffect === 'warped_hall' ? 2 : 5 + Math.sin(elapsed * 18) * 1.2;
      redLight.intensity = 1.5 + Math.sin(elapsed * 20) * 0.7;
      if (visualEffect === 'paper_swarm') {
        textPanels.forEach((p, i) => {
          p.visible = true;
          p.rotation.x += dt * (1 + i * 0.1);
          p.rotation.y += dt * 1.2;
          p.position.y += Math.sin(elapsed * 2 + i) * 0.01;
        });
      }
      if (visualEffect === 'door_pulse') {
        const leftDoor = scene.getObjectByName('left door');
        const rightDoor = scene.getObjectByName('right door');
        const pulse = 1 + Math.sin(elapsed * 28) * 0.45;
        if (leftDoor) leftDoor.scale.z = pulse;
        if (rightDoor) rightDoor.scale.z = 1 + Math.cos(elapsed * 24) * 0.35;
      }
      if (visualEffect === 'camera_clone' || visualEffect === 'shadow_flash' || visualEffect === 'face_wall' || visualEffect === 'text_bleed') {
        ghostGroup.visible = Math.sin(elapsed * 20) > 0;
        ghostGroup.position.set(Math.sin(elapsed) * 4, 2, -10 - Math.cos(elapsed) * 5);
      }
    } else {
      scene.fog!.near = 7;
      redLight.intensity = 0.8;
      textPanels.forEach((p) => { p.visible = false; });
      ghostGroup.visible = false;
      const leftDoor = scene.getObjectByName('left door');
      const rightDoor = scene.getObjectByName('right door');
      if (leftDoor) leftDoor.scale.z = 1;
      if (rightDoor) rightDoor.scale.z = 1;
    }

    if (cameraMode) {
      ambient.intensity = 0.2;
      flashlight.intensity = 8 + Math.sin(elapsed * 14) * 4;
    } else {
      ambient.intensity = 0.55;
    }

    flashlight.position.copy(camera.position);
    const target = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation).add(camera.position);
    flashlight.target.position.copy(target);
    ghostGroup.rotation.y += dt * 1.3;
  }

  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    applyMovement(dt);
    updateRoom();
    updateEffects(dt, elapsed);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
  animate();

  return {
    lockPointer() {
      audio.unlock();
      renderer.domElement.requestPointerLock();
    },
    setFrozen(value: boolean) {
      frozen = value;
    },
    getRoom() {
      return currentRoom;
    },
    spawnGeneratedMonster() {
      const existing = monsters.find((monster) => monster.generated && monster.health > 0 && monster.group.visible);
      if (existing) return monsterInfo(existing);
      return monsterInfo(createGeneratedMonster());
    },
    damageMonster(amount: number) {
      const monster = monsters.find((item) => item.generated && item.health > 0 && item.group.visible);
      spawnBulletTracer(monster?.group.position);
      if (!monster) return null;
      monster.health = Math.max(0, monster.health - amount);
      monster.anger = Math.min(1.8, monster.anger + 0.18);
      monster.hitFlash = 0.35;
      monster.attackCooldown = Math.max(monster.attackCooldown, 0.45);
      spawnDamageFloater(amount, monster.group.position.clone());
      monster.group.scale.multiplyScalar(1.08);
      visualEffect = 'shadow_flash';
      effectTimer = Math.max(effectTimer, 0.8);
      if (monster.health <= 0) {
        monster.healthBar.visible = false;
        monster.group.visible = false;
        callbacks.onMonsterDefeated(monsterInfo(monster));
      } else {
        callbacks.onMonsterDamaged(monsterInfo(monster));
      }
      return monsterInfo(monster);
    },
    enrageMonster() {
      const monster = monsters.find((item) => item.generated && item.health > 0 && item.group.visible);
      if (!monster) {
        return monsterInfo(createGeneratedMonster());
      }
      monster.anger = 1.8;
      monster.attackCooldown = Math.min(monster.attackCooldown, 0.6);
      callbacks.onMonsterDamaged(monsterInfo(monster));
      return monsterInfo(monster);
    },
    focusRoom(room: string) {
      const targets: Record<string, [number, number, number]> = {
        'security office': [0, 1.7, 5.8],
        'prompt pantry': [-7.6, 1.7, -9.3],
        'dataset storage': [7.2, 1.7, -8.8],
        'citation closet': [0, 1.7, -20.5],
        'north hall': [0, 1.7, -12.2],
        'loading dock of impossible facts': [7.8, 1.7, -20.4],
      };
      camera.position.set(...(targets[room] || targets['security office']));
      currentRoom = room;
      callbacks.onRoomChange(room);
    },
    setFov(value: number) {
      camera.fov = value;
      camera.updateProjectionMatrix();
    },
    applyHallucination(visual: string, severity: number, sound = 'whisper') {
      visualEffect = visual;
      effectTimer = 2.5 + severity / 20;
      audio.hallucination(sound, severity);
    },
    reset() {
      audio.unlock();
      camera.position.set(0, 1.7, 6);
      yaw = 0;
      pitch = 0;
      cameraMode = false;
      callbacks.onCameraChange(false);
      visualEffect = '';
      effectTimer = 0;
      frozen = false;
    },
    dispose() {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      container.removeChild(renderer.domElement);
      audio.stop();
      renderer.dispose();
    },
  };
}

createRoot(document.getElementById('root')!).render(<App />);
