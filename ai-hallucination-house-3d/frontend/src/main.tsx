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

type GameStatus = 'menu' | 'playing' | 'won' | 'lost';

const API_URL = 'http://127.0.0.1:8000';

const rooms = [
  'security office',
  'north hall',
  'prompt pantry',
  'dataset storage',
  'citation closet',
  'loading dock of impossible facts',
];

function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const [status, setStatus] = useState<GameStatus>('menu');
  const [locked, setLocked] = useState(false);
  const [sanity, setSanity] = useState(100);
  const [power, setPower] = useState(100);
  const [hour, setHour] = useState(12);
  const [aiOnline, setAiOnline] = useState(false);
  const [cameraView, setCameraView] = useState(false);
  const [eventLog, setEventLog] = useState<string[]>(['Welcome to the midnight shift.']);
  const [hallucination, setHallucination] = useState<Hallucination | null>(null);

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
      onRoomChange: (room) => addLog(`Entered ${room}.`),
      onJumpscare: () => {
        setSanity((s) => Math.max(0, s - 12));
        requestHallucination('something moved behind the glass');
      },
    });
    return () => gameRef.current?.dispose();
  }, []);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      setPower((p) => Math.max(0, p - (cameraView ? 2.2 : 1.1)));
      setSanity((s) => Math.max(0, s - 0.4));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, cameraView]);

  useEffect(() => {
    if (status !== 'playing') return;
    const clock = window.setInterval(() => {
      setHour((h) => {
        if (h === 5) {
          setStatus('won');
          gameRef.current?.setFrozen(true);
          addLog('6 AM. The hallucinations lost interest in you.');
          return 6;
        }
        return h === 12 ? 1 : h + 1;
      });
    }, 45000);
    return () => window.clearInterval(clock);
  }, [status]);

  useEffect(() => {
    if (status !== 'playing') return;
    const interval = window.setInterval(() => {
      const trigger = Math.random() > 0.5 ? 'security camera flicker' : 'hallway distortion';
      requestHallucination(trigger);
    }, 22000);
    return () => window.clearInterval(interval);
  }, [status, sanity, hour]);

  useEffect(() => {
    if (status !== 'playing') return;
    if (sanity <= 0) {
      setStatus('lost');
      gameRef.current?.setFrozen(true);
      addLog('Your sanity reached zero. The house wrote you into its patch notes.');
    }
    if (power <= 0) {
      setStatus('lost');
      gameRef.current?.setFrozen(true);
      addLog('Power reached zero. The cameras stayed on anyway. That is worse.');
    }
  }, [sanity, power, status]);

  function addLog(text: string) {
    setEventLog((items) => [text, ...items].slice(0, 6));
  }

  async function requestHallucination(trigger: string) {
    const room = gameRef.current?.getRoom() || rooms[Math.floor(Math.random() * rooms.length)];
    try {
      const res = await fetch(`${API_URL}/hallucination`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room, sanity: Math.round(sanity), hour, trigger }),
      });
      if (!res.ok) throw new Error(`hallucination request failed: ${res.status}`);
      const data = (await res.json()) as Hallucination;
      setHallucination(data);
      addLog(`${data.title}: ${data.message}`);
      gameRef.current?.applyHallucination(data.visual, data.severity);
      setSanity((s) => Math.max(0, s - Math.round(data.severity / 12)));
      window.setTimeout(() => setHallucination(null), 8500);
    } catch {
      const data: Hallucination = {
        title: 'Offline Hallucination',
        message: 'The backend did not answer. The silence generated itself.',
        visual: 'red_static',
        audio: 'whisper',
        severity: 45,
        source: 'local',
      };
      setHallucination(data);
      addLog(data.message);
      gameRef.current?.applyHallucination(data.visual, data.severity);
      window.setTimeout(() => setHallucination(null), 6500);
    }
  }

  const corruption = Math.max(0, 100 - sanity);
  const threatLabel = sanity < 35 ? 'PROMPT BREACH' : cameraView ? 'CAMERA LIED' : 'WATCHING';

  function startGame() {
    setStatus('playing');
    setSanity(100);
    setPower(100);
    setHour(12);
    setEventLog(['Night shift started. Survive until 6 AM.']);
    setHallucination(null);
    gameRef.current?.reset();
    gameRef.current?.setFrozen(false);
    gameRef.current?.lockPointer();
  }

  return (
    <main>
      <div ref={mountRef} className="gameCanvas" />

      <div className="hud topLeft">
        <div className="brand">Hallucination Shift</div>
        <div className="nightStatus">
          <span>{hour === 12 ? '12 AM' : `${hour} AM`}</span>
          <b>{threatLabel}</b>
        </div>
        <div className="meterRow"><span>Sanity</span><b>{Math.round(sanity)}%</b></div>
        <div className="meter"><i style={{ width: `${sanity}%` }} /></div>
        <div className="meterRow"><span>Power</span><b>{Math.round(power)}%</b></div>
        <div className="meter power"><i style={{ width: `${power}%` }} /></div>
        <div className="meterRow"><span>Corruption</span><b>{Math.round(corruption)}%</b></div>
        <div className="meter corruption"><i style={{ width: `${corruption}%` }} /></div>
        <div className="backendLine">AI feed: <b className={aiOnline ? 'good' : 'bad'}>{aiOnline ? 'Live' : 'Fallback'}</b></div>
      </div>

      <div className="hud topRight">
        <div className="panelTitle">Night Console</div>
        <div>WASD / Arrows: patrol</div>
        <div>Mouse: look</div>
        <div>E: cameras</div>
        <div>F: flashlight pulse</div>
        <button
          className="panicButton"
          onClick={() => status === 'playing' && requestHallucination('manual panic button made the AI improvise a monster')}
        >
          Generate Problem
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

      {status === 'menu' && (
        <div className="screen centerScreen">
          <h1>AI Hallucination House 3D</h1>
          <p>
            You are a night guard in a building where the cameras are connected to an LLM.
            There are no monsters. Only generated hallucinations that rewrite what you think you saw.
          </p>
          <button onClick={startGame}>Start Night Shift</button>
          <p className="small">Backend uses YOLO_AUTO_API_KEY with route qwen3.6-35b-a3b.</p>
        </div>
      )}

      {status === 'playing' && !locked && (
        <div className="screen clickScreen" onClick={() => gameRef.current?.lockPointer()}>
          Click to capture mouse and continue the shift.
        </div>
      )}

      {status === 'won' && (
        <div className="screen centerScreen win">
          <h1>6 AM</h1>
          <p>You survived. The house has marked you as "not worth hallucinating today."</p>
          <button onClick={startGame}>Play Again</button>
        </div>
      )}

      {status === 'lost' && (
        <div className="screen centerScreen lose">
          <h1>Shift Failed</h1>
          <p>The AI hallucinated your job description into a disappearance notice.</p>
          <button onClick={startGame}>Retry Night</button>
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

  const redLight = new THREE.PointLight(0xff1744, 0.8, 18);
  redLight.position.set(-8, 2.2, -9);
  scene.add(redLight);

  const objects: THREE.Object3D[] = [];
  const clock = new THREE.Clock();
  const keys = new Set<string>();
  let yaw = 0;
  let pitch = 0;
  let frozen = true;
  let cameraMode = false;
  let currentRoom = 'security office';
  let visualEffect = '';
  let effectTimer = 0;
  let jumpscareCooldown = 0;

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

  const textPanels: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const panel = box(`paper ${i}`, [Math.random() * 16 - 8, 1.2 + Math.random() * 2, -6 - Math.random() * 16], [0.8, 0.05, 0.55], materials.paper) as THREE.Mesh;
    panel.rotation.set(Math.random(), Math.random(), Math.random());
    panel.visible = false;
    textPanels.push(panel);
  }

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
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 'e') {
      cameraMode = !cameraMode;
      callbacks.onCameraChange(cameraMode);
      visualEffect = cameraMode ? 'red_static' : visualEffect;
      effectTimer = cameraMode ? Math.max(effectTimer, 0.6) : effectTimer;
    }
    if (e.key.toLowerCase() === 'f') {
      flashlight.intensity = 60;
      window.setTimeout(() => { flashlight.intensity = 28; }, 140);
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
    if (frozen || document.pointerLockElement !== renderer.domElement) return;
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw) * -1).normalize();
    const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)).normalize();
    const dir = new THREE.Vector3();
    if (keys.has('w') || keys.has('arrowup')) dir.add(forward);
    if (keys.has('s') || keys.has('arrowdown')) dir.sub(forward);
    if (keys.has('d') || keys.has('arrowright')) dir.add(right);
    if (keys.has('a') || keys.has('arrowleft')) dir.sub(right);
    if (dir.lengthSq() > 0) {
      dir.normalize().multiplyScalar(dt * (cameraMode ? 1.5 : 4.2));
      camera.position.add(dir);
      camera.position.x = Math.max(-10.6, Math.min(10.6, camera.position.x));
      camera.position.z = Math.max(-23.5, Math.min(7.6, camera.position.z));
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  function updateEffects(dt: number, elapsed: number) {
    if (jumpscareCooldown > 0) jumpscareCooldown -= dt;
    if (Math.random() < 0.002 && jumpscareCooldown <= 0 && !frozen) {
      jumpscareCooldown = 12;
      ghostGroup.visible = true;
      ghostGroup.position.set(camera.position.x + Math.sin(yaw) * 1.5, 1.9, camera.position.z - 3.2);
      callbacks.onJumpscare();
      window.setTimeout(() => { ghostGroup.visible = false; }, 900);
    }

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
        const door = scene.getObjectByName('left door');
        if (door) door.scale.z = 1 + Math.sin(elapsed * 28) * 0.45;
      }
      if (visualEffect === 'camera_clone' || visualEffect === 'shadow_flash' || visualEffect === 'face_wall') {
        ghostGroup.visible = Math.sin(elapsed * 20) > 0;
        ghostGroup.position.set(Math.sin(elapsed) * 4, 2, -10 - Math.cos(elapsed) * 5);
      }
    } else {
      scene.fog!.near = 7;
      redLight.intensity = 0.8;
      textPanels.forEach((p) => { p.visible = false; });
      ghostGroup.visible = false;
      const door = scene.getObjectByName('left door');
      if (door) door.scale.z = 1;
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
      renderer.domElement.requestPointerLock();
    },
    setFrozen(value: boolean) {
      frozen = value;
    },
    getRoom() {
      return currentRoom;
    },
    applyHallucination(visual: string, severity: number) {
      visualEffect = visual;
      effectTimer = 2.5 + severity / 20;
    },
    reset() {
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
      renderer.dispose();
    },
  };
}

createRoot(document.getElementById('root')!).render(<App />);
