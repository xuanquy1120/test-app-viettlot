import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Row,
  Col,
  Card,
  Button,
  Segmented,
  Space,
  Tag,
  Typography,
  Slider,
  Switch,
  Steps,
  Divider,
  Alert,
  Tooltip,
  Badge,
  Table,
  Statistic,
  Popconfirm,
  Empty,
  message,
} from 'antd';
import {
  PlayCircleFilled,
  ReloadOutlined,
  AimOutlined,
  VideoCameraOutlined,
  ThunderboltFilled,
  SaveOutlined,
  DownCircleOutlined,
  InfoCircleOutlined,
  PauseCircleOutlined,
  SoundFilled,
  AudioFilled,
  CustomerServiceFilled,
  RocketFilled,
  EyeFilled,
  ShoppingCartOutlined,
  BarChartOutlined,
  DatabaseFilled,
  TrophyFilled,
  ClearOutlined,
  CheckCircleFilled,
  SyncOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import LotteryBall from './LotteryBall.jsx';
import { vietlottApi, formatVND, GAME_META } from '../services/api.js';
import { soundEngine } from '../utils/studioSoundEngine.js';

const { Text } = Typography;

// ============================================================================
// PHYSICAL & GEOMETRICAL CONSTANTS (Scale: 1 Three.js unit = 100 mm)
// Official Smartplay Halogen Ball: 50 mm diameter -> Radius = 0.22 units
// ============================================================================
const BALL_RADIUS = 0.22;
const CHAMBER_RADIUS = 2.65;
const CHAMBER_HALF_DEPTH = 0.72;
const TUBE_X_OFFSETS = [-1.36, -0.68, 0.0, 0.68, 1.36];

function getTubeEntryY(tubeX) {
  return Math.sqrt(Math.max(0.1, CHAMBER_RADIUS * CHAMBER_RADIUS - tubeX * tubeX));
}

// Rear-Bottom Exit Aperture Position (Lỗ cuối lồng phía sau)
const REAR_HOLE_POS = new THREE.Vector3(0, -CHAMBER_RADIUS + 0.06, -0.34);

// Front Inclined Display Tray (Khay nghiêng đằng trước, nghiêng dốc từ Phải xuống Trái)
const TRAY_RIGHT_POS = new THREE.Vector3(2.30, -2.92, 1.38);
const TRAY_LEFT_POS = new THREE.Vector3(-2.60, -3.64, 1.38);
const TRAY_DX = TRAY_RIGHT_POS.x - TRAY_LEFT_POS.x;
const TRAY_DY = TRAY_RIGHT_POS.y - TRAY_LEFT_POS.y;
const TRAY_SLOPE_ANGLE = Math.atan2(TRAY_DY, TRAY_DX);

const BALL_PALETTES = {
  power655: { light: '#fb7185', main: '#e11d48', dark: '#9f1239' },
  mega645: { light: '#60a5fa', main: '#2563eb', dark: '#1e3a8a' },
  max3d: { light: '#c084fc', main: '#7c3aed', dark: '#4c1d95' },
  max3dpro: { light: '#fcd34d', main: '#d97706', dark: '#78350f' },
  keno: { light: '#38bdf8', main: '#0284c7', dark: '#075985' },
};

const BALL_STATE_VI = {
  IN_TUBE: 'Đang xếp trong 5 ống cao',
  IN_CHAMBER: 'Đang đảo trong lồng xoay',
  CHUTE_TRANSIT: 'Đang chui qua lỗ thoát sau',
  ON_LEFT_TRAY: 'Đã nằm trên khay nghiêng trái',
};

function createBallTexture(labelStr, palette, isBonusGold = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (isBonusGold) {
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(1, '#b45309');
  } else {
    grad.addColorStop(0, palette.light);
    grad.addColorStop(0.5, palette.main);
    grad.addColorStop(1, palette.dark);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const badgeCenters = [
    { x: 256, y: 256, r: 86 },
    { x: 512, y: 256, r: 86 },
    { x: 768, y: 256, r: 86 },
    { x: 0, y: 256, r: 86 },
    { x: 1024, y: 256, r: 86 },
    { x: 384, y: 120, r: 64 },
    { x: 896, y: 120, r: 64 },
    { x: 384, y: 392, r: 64 },
    { x: 896, y: 392, r: 64 },
  ];

  badgeCenters.forEach((b) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = isBonusGold ? '#92400e' : '#0f172a';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(b.r * 0.92)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelStr, b.x, b.y - 3);

    const barW = b.r * 0.72;
    ctx.fillRect(b.x - barW / 2, b.y + b.r * 0.48, barW, Math.max(4, b.r * 0.09));
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export default function Studio3DDrawTab({
  studioSessionConfig,
  onRefreshDashboard,
  onNavigateBuyWithNumbers,
  onAnalyzeFromStudio,
}) {
  const mountRef = useRef(null);

  const [gameType, setGameType] = useState('power655');
  const [machinePhase, setMachinePhase] = useState('LOADED_IN_TUBES');
  const [rotorRpm, setRotorRpm] = useState(46);
  const [autoMode, setAutoMode] = useState(true);
  const [cinematicCam, setCinematicCam] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [trapdoorOpenUI, setTrapdoorOpenUI] = useState(false);
  const [drawnBalls, setDrawnBalls] = useState([]);
  const [savingResult, setSavingResult] = useState(false);

  // Simulation Ticket & Session Tracking States
  const [pendingTickets, setPendingTickets] = useState([]);
  const [simulatedDraws, setSimulatedDraws] = useState([]);
  const [lastSettledSession, setLastSettledSession] = useState(null);
  const [autoSettleOnComplete, setAutoSettleOnComplete] = useState(true);
  const [loadingSessionData, setLoadingSessionData] = useState(false);
  const [resettingSim, setResettingSim] = useState(false);
  const hasSettledCurrentSpinRef = useRef(false);
  const autoSettleRef = useRef(true);

  useEffect(() => {
    autoSettleRef.current = autoSettleOnComplete;
  }, [autoSettleOnComplete]);

  // Audio & Music States
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [bgmEnabled, setBgmEnabled] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [volume, setVolume] = useState(85);
  const [liveSubtitle, setLiveSubtitle] = useState(
    '🎙️ MC Trường Quay: Chào mừng quý vị đến với Hệ thống Quay số Mở thưởng 3D Vietlott!'
  );

  // Interactive 3D Ball Inspector & Follow Cam State
  const [inspectedBall, setInspectedBall] = useState(null);
  const [followBallMode, setFollowBallMode] = useState(false);

  const fetchStudioSessionData = async () => {
    setLoadingSessionData(true);
    try {
      const [pend, simDraws] = await Promise.all([
        vietlottApi.getTickets({ status: 'pending' }),
        vietlottApi.getDraws({ dataSource: 'simulated', limit: 100 }),
      ]);
      setPendingTickets(Array.isArray(pend) ? pend : []);
      setSimulatedDraws(Array.isArray(simDraws) ? simDraws : []);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoadingSessionData(false);
    }
  };

  useEffect(() => {
    fetchStudioSessionData();
  }, []);

  useEffect(() => {
    if (studioSessionConfig?.gameType) {
      const nextGame = studioSessionConfig.gameType;
      setGameType(nextGame);
      if (simRef.current.scene) {
        initBallsForGame(nextGame);
      }
      fetchStudioSessionData();
    }
  }, [studioSessionConfig]);

  const simRef = useRef({
    phase: 'LOADED_IN_TUBES',
    gameType: 'power655',
    autoMode: true,
    cinematicCam: false,
    followBallMode: false,
    inspectedBallId: null,
    isPaused: false,
    rotorRpm: 46,
    tubeGateOpen: false,
    trapdoorOpen: false,
    targetDrawCount: 7,
    balls: [],
    drawnList: [],
    nextSelectTime: 0,
    outerAngle: 0,
    innerAngle: 0,
    camera: null,
    controls: null,
    scene: null,
    renderer: null,
    trapdoorMesh: null,
    exitRingMat: null,
    tubeGates: [],
    tubeMeshes: [],
    exitSensorRing: null,
  });

  useEffect(() => {
    simRef.current.rotorRpm = rotorRpm;
  }, [rotorRpm]);

  useEffect(() => {
    simRef.current.autoMode = autoMode;
  }, [autoMode]);

  useEffect(() => {
    simRef.current.cinematicCam = cinematicCam;
  }, [cinematicCam]);

  useEffect(() => {
    simRef.current.followBallMode = followBallMode;
  }, [followBallMode]);

  useEffect(() => {
    simRef.current.isPaused = isPaused;
  }, [isPaused]);

  useEffect(() => {
    soundEngine.soundEnabled = sfxEnabled;
  }, [sfxEnabled]);

  useEffect(() => {
    soundEngine.voiceEnabled = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    soundEngine.setVolume(volume / 100);
  }, [volume]);

  useEffect(() => {
    soundEngine.setSubtitleListener((txt) => {
      setLiveSubtitle(`🎙️ MC Trường Quay: "${txt}"`);
    });
    return () => {
      soundEngine.setSubtitleListener(null);
      soundEngine.cleanup();
    };
  }, []);

  const handleToggleBGM = (checked) => {
    setBgmEnabled(checked);
    soundEngine.toggleBackgroundMusic(checked);
    if (checked) {
      message.success('🎵 Đã bật nhạc nền Trường Quay Xổ Số!');
    }
  };

  // Camera Viewpoint Presets
  const setCameraView = (preset) => {
    const { camera, controls } = simRef.current;
    if (!camera || !controls) return;
    setFollowBallMode(false);

    if (preset === 'overview') {
      camera.position.set(0, 0.4, 10.6);
      controls.target.set(0, -0.3, 0);
    } else if (preset === 'tubes') {
      camera.position.set(0, 4.9, 6.2);
      controls.target.set(0, 3.8, 0);
    } else if (preset === 'rear_rotor') {
      camera.position.set(-4.2, 0.4, -6.2);
      controls.target.set(0, 0, -0.4);
    } else if (preset === 'exit_hole') {
      camera.position.set(2.5, -2.5, -3.6);
      controls.target.set(0, -2.6, -0.2);
    } else if (preset === 'left_tray') {
      camera.position.set(-0.2, -2.6, 5.2);
      controls.target.set(-0.2, -3.3, 1.38);
    }
    controls.update();
  };

  // Initialize / Reset all balls stacked neatly inside the 5 top vertical loading tubes
  const initBallsForGame = (selectedGame) => {
    const sim = simRef.current;
    if (!sim.scene) return;

    sim.balls.forEach((b) => {
      if (b.mesh) {
        sim.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        if (b.mesh.material.map) b.mesh.material.map.dispose();
        b.mesh.material.dispose();
      }
    });

    const is3DVariant = selectedGame === 'max3d' || selectedGame === 'max3dpro';
    const totalBalls =
      selectedGame === 'power655'
        ? 55
        : selectedGame === 'mega645'
        ? 45
        : is3DVariant
        ? 30
        : 80;
    const targetDrawCount =
      selectedGame === 'power655'
        ? 7
        : selectedGame === 'mega645'
        ? 6
        : is3DVariant
        ? 6
        : 20;

    sim.gameType = selectedGame;
    sim.targetDrawCount = targetDrawCount;
    sim.phase = 'LOADED_IN_TUBES';
    sim.tubeGateOpen = false;
    sim.trapdoorOpen = false;
    sim.drawnList = [];
    sim.inspectedBallId = null;
    hasSettledCurrentSpinRef.current = false;
    setInspectedBall(null);
    setFollowBallMode(false);
    setMachinePhase('LOADED_IN_TUBES');
    setTrapdoorOpenUI(false);
    setDrawnBalls([]);
    setIsPaused(false);

    const palette = BALL_PALETTES[selectedGame] || BALL_PALETTES.power655;
    const ballsPerTube = Math.ceil(totalBalls / 5);
    const newBalls = [];
    const sphereGeo = new THREE.SphereGeometry(BALL_RADIUS, 32, 24);

    for (let i = 0; i < totalBalls; i++) {
      const label = is3DVariant
        ? String(i % 10)
        : String(i + 1).padStart(2, '0');
      const tubeIdx = Math.min(4, Math.floor(i / ballsPerTube));
      const posInTube = i % ballsPerTube;

      const tex = createBallTexture(label, palette, false);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.2,
        metalness: 0.04,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      });

      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { type: 'BALL', ballId: i + 1 };

      const tx = TUBE_X_OFFSETS[tubeIdx];
      const entryY = getTubeEntryY(tx);
      const startY = entryY + BALL_RADIUS * 1.15 + posInTube * (BALL_RADIUS * 2.02);
      const microZ = ((i % 7) - 3) * 0.004;

      mesh.position.set(tx, startY, microZ);
      sim.scene.add(mesh);

      newBalls.push({
        id: i + 1,
        label,
        tubeIdx,
        posInTube,
        entryY,
        state: 'IN_TUBE',
        pos: new THREE.Vector3(tx, startY, microZ),
        vel: new THREE.Vector3(0, 0, 0),
        angVel: new THREE.Vector3(0, 0, 0),
        mesh,
        chuteProgress: 0,
        trayOrderIndex: -1,
        isBonusBall: false,
      });
    }

    sim.balls = newBalls;
  };

  // Step 1: Open the 5 Top Tubes Gate so all balls drop by gravity into the drum
  const handleReleaseTopTubes = () => {
    const sim = simRef.current;
    if (sim.phase !== 'LOADED_IN_TUBES') return;
    soundEngine.playGateReleaseSound();
    soundEngine.speakVietnamese('Mở chốt năm ống nạp bóng. Bắt đầu trộn bóng trong lồng cầu!');
    sim.tubeGateOpen = true;
    sim.phase = 'DROPPING_FROM_TUBES';
    sim.nextSelectTime = performance.now() + 5000;
    setMachinePhase('DROPPING_FROM_TUBES');
    message.info('🔓 Đã mở chốt xả 5 ống cao — Toàn bộ bóng đang rơi tự do vào lồng xoay!');
  };

  // Manual trigger to open the rear-bottom exit hole
  const handleOpenRearTrapdoor = () => {
    const sim = simRef.current;
    if (sim.phase === 'LOADED_IN_TUBES') {
      handleReleaseTopTubes();
      return;
    }
    if (sim.drawnList.length >= sim.targetDrawCount) {
      message.warning('Đã rút đủ số lượng bóng của kỳ quay này!');
      return;
    }
    soundEngine.playTrapdoorOpenSound();
    sim.trapdoorOpen = true;
    sim.phase = 'SELECTING_BALL';
    setTrapdoorOpenUI(true);
    setMachinePhase('SELECTING_BALL');
  };

  // Interactive Action: Turbo Mechanical Impulse Burst (Đảo tung bóng trong lồng)
  const handleTurboBurst = () => {
    const sim = simRef.current;
    if (sim.phase === 'LOADED_IN_TUBES') {
      handleReleaseTopTubes();
      return;
    }
    soundEngine.playTurboBurstSound();
    sim.balls.forEach((b) => {
      if (b.state === 'IN_CHAMBER') {
        const angle = Math.atan2(b.pos.y, b.pos.x) + (Math.random() - 0.5) * 0.6;
        b.vel.x += -Math.sin(angle) * 9.5 + (Math.random() - 0.5) * 6;
        b.vel.y += Math.abs(Math.cos(angle)) * 11.5 + 4.5;
        b.vel.z += (Math.random() - 0.5) * 5.0;
        b.angVel.set(b.vel.y * 1.5, -b.vel.x * 1.5, 12);
      }
    });
    message.success('🌪️ Đã kích hoạt xung lực đảo tung bóng tốc độ cao!');
  };

  // Keyboard Shortcuts Listener (Space, B, R, 1..5)
  useEffect(() => {
    const onKeyDown = (e) => {
      // Ignore if typing inside an input
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (simRef.current.phase === 'LOADED_IN_TUBES') {
          handleReleaseTopTubes();
        } else {
          handleOpenRearTrapdoor();
        }
      } else if (e.key === 'b' || e.key === 'B') {
        handleTurboBurst();
      } else if (e.key === 'r' || e.key === 'R') {
        initBallsForGame(simRef.current.gameType);
      } else if (e.key === '1') {
        setCameraView('overview');
      } else if (e.key === '2') {
        setCameraView('tubes');
      } else if (e.key === '3') {
        setCameraView('rear_rotor');
      } else if (e.key === '4') {
        setCameraView('exit_hole');
      } else if (e.key === '5') {
        setCameraView('left_tray');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 920;
    const height = 640;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1120');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 10.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 22;
    controls.target.set(0, -0.3, 0);

    // Broadcast Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#ffffff', '#334155', 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffbeb', 2.4);
    keyLight.position.set(6, 10, 9);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const backLight = new THREE.DirectionalLight('#93c5fd', 1.4);
    backLight.position.set(-5, 6, -8);
    scene.add(backLight);

    const rimLightCrimson = new THREE.PointLight('#f43f5e', 3.2, 18);
    rimLightCrimson.position.set(-4.5, 1.5, -3.5);
    scene.add(rimLightCrimson);

    const rimLightGold = new THREE.PointLight('#fbbf24', 2.8, 18);
    rimLightGold.position.set(4.5, -1.5, 4.5);
    scene.add(rimLightGold);

    // Materials
    const metalDarkMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.78,
      roughness: 0.25,
    });
    const chromeSilverMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.88,
      roughness: 0.16,
    });
    const goldAccentMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.85,
      roughness: 0.2,
    });
    const crimsonAccentMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      metalness: 0.65,
      roughness: 0.25,
    });
    const acrylicDrumMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.2,
      roughness: 0.06,
      metalness: 0.02,
      transmission: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const acrylicTubeMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // ============================================================================
    // 1. STUDIO PEDESTAL & REAR MOTOR STAND
    // ============================================================================
    const basePlatform = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 5.0, 0.36, 64),
      metalDarkMat
    );
    basePlatform.position.set(0, -4.25, 0);
    basePlatform.receiveShadow = true;
    scene.add(basePlatform);

    const baseGoldRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.8, 0.05, 16, 64),
      goldAccentMat
    );
    baseGoldRing.rotation.x = Math.PI / 2;
    baseGoldRing.position.set(0, -4.08, 0);
    scene.add(baseGoldRing);

    const rearMotorBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.75, 1.1, 32),
      metalDarkMat
    );
    rearMotorBox.rotation.x = Math.PI / 2;
    rearMotorBox.position.set(0, 0, -1.35);
    scene.add(rearMotorBox);

    const rearStandColumn = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 4.3, 0.55),
      metalDarkMat
    );
    rearStandColumn.position.set(0, -2.1, -1.35);
    scene.add(rearStandColumn);

    [-2.95, 2.95].forEach((px) => {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 6.9, 24),
        chromeSilverMat
      );
      pillar.position.set(px, -0.65, -0.55);
      scene.add(pillar);
    });

    const topCrossBridge = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.18, 0.75),
      metalDarkMat
    );
    topCrossBridge.position.set(0, 2.8, -0.55);
    scene.add(topCrossBridge);

    // ============================================================================
    // 2. TRANSPARENT ACRYLIC MIXING DRUM CHAMBER
    // ============================================================================
    const drumSideMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        CHAMBER_RADIUS,
        CHAMBER_RADIUS,
        CHAMBER_HALF_DEPTH * 2,
        64,
        1,
        true
      ).rotateX(Math.PI / 2),
      acrylicDrumMat
    );
    scene.add(drumSideMesh);

    const frontGlassPlate = new THREE.Mesh(
      new THREE.RingGeometry(0.05, CHAMBER_RADIUS, 64),
      acrylicDrumMat
    );
    frontGlassPlate.position.z = CHAMBER_HALF_DEPTH;
    scene.add(frontGlassPlate);

    const backGlassPlate = new THREE.Mesh(
      new THREE.RingGeometry(0.45, CHAMBER_RADIUS, 64),
      acrylicDrumMat
    );
    backGlassPlate.position.z = -CHAMBER_HALF_DEPTH;
    scene.add(backGlassPlate);

    const frontRim = new THREE.Mesh(
      new THREE.TorusGeometry(CHAMBER_RADIUS + 0.03, 0.055, 20, 80),
      goldAccentMat
    );
    frontRim.position.z = CHAMBER_HALF_DEPTH;
    scene.add(frontRim);

    const backRim = new THREE.Mesh(
      new THREE.TorusGeometry(CHAMBER_RADIUS + 0.03, 0.055, 20, 80),
      crimsonAccentMat
    );
    backRim.position.z = -CHAMBER_HALF_DEPTH;
    scene.add(backRim);

    // ============================================================================
    // 3. REAR ROTOR RING & DUAL COUNTER-ROTATING PADDLES
    // ============================================================================
    const outerRotorGroup = new THREE.Group();
    outerRotorGroup.position.set(0, 0, -0.52);
    scene.add(outerRotorGroup);

    const innerRotorGroup = new THREE.Group();
    innerRotorGroup.position.set(0, 0, -0.38);
    scene.add(innerRotorGroup);

    const rearDriveRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.075, 16, 64),
      goldAccentMat
    );
    outerRotorGroup.add(rearDriveRing);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.13, 0.1),
        goldAccentMat
      );
      spoke.position.set(Math.cos(angle) * 1.15, Math.sin(angle) * 1.15, 0.02);
      spoke.rotation.z = angle;
      outerRotorGroup.add(spoke);

      const scoopBlade = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.12, 1.08),
        crimsonAccentMat
      );
      scoopBlade.position.set(Math.cos(angle) * 2.28, Math.sin(angle) * 2.28, 0.52);
      scoopBlade.rotation.z = angle + 0.28;
      outerRotorGroup.add(scoopBlade);
    }

    const centerHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.32, 32).rotateX(Math.PI / 2),
      crimsonAccentMat
    );
    innerRotorGroup.add(centerHub);

    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const innerArm = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.12, 0.85),
        chromeSilverMat
      );
      innerArm.position.set(Math.cos(angle) * 0.85, Math.sin(angle) * 0.85, 0.36);
      innerArm.rotation.z = angle - 0.2;
      innerRotorGroup.add(innerArm);
    }

    // ============================================================================
    // 4. TOP 5 VERTICAL LOADING TUBES (Interactive Clickable Hotspot)
    // ============================================================================
    const tubeGates = [];
    const tubeMeshes = [];
    TUBE_X_OFFSETS.forEach((tx) => {
      const entryY = getTubeEntryY(tx);
      const tubeHeight = 4.6;

      const tubeMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, tubeHeight, 28, 1, true),
        acrylicTubeMat
      );
      tubeMesh.position.set(tx, entryY + tubeHeight / 2, 0);
      tubeMesh.userData = { type: 'TOP_TUBE' };
      scene.add(tubeMesh);
      tubeMeshes.push(tubeMesh);

      const bottomCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.27, 0.035, 14, 28).rotateX(Math.PI / 2),
        goldAccentMat
      );
      bottomCollar.position.set(tx, entryY + 0.04, 0);
      scene.add(bottomCollar);

      const topCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.27, 0.035, 14, 28).rotateX(Math.PI / 2),
        goldAccentMat
      );
      topCollar.position.set(tx, entryY + tubeHeight, 0);
      scene.add(topCollar);

      const gatePin = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.06, 0.52),
        crimsonAccentMat
      );
      gatePin.position.set(tx, entryY + 0.02, 0);
      gatePin.userData = { type: 'TOP_TUBE' };
      scene.add(gatePin);
      tubeGates.push(gatePin);
    });

    // ============================================================================
    // 5. REAR-BOTTOM EXIT HOLE & CURVED CHUTE TO FRONT-LEFT INCLINED TRAY
    // ============================================================================
    const exitRingMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.45,
      metalness: 0.5,
      roughness: 0.2,
    });
    const exitSensorRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.045, 16, 32).rotateX(Math.PI / 2),
      exitRingMat
    );
    exitSensorRing.position.copy(REAR_HOLE_POS);
    exitSensorRing.userData = { type: 'EXIT_VALVE' };
    scene.add(exitSensorRing);

    const trapdoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.08, 0.66),
      crimsonAccentMat
    );
    trapdoorMesh.position.copy(REAR_HOLE_POS);
    trapdoorMesh.userData = { type: 'EXIT_VALVE' };
    scene.add(trapdoorMesh);

    const chuteCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(REAR_HOLE_POS.x, REAR_HOLE_POS.y - 0.05, REAR_HOLE_POS.z),
      new THREE.Vector3(0.45, -2.85, -0.10),
      new THREE.Vector3(1.45, -2.90, 0.65),
      new THREE.Vector3(TRAY_RIGHT_POS.x, TRAY_RIGHT_POS.y + BALL_RADIUS * 0.6, TRAY_RIGHT_POS.z),
    ]);
    const chuteMesh = new THREE.Mesh(
      new THREE.TubeGeometry(chuteCurve, 36, 0.28, 20, false),
      acrylicTubeMat
    );
    scene.add(chuteMesh);

    const trayCenter = new THREE.Vector3(
      (TRAY_RIGHT_POS.x + TRAY_LEFT_POS.x) / 2,
      (TRAY_RIGHT_POS.y + TRAY_LEFT_POS.y) / 2,
      TRAY_RIGHT_POS.z
    );
    const trayTotalLen = Math.hypot(TRAY_DX, TRAY_DY) + 0.35;

    const trayHolderGroup = new THREE.Group();
    trayHolderGroup.position.copy(trayCenter);
    trayHolderGroup.rotation.z = TRAY_SLOPE_ANGLE;
    scene.add(trayHolderGroup);

    const trayTrackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(trayTotalLen, 0.09, 0.56),
      metalDarkMat
    );
    trayTrackMesh.position.set(0, -0.05, 0);
    trayHolderGroup.add(trayTrackMesh);

    const backRailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(trayTotalLen, 0.32, 0.05),
      goldAccentMat
    );
    backRailMesh.position.set(0, 0.12, -0.26);
    trayHolderGroup.add(backRailMesh);

    const frontRailMesh = new THREE.Mesh(
      new THREE.BoxGeometry(trayTotalLen, 0.28, 0.04),
      acrylicTubeMat
    );
    frontRailMesh.position.set(0, 0.1, 0.26);
    trayHolderGroup.add(frontRailMesh);

    const leftStopperMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.52, 0.58),
      crimsonAccentMat
    );
    leftStopperMesh.position.set(-trayTotalLen / 2 + 0.07, 0.18, 0);
    trayHolderGroup.add(leftStopperMesh);

    [-1.8, 1.8].forEach((lx) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.95, 16),
        chromeSilverMat
      );
      leg.position.set(lx, -3.75, TRAY_RIGHT_POS.z);
      scene.add(leg);
    });

    // Highlight ring around currently inspected ball
    const highlightRingGeo = new THREE.RingGeometry(BALL_RADIUS * 1.25, BALL_RADIUS * 1.48, 32);
    const highlightRingMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      side: THREE.DoubleSide,
    });
    const highlightRingMesh = new THREE.Mesh(highlightRingGeo, highlightRingMat);
    highlightRingMesh.visible = false;
    scene.add(highlightRingMesh);

    simRef.current.scene = scene;
    simRef.current.camera = camera;
    simRef.current.controls = controls;
    simRef.current.renderer = renderer;
    simRef.current.trapdoorMesh = trapdoorMesh;
    simRef.current.exitRingMat = exitRingMat;
    simRef.current.tubeGates = tubeGates;
    simRef.current.tubeMeshes = tubeMeshes;
    simRef.current.exitSensorRing = exitSensorRing;

    initBallsForGame(simRef.current.gameType);

    // ============================================================================
    // INTERACTIVE 3D RAYCASTER (Click on 5 Tubes, Rear Valve, or Any 3D Ball!)
    // ============================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return; // Ignore drag/orbit gestures

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const sim = simRef.current;
      const clickableMeshes = [
        ...sim.balls.map((b) => b.mesh),
        ...sim.tubeMeshes,
        ...sim.tubeGates,
        sim.trapdoorMesh,
        sim.exitSensorRing,
      ].filter(Boolean);

      const intersects = raycaster.intersectObjects(clickableMeshes, false);
      if (intersects.length > 0) {
        const hitObj = intersects[0].object;
        const uData = hitObj.userData || {};

        if (uData.type === 'TOP_TUBE') {
          if (sim.phase === 'LOADED_IN_TUBES') {
            handleReleaseTopTubes();
          } else {
            message.info('5 ống cao đã xả hết bóng xuống lồng. Bấm "Nạp Lại 5 Ống Cao" nếu muốn làm mới!');
          }
        } else if (uData.type === 'EXIT_VALVE') {
          handleOpenRearTrapdoor();
        } else if (uData.type === 'BALL') {
          const foundBall = sim.balls.find((b) => b.id === uData.ballId);
          if (foundBall) {
            sim.inspectedBallId = foundBall.id;
            setInspectedBall({
              id: foundBall.id,
              label: foundBall.label,
              state: foundBall.state,
              speed: foundBall.vel.length().toFixed(2),
              pos: `${foundBall.pos.x.toFixed(2)}, ${foundBall.pos.y.toFixed(2)}, ${foundBall.pos.z.toFixed(2)}`,
            });
            soundEngine.playTrapdoorOpenSound();
            message.success(`🎯 Đã chọn theo dõi Bóng số ${foundBall.label}!`);
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ============================================================================
    // 6. REAL-TIME 3D RIGID-BODY PHYSICS ENGINE
    // ============================================================================
    let animFrameId;
    const GRAVITY = -19.5;
    const SUBSTEPS = 4;
    const targetFrontQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
    let uiInspectorTimer = 0;

    const stepPhysics = (dt) => {
      const sim = simRef.current;
      if (sim.isPaused) return;

      const balls = sim.balls;
      const now = performance.now();

      sim.tubeGates.forEach((gateMesh) => {
        const targetZ = sim.tubeGateOpen ? -0.58 : 0;
        gateMesh.position.z += (targetZ - gateMesh.position.z) * 0.18;
      });

      if (sim.trapdoorMesh) {
        const targetX = sim.trapdoorOpen ? -0.72 : 0;
        sim.trapdoorMesh.position.x += (targetX - sim.trapdoorMesh.position.x) * 0.2;
      }

      if (sim.exitRingMat) {
        sim.exitRingMat.color.setHex(sim.trapdoorOpen ? 0x10b981 : 0xef4444);
        sim.exitRingMat.emissive.setHex(sim.trapdoorOpen ? 0x10b981 : 0xef4444);
      }

      if (sim.phase === 'DROPPING_FROM_TUBES') {
        const stillInTubes = balls.some((b) => b.state === 'IN_TUBE');
        if (!stillInTubes) {
          sim.phase = 'MIXING';
          setMachinePhase('MIXING');
        }
      }

      if (
        sim.autoMode &&
        sim.phase === 'MIXING' &&
        !sim.trapdoorOpen &&
        sim.drawnList.length < sim.targetDrawCount &&
        now >= sim.nextSelectTime
      ) {
        soundEngine.playTrapdoorOpenSound();
        sim.trapdoorOpen = true;
        sim.phase = 'SELECTING_BALL';
        setTrapdoorOpenUI(true);
        setMachinePhase('SELECTING_BALL');
      }

      const isMixingActive =
        sim.phase === 'DROPPING_FROM_TUBES' ||
        sim.phase === 'MIXING' ||
        sim.phase === 'SELECTING_BALL';
      const effectiveRpm = sim.trapdoorOpen ? Math.min(18, sim.rotorRpm * 0.38) : sim.rotorRpm;
      const omegaOuter = isMixingActive ? (effectiveRpm / 60) * Math.PI * 2 : 0;
      const omegaInner = isMixingActive ? -(effectiveRpm / 60) * Math.PI * 2 * 1.15 : 0;

      const subDt = dt / SUBSTEPS;

      for (let step = 0; step < SUBSTEPS; step++) {
        sim.outerAngle += omegaOuter * subDt;
        sim.innerAngle += omegaInner * subDt;
        outerRotorGroup.rotation.z = sim.outerAngle;
        innerRotorGroup.rotation.z = sim.innerAngle;

        // A. Balls in the 5 vertical top loading tubes
        for (let tIdx = 0; tIdx < 5; tIdx++) {
          const tubeBalls = balls
            .filter((b) => b.state === 'IN_TUBE' && b.tubeIdx === tIdx)
            .sort((a, b) => a.pos.y - b.pos.y);

          const tx = TUBE_X_OFFSETS[tIdx];
          const entryY = getTubeEntryY(tx);

          for (let k = 0; k < tubeBalls.length; k++) {
            const b = tubeBalls[k];
            b.pos.x = tx;

            if (!sim.tubeGateOpen) {
              const minFloorY =
                k === 0
                  ? entryY + BALL_RADIUS * 1.1
                  : tubeBalls[k - 1].pos.y + BALL_RADIUS * 2.01;
              b.pos.y = minFloorY;
              b.vel.set(0, 0, 0);
            } else {
              b.vel.y += GRAVITY * subDt;
              b.pos.y += b.vel.y * subDt;

              if (k > 0) {
                const below = tubeBalls[k - 1];
                const minSepY = below.pos.y + BALL_RADIUS * 2.0;
                if (b.pos.y < minSepY) {
                  b.pos.y = minSepY;
                  b.vel.y = Math.max(b.vel.y, below.vel.y);
                }
              }

              if (b.pos.y <= entryY - BALL_RADIUS * 0.45) {
                b.state = 'IN_CHAMBER';
                b.vel.x = (tIdx - 2) * 0.65;
                b.vel.z = ((b.id % 5) - 2) * 0.45;
              }
            }
          }
        }

        // B. Balls in Mixing Chamber, Chute, and Front-Left Inclined Tray
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.state === 'IN_TUBE') continue;

          if (b.state === 'IN_CHAMBER') {
            b.vel.y += GRAVITY * subDt;
            const linearDamp = isMixingActive ? 0.14 : 3.2;
            b.vel.multiplyScalar(Math.max(0, 1 - linearDamp * subDt));
            b.pos.addScaledVector(b.vel, subDt);

            // Dampen rotational angular velocity & physically couple spin to linear speed (v / R)
            const angDamp = isMixingActive ? 2.5 : 9.0;
            b.angVel.multiplyScalar(Math.max(0, 1 - angDamp * subDt));
            const linearSpeed = b.vel.length();
            const maxPhysicalSpin = (linearSpeed / BALL_RADIUS) * (isMixingActive ? 1.1 : 0.6);
            const currentAngSpeed = b.angVel.length();
            if (currentAngSpeed > maxPhysicalSpin) {
              if (maxPhysicalSpin < 0.08) {
                b.angVel.set(0, 0, 0);
              } else {
                b.angVel.multiplyScalar(maxPhysicalSpin / currentAngSpeed);
              }
            }

            const angSpeed = b.angVel.length();
            if (angSpeed > 0.02) {
              const axis = b.angVel.clone().normalize();
              const dq = new THREE.Quaternion().setFromAxisAngle(axis, angSpeed * subDt);
              b.mesh.quaternion.premultiply(dq);
            }

            const maxZ = CHAMBER_HALF_DEPTH - BALL_RADIUS;
            if (b.pos.z > maxZ) {
              b.pos.z = maxZ;
              b.vel.z = -Math.abs(b.vel.z) * 0.68;
            } else if (b.pos.z < -maxZ) {
              b.pos.z = -maxZ;
              b.vel.z = Math.abs(b.vel.z) * 0.68;
            }

            // Physical capture at the Rear-Bottom Exit Aperture when trapdoor is OPEN
            if (sim.trapdoorOpen && b.pos.y < -1.65) {
              const dxHole = REAR_HOLE_POS.x - b.pos.x;
              const dzHole = REAR_HOLE_POS.z - b.pos.z;
              const distXZ = Math.hypot(dxHole, dzHole);

              if (distXZ < 1.35 && distXZ > 0.001) {
                b.vel.x += (dxHole / distXZ) * 6.5 * subDt;
                b.vel.z += (dzHole / distXZ) * 6.5 * subDt;
              }

              if (b.pos.y <= -CHAMBER_RADIUS + BALL_RADIUS + 0.34 && distXZ < 0.42) {
                b.state = 'CHUTE_TRANSIT';
                b.chuteProgress = 0;
                b.trayOrderIndex = sim.drawnList.length;
                b.isBonusBall = sim.gameType === 'power655' && sim.drawnList.length === 6;

                sim.trapdoorOpen = false;
                setTrapdoorOpenUI(false);

                if (b.isBonusBall) {
                  const goldTex = createBallTexture(b.label, BALL_PALETTES.power655, true);
                  b.mesh.material.map = goldTex;
                  b.mesh.material.needsUpdate = true;
                }

                const newOrder = sim.drawnList.length + 1;
                sim.drawnList.push({
                  label: b.label,
                  isBonus: b.isBonusBall,
                  order: newOrder,
                });
                setDrawnBalls([...sim.drawnList]);

                // Play celebratory chime & real Vietnamese MC voice announcement!
                soundEngine.playBallCapturedSound(b.isBonusBall);
                soundEngine.announceBallViet(newOrder, b.label, b.isBonusBall);

                if (sim.drawnList.length >= sim.targetDrawCount) {
                  sim.phase = 'COMPLETED';
                  setMachinePhase('COMPLETED');
                  setTimeout(() => {
                    soundEngine.playDrawCompleteFanfare();
                    soundEngine.announceFullDrawSummary(
                      GAME_META[sim.gameType]?.name || 'Vietlott',
                      sim.drawnList
                    );
                  }, 1500);
                } else {
                  sim.phase = 'MIXING';
                  sim.nextSelectTime = performance.now() + 3000;
                  setMachinePhase('MIXING');
                }
                continue;
              }
            }

            const rXY = Math.hypot(b.pos.x, b.pos.y);
            const maxR = CHAMBER_RADIUS - BALL_RADIUS;

            if (rXY > maxR && rXY > 0.0001) {
              const nx = b.pos.x / rXY;
              const ny = b.pos.y / rXY;
              b.pos.x = nx * maxR;
              b.pos.y = ny * maxR;

              const vn = b.vel.x * nx + b.vel.y * ny;
              if (vn > 0) {
                b.vel.x -= (1 + 0.72) * vn * nx;
                b.vel.y -= (1 + 0.72) * vn * ny;
              }

              if (isMixingActive) {
                const tangentX = -ny;
                const tangentY = nx;
                const wallSpeed = omegaOuter * CHAMBER_RADIUS * 0.55;
                b.vel.x += (tangentX * wallSpeed - b.vel.x * 0.15) * 0.45;
                b.vel.y += (tangentY * wallSpeed - b.vel.y * 0.15) * 0.45;
                b.angVel.set(0, 0, omegaOuter * 1.4);
              } else {
                // Friction against stationary drum wall when draw is completed
                b.vel.multiplyScalar(0.88);
                b.angVel.multiplyScalar(0.7);
              }
            }

            if (isMixingActive) {
              const ballAngle = Math.atan2(b.pos.y, b.pos.x);

              if (rXY > 1.55) {
                for (let p = 0; p < 4; p++) {
                  const bladeAngle = sim.outerAngle + (p * Math.PI) / 2;
                  const diff = Math.atan2(
                    Math.sin(ballAngle - bladeAngle),
                    Math.cos(ballAngle - bladeAngle)
                  );
                  if (Math.abs(diff) < 0.16) {
                    const tangX = -Math.sin(bladeAngle);
                    const tangY = Math.cos(bladeAngle);
                    const bladeSpeed = omegaOuter * rXY;
                    b.vel.x = tangX * bladeSpeed * 1.18 - (b.pos.x / rXY) * 2.5;
                    b.vel.y = tangY * bladeSpeed * 1.18 - (b.pos.y / rXY) * 2.5;
                    b.vel.z += (b.pos.z >= 0 ? -1 : 1) * 1.8;
                    b.angVel.set(b.vel.y, -b.vel.x, bladeSpeed * 1.6);
                  }
                }
              }

              if (rXY > 0.3 && rXY < 1.55) {
                for (let p = 0; p < 3; p++) {
                  const bladeAngle = sim.innerAngle + (p * Math.PI * 2) / 3;
                  const diff = Math.atan2(
                    Math.sin(ballAngle - bladeAngle),
                    Math.cos(ballAngle - bladeAngle)
                  );
                  if (Math.abs(diff) < 0.2) {
                    const tangX = -Math.sin(bladeAngle);
                    const tangY = Math.cos(bladeAngle);
                    const bladeSpeed = omegaInner * rXY;
                    b.vel.x = tangX * bladeSpeed * 1.2 + (b.pos.x / rXY) * 2.2;
                    b.vel.y = tangY * bladeSpeed * 1.2 + (b.pos.y / rXY) * 2.2;
                    b.angVel.set(-b.vel.y, b.vel.x, omegaInner * 2.5);
                  }
                }
              }
            }
          }

          if (b.state === 'CHUTE_TRANSIT') {
            b.chuteProgress += subDt * 1.8;
            if (b.chuteProgress >= 1) {
              b.state = 'ON_LEFT_TRAY';
              b.pos.set(
                TRAY_RIGHT_POS.x,
                TRAY_RIGHT_POS.y + BALL_RADIUS * 0.9,
                TRAY_RIGHT_POS.z
              );
              b.vel.set(-2.6, 0, 0);
            } else {
              const pt = chuteCurve.getPointAt(b.chuteProgress);
              b.pos.copy(pt);
              const rollQuat = new THREE.Quaternion().setFromAxisAngle(
                new THREE.Vector3(0, 0, 1),
                -10 * subDt
              );
              b.mesh.quaternion.premultiply(rollQuat);
            }
          }

          if (b.state === 'ON_LEFT_TRAY') {
            const spacing =
              sim.targetDrawCount > 10 ? BALL_RADIUS * 1.12 : BALL_RADIUS * 2.08;
            const stopX = TRAY_LEFT_POS.x + 0.28 + b.trayOrderIndex * spacing;

            if (b.pos.x > stopX) {
              b.vel.x -= 5.4 * subDt;
              b.pos.x += b.vel.x * subDt;
              if (b.pos.x <= stopX) {
                b.pos.x = stopX;
                b.vel.x = 0;
              }
              const dTheta = (-b.vel.x * subDt) / BALL_RADIUS;
              const dqRoll = new THREE.Quaternion().setFromAxisAngle(
                new THREE.Vector3(0, 0, 1),
                dTheta
              );
              b.mesh.quaternion.premultiply(dqRoll);
            } else {
              b.pos.x = stopX;
              b.vel.x = 0;
              b.mesh.quaternion.slerp(targetFrontQuat, 0.12);
            }

            const ratioFromLeft = (b.pos.x - TRAY_LEFT_POS.x) / TRAY_DX;
            b.pos.y = TRAY_LEFT_POS.y + ratioFromLeft * TRAY_DY + BALL_RADIUS * 0.92;
            b.pos.z = TRAY_LEFT_POS.z;
          }
        }

        // C. Sphere–Sphere Collisions + Realistic Rubber Collision Audio Trigger
        const minDist = BALL_RADIUS * 2;
        const minDistSq = minDist * minDist;

        for (let i = 0; i < balls.length; i++) {
          const b1 = balls[i];
          if (b1.state !== 'IN_CHAMBER') continue;

          for (let j = i + 1; j < balls.length; j++) {
            const b2 = balls[j];
            if (b2.state !== 'IN_CHAMBER') continue;

            const dx = b2.pos.x - b1.pos.x;
            const dy = b2.pos.y - b1.pos.y;
            const dz = b2.pos.z - b1.pos.z;
            const distSq = dx * dx + dy * dy + dz * dz;

            if (distSq < minDistSq && distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;
              const overlap = minDist - dist;

              b1.pos.x -= nx * overlap * 0.5;
              b1.pos.y -= ny * overlap * 0.5;
              b1.pos.z -= nz * overlap * 0.5;
              b2.pos.x += nx * overlap * 0.5;
              b2.pos.y += ny * overlap * 0.5;
              b2.pos.z += nz * overlap * 0.5;

              const rvx = b2.vel.x - b1.vel.x;
              const rvy = b2.vel.y - b1.vel.y;
              const rvz = b2.vel.z - b1.vel.z;
              const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;

              if (velAlongNormal < 0) {
                const restitution = isMixingActive ? 0.72 : 0.15;
                const impulse = (-(1 + restitution) * velAlongNormal) * 0.5;
                b1.vel.x -= impulse * nx;
                b1.vel.y -= impulse * ny;
                b1.vel.z -= impulse * nz;
                b2.vel.x += impulse * nx;
                b2.vel.y += impulse * ny;
                b2.vel.z += impulse * nz;

                if (isMixingActive && -velAlongNormal > 0.8) {
                  b1.angVel.x += (rvy * nz - rvz * ny) * 0.25;
                  b1.angVel.y += (rvz * nx - rvx * nz) * 0.25;
                  b2.angVel.x -= (rvy * nz - rvz * ny) * 0.25;
                  b2.angVel.y -= (rvz * nx - rvx * nz) * 0.25;
                }

                // Trigger physical ball collision sound when impact is strong enough
                if (step === 0 && isMixingActive && -velAlongNormal > 2.2) {
                  soundEngine.playBallCollisionSound(-velAlongNormal);
                }
              }
            }
          }
        }
      }

      // Sync Three.js Mesh positions & Inspected Ball Telemetry
      for (let i = 0; i < balls.length; i++) {
        balls[i].mesh.position.copy(balls[i].pos);
      }

      if (sim.inspectedBallId) {
        const targetBall = balls.find((b) => b.id === sim.inspectedBallId);
        if (targetBall) {
          highlightRingMesh.visible = true;
          highlightRingMesh.position.copy(targetBall.pos);
          highlightRingMesh.lookAt(camera.position);

          if (sim.followBallMode) {
            controls.target.lerp(targetBall.pos, 0.15);
          }

          if (now - uiInspectorTimer > 150) {
            uiInspectorTimer = now;
            setInspectedBall({
              id: targetBall.id,
              label: targetBall.label,
              state: targetBall.state,
              speed: targetBall.vel.length().toFixed(2),
              pos: `${targetBall.pos.x.toFixed(2)}, ${targetBall.pos.y.toFixed(2)}, ${targetBall.pos.z.toFixed(2)}`,
            });
          }
        }
      } else {
        highlightRingMesh.visible = false;
      }

      // Optional Broadcast Auto Director Camera
      if (sim.cinematicCam && !sim.followBallMode) {
        const transitBall = balls.find((b) => b.state === 'CHUTE_TRANSIT');
        if (transitBall) {
          controls.target.lerp(transitBall.pos, 0.08);
          camera.position.lerp(new THREE.Vector3(1.2, -2.2, 6.2), 0.04);
        } else if (sim.trapdoorOpen) {
          controls.target.lerp(new THREE.Vector3(0, -1.8, 0), 0.05);
          camera.position.lerp(new THREE.Vector3(0, -1.0, 8.2), 0.03);
        } else {
          controls.target.lerp(new THREE.Vector3(0, -0.3, 0), 0.04);
        }
      }
    };

    let lastTime = performance.now();
    const animate = (now) => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(0.033, (now - lastTime) / 1000);
      lastTime = now;

      stepPhysics(dt);
      controls.update();
      renderer.render(scene, camera);
    };

    animFrameId = requestAnimationFrame(animate);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w > 50) {
          camera.aspect = w / height;
          camera.updateProjectionMatrix();
          renderer.setSize(w, height);
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.dispose();
    };
  }, []);

  const buildOfficialDrawNumbersFromBalls = (targetGame, ballsList) => {
    const normalBalls = ballsList.filter((b) => !b.isBonus).map((b) => String(b.label));
    const bonusBallObj = ballsList.find((b) => b.isBonus);

    if (targetGame === 'max3d' || targetGame === 'max3dpro') {
      const triplets = [];
      if (normalBalls.length >= 6 && normalBalls[0]?.length === 1) {
        triplets.push(`${normalBalls[0]}${normalBalls[1]}${normalBalls[2]}`);
        triplets.push(`${normalBalls[3]}${normalBalls[4]}${normalBalls[5]}`);
      } else {
        normalBalls.forEach((item) => {
          if (item.length === 3) triplets.push(item);
        });
      }
      while (triplets.length < 20) {
        triplets.push(String(Math.floor(Math.random() * 1000)).padStart(3, '0'));
      }
      return {
        numbers: triplets.slice(0, 20),
        bonusNumber: null,
      };
    }

    const sortedNormals = [...normalBalls].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    return {
      numbers: sortedNormals,
      bonusNumber: bonusBallObj ? String(bonusBallObj.label) : null,
    };
  };

  const handleSavePhysicalDrawToDB = async (customBallsList = null) => {
    const activeList = Array.isArray(customBallsList) ? customBallsList : drawnBalls;
    if (activeList.length === 0) {
      message.warning('Chưa có bóng nào được rút ra khay!');
      return;
    }
    setSavingResult(true);
    try {
      const activeGame = simRef.current.gameType || gameType;
      const { numbers, bonusNumber } = buildOfficialDrawNumbersFromBalls(activeGame, activeList);

      const res = await vietlottApi.createDraw({
        gameType: activeGame,
        numbers,
        bonusNumber,
        autoGenerate: false,
        sourceMode: 'studio3d',
      });

      hasSettledCurrentSpinRef.current = true;
      setLastSettledSession(res);
      await fetchStudioSessionData();
      if (onRefreshDashboard) onRefreshDashboard();

      if (res.settledTicketsCount > 0) {
        message.success(
          `🎯 Đã chốt Kỳ ${res.draw.drawId} — Chấm ${res.settledTicketsCount} vé: Thắng/Hòa ${res.settledWinnersCount} vé | Tổng thưởng: ${formatVND(res.totalPrizeWon)} (ROI: ${res.roiPct >= 0 ? '+' : ''}${res.roiPct}%)!`
        );
      } else {
        message.success(
          `Đã ghi nhận kết quả phiên quay thử 3D Kỳ ${res.draw.drawId} vào Bảng Nhật Ký Mô Phỏng!`
        );
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setSavingResult(false);
    }
  };

  // Auto-settle when 3D physical draw completes
  useEffect(() => {
    if (
      machinePhase === 'COMPLETED' &&
      autoSettleRef.current &&
      !hasSettledCurrentSpinRef.current &&
      simRef.current.drawnList.length >= simRef.current.targetDrawCount
    ) {
      handleSavePhysicalDrawToDB(simRef.current.drawnList);
    }
  }, [machinePhase]);

  // 1-Click Fast Spin & Immediate Settlement for testing tickets rapidly
  const handleFastInstantDrawAndSettle = async () => {
    const sim = simRef.current;
    const activeGame = sim.gameType || gameType;
    initBallsForGame(activeGame);

    setTimeout(async () => {
      const s = simRef.current;
      const pool = [...s.balls];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      const selected = pool.slice(0, s.targetDrawCount);
      const instantDrawn = [];
      const spacing = s.targetDrawCount > 10 ? BALL_RADIUS * 1.12 : BALL_RADIUS * 2.08;

      s.balls.forEach((b) => {
        b.state = 'IN_CHAMBER';
        b.pos.set((Math.random() - 0.5) * 2.2, -1.6 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6);
        b.vel.set(0, 0, 0);
        b.mesh.position.copy(b.pos);
      });

      selected.forEach((b, idx) => {
        b.state = 'ON_LEFT_TRAY';
        b.trayOrderIndex = idx;
        b.isBonusBall = activeGame === 'power655' && idx === 6;
        const stopX = TRAY_LEFT_POS.x + 0.28 + idx * spacing;
        const ratioFromLeft = (stopX - TRAY_LEFT_POS.x) / TRAY_DX;
        const stopY = TRAY_LEFT_POS.y + ratioFromLeft * TRAY_DY + BALL_RADIUS * 0.92;
        b.pos.set(stopX, stopY, TRAY_LEFT_POS.z);
        b.vel.set(0, 0, 0);
        b.mesh.position.copy(b.pos);

        if (b.isBonusBall) {
          const goldTex = createBallTexture(b.label, BALL_PALETTES.power655, true);
          b.mesh.material.map = goldTex;
          b.mesh.material.needsUpdate = true;
        }

        instantDrawn.push({
          label: b.label,
          isBonus: b.isBonusBall,
          order: idx + 1,
        });
      });

      s.tubeGateOpen = true;
      s.trapdoorOpen = false;
      s.drawnList = instantDrawn;
      s.phase = 'COMPLETED';
      hasSettledCurrentSpinRef.current = true;
      setDrawnBalls(instantDrawn);
      setMachinePhase('COMPLETED');
      soundEngine.playDrawCompleteFanfare();
      await handleSavePhysicalDrawToDB(instantDrawn);
    }, 60);
  };

  const handleResetSimulationData = async () => {
    setResettingSim(true);
    try {
      const res = await vietlottApi.resetSimulation();
      setLastSettledSession(null);
      await fetchStudioSessionData();
      if (onRefreshDashboard) onRefreshDashboard();
      initBallsForGame(gameType);
      message.success(
        res.message || 'Đã xóa sạch dữ liệu mô phỏng và vé mô phỏng (Giữ nguyên 100% dữ liệu Vietlott thật)!'
      );
    } catch (err) {
      message.error(err.message);
    } finally {
      setResettingSim(false);
    }
  };

  const currentStepIndex =
    machinePhase === 'LOADED_IN_TUBES'
      ? 0
      : machinePhase === 'DROPPING_FROM_TUBES'
      ? 1
      : machinePhase === 'MIXING' || machinePhase === 'SELECTING_BALL'
      ? 2
      : 3;

  // Tickets currently waiting for this game type
  const activeGamePendingTickets = pendingTickets.filter((t) => t.gameType === gameType);
  const activePendingCost = activeGamePendingTickets.reduce(
    (sum, t) => sum + (t.ticketPrice || 0),
    0
  );

  // Live drawn numbers for real-time board matching highlight
  const liveMatchSet = new Set();
  if (gameType === 'max3d' || gameType === 'max3dpro') {
    const normals = drawnBalls.filter((b) => !b.isBonus).map((b) => b.label);
    if (normals.length >= 3) liveMatchSet.add(`${normals[0]}${normals[1]}${normals[2]}`);
    if (normals.length >= 6) liveMatchSet.add(`${normals[3]}${normals[4]}${normals[5]}`);
  } else {
    drawnBalls.forEach((b) => liveMatchSet.add(String(b.label)));
  }

  // Cumulative telemetry across all simulated 3D studio sessions
  const totalSimSessions = simulatedDraws.length;
  const totalSimTicketsSettled = simulatedDraws.reduce(
    (acc, d) => acc + (d.settledTicketsCount || 0),
    0
  );
  const totalSimWinners = simulatedDraws.reduce(
    (acc, d) => acc + (d.settledWinnersCount || 0),
    0
  );
  const totalSimBreakeven = simulatedDraws.reduce(
    (acc, d) => acc + (d.breakevenTicketsCount || 0),
    0
  );
  const totalSimLose = simulatedDraws.reduce((acc, d) => acc + (d.loseTicketsCount || 0), 0);
  const totalSimCost = simulatedDraws.reduce((acc, d) => acc + (d.totalTicketCost || 0), 0);
  const totalSimWon = simulatedDraws.reduce((acc, d) => acc + (d.totalPrizeWon || 0), 0);
  const totalSimNetProfit = totalSimWon - totalSimCost;
  const cumulativeWinRatePct =
    totalSimTicketsSettled > 0
      ? Number(((totalSimWinners / totalSimTicketsSettled) * 100).toFixed(1))
      : 0;
  const cumulativeBreakevenRatePct =
    totalSimTicketsSettled > 0
      ? Number(((totalSimBreakeven / totalSimTicketsSettled) * 100).toFixed(1))
      : 0;
  const cumulativeLoseRatePct =
    totalSimTicketsSettled > 0
      ? Number(((totalSimLose / totalSimTicketsSettled) * 100).toFixed(1))
      : 0;
  const cumulativeRoiPct =
    totalSimCost > 0 ? Number(((totalSimNetProfit / totalSimCost) * 100).toFixed(2)) : 0;

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {/* Active Simulated Tickets Loaded onto the 3D Studio Table */}
      <Card
        className="glass-card"
        style={{
          border:
            activeGamePendingTickets.length > 0
              ? '1px solid var(--border-gold)'
              : '1px solid var(--border-subtle)',
        }}
        title={
          <Space wrap>
            <ShoppingCartOutlined style={{ color: '#e11d48' }} />
            <span>
              Vé Mô Phỏng Đang Đặt Trên Bàn Trường Quay 3D ({GAME_META[gameType]?.name}:{' '}
              {activeGamePendingTickets.length} vé • Tổng vốn:{' '}
              <span className="mono-num" style={{ color: 'var(--primary-color)' }}>
                {formatVND(activePendingCost)}
              </span>
              )
            </span>
          </Space>
        }
        extra={
          <Space wrap>
            <span style={{ fontSize: 12 }}>Tự động chấm giải & ghi sổ khi quay xong:</span>
            <Switch
              size="small"
              checked={autoSettleOnComplete}
              onChange={(v) => setAutoSettleOnComplete(v)}
            />
            {onNavigateBuyWithNumbers && (
              <Button
                size="small"
                icon={<ShoppingCartOutlined />}
                onClick={() => onNavigateBuyWithNumbers({ gameType })}
              >
                + Mua Thêm Vé Mô Phỏng
              </Button>
            )}
          </Space>
        }
      >
        {activeGamePendingTickets.length === 0 ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <Text type="secondary">
              Hiện chưa có vé <strong>{GAME_META[gameType]?.name}</strong> nào đang chờ quay. Bạn vẫn có thể
              quay thử 3D tự do hoặc bấm sang tab <strong>Giả Lập Mua Vé</strong> để nạp dàn số từ Kế Hoạch Hòa
              Vốn / AI rồi mang sang đây quay đối chiếu tỷ lệ Win/Lose!
            </Text>
            {pendingTickets.length > 0 && (
              <Space wrap>
                <Text strong style={{ fontSize: 12 }}>
                  Vé đang chờ ở loại hình khác:
                </Text>
                {Array.from(new Set(pendingTickets.map((t) => t.gameType))).map((gKey) => (
                  <Button
                    key={gKey}
                    size="small"
                    type="primary"
                    ghost
                    onClick={() => {
                      setGameType(gKey);
                      initBallsForGame(gKey);
                    }}
                  >
                    Chuyển sang {GAME_META[gKey]?.name} (
                    {pendingTickets.filter((t) => t.gameType === gKey).length} vé)
                  </Button>
                ))}
              </Space>
            )}
          </div>
        ) : (
          <Row gutter={[12, 12]}>
            {activeGamePendingTickets.map((t) => (
              <Col xs={24} md={12} xl={8} key={t._id}>
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 6,
                    }}
                  >
                    <Space size={6}>
                      <Tag color="gold" className="mono-num" style={{ margin: 0, fontWeight: 700 }}>
                        {t.ticketCode}
                      </Tag>
                      <Text strong style={{ fontSize: 12.5 }}>
                        {t.strategyName || 'Vé mô phỏng'}
                      </Text>
                    </Space>
                    <Tag color="red" className="mono-num" style={{ margin: 0, fontWeight: 700 }}>
                      Vốn: {formatVND(t.ticketPrice)}
                    </Tag>
                  </div>
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    {(t.boards || []).map((b, bIdx) => (
                      <Space key={bIdx} size={4} wrap>
                        <Tag style={{ margin: 0, fontSize: 11 }}>Bộ {b.boardLabel}</Tag>
                        {(b.numbers || []).map((num, nIdx) => (
                          <LotteryBall
                            key={`${num}-${nIdx}`}
                            number={num}
                            size={26}
                            variant={GAME_META[t.gameType]?.ballVariant || 'crimson'}
                            isMatched={liveMatchSet.has(String(num))}
                          />
                        ))}
                      </Space>
                    ))}
                  </Space>
                </div>
              </Col>
            ))}
          </Row>
        )}
      </Card>

      {/* Top Control & Game Mode Bar */}
      <Card className="glass-card" styles={{ body: { padding: '16px 20px' } }}>
        <Row gutter={[16, 16]} align="middle" justify="space-between">
          <Col xs={24} lg={11}>
            <Segmented
              block
              size="large"
              value={gameType}
              onChange={(val) => {
                setGameType(val);
                initBallsForGame(val);
              }}
              options={[
                { label: '🔥 Power 6/55', value: 'power655' },
                { label: '💎 Mega 6/45', value: 'mega645' },
                { label: '🎯 Max 3D / 3D+', value: 'max3d' },
                { label: '👑 Max 3D Pro', value: 'max3dpro' },
                { label: '⚡ Keno', value: 'keno' },
              ]}
            />
          </Col>

          <Col xs={24} lg={13} style={{ textAlign: 'right' }}>
            <Space wrap>
              {machinePhase === 'LOADED_IN_TUBES' ? (
                <Button
                  type="primary"
                  icon={<PlayCircleFilled />}
                  onClick={handleReleaseTopTubes}
                  style={{ fontWeight: 600 }}
                >
                  1. Xả 5 Ống & Quay Vật Lý 3D (Space)
                </Button>
              ) : (
                <>
                  <Button
                    type="primary"
                    disabled={trapdoorOpenUI || machinePhase === 'COMPLETED'}
                    icon={<DownCircleOutlined />}
                    onClick={handleOpenRearTrapdoor}
                  >
                    Mở Lỗ Bắt 1 Bóng (Space)
                  </Button>
                  <Tooltip title="Tạo luồng xung lực cơ học hất tung các bóng trong lồng (Phím tắt: B)">
                    <Button
                      icon={<RocketFilled style={{ color: '#f59e0b' }} />}
                      onClick={handleTurboBurst}
                    >
                      Đảo Tung Bóng (B)
                    </Button>
                  </Tooltip>
                  <Button
                    icon={isPaused ? <PlayCircleFilled /> : <PauseCircleOutlined />}
                    onClick={() => setIsPaused(!isPaused)}
                  >
                    {isPaused ? 'Tiếp Tục' : 'Tạm Dừng'}
                  </Button>
                </>
              )}

              <Tooltip title="Rút nhanh toàn bộ bóng của kỳ quay này ra khay 3D và tự động chấm giải vé mô phỏng ngay lập tức">
                <Button
                  type="primary"
                  ghost
                  loading={savingResult}
                  icon={<ThunderboltFilled />}
                  onClick={handleFastInstantDrawAndSettle}
                  style={{ fontWeight: 600 }}
                >
                  ⚡ Quay Nhanh Tức Thì & Chấm Giải Ngay
                </Button>
              </Tooltip>

              <Button icon={<ReloadOutlined />} onClick={() => initBallsForGame(gameType)}>
                Nạp Lại 5 Ống (R)
              </Button>
            </Space>
          </Col>
        </Row>

        <Divider style={{ margin: '14px 0' }} />

        <Steps
          size="small"
          current={currentStepIndex}
          items={[
            {
              title: '1. Nạp 5 Ống Cao',
              description: 'Click vào 5 ống hoặc bấm Space để mở chốt',
            },
            {
              title: '2. Xả Bóng Trọng Lực',
              description: 'Rơi tự do từ 5 ống xuống lồng xoay',
            },
            {
              title: '3. Đảo Trộn & Mở Lỗ Sau',
              description: 'Click vòng đỏ đáy lồng sau để mở van bắt bóng',
            },
            {
              title: '4. Lăn Ra Khay & Chấm Giải Vé',
              description: 'Tự động đối chiếu vé đã mua, tính Win/Lose & ROI',
            },
          ]}
        />
      </Card>

      {/* Main 3D Viewport & Live Telemetry Sidebar */}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={17}>
          <Card
            className="glass-card"
            styles={{ body: { padding: 12, position: 'relative' } }}
            title={
              <Space wrap>
                <VideoCameraOutlined style={{ color: '#f59e0b' }} />
                <span>
                  Trường Quay 3D Tương Tác Trực Tiếp — Click vào Ống Cao, Lỗ Thoát Đáy hoặc Quả Bóng Bất Kỳ!
                </span>
              </Space>
            }
            extra={
              <Space size={6} wrap>
                <Button size="small" icon={<AimOutlined />} onClick={() => setCameraView('overview')}>
                  1. Toàn Cảnh
                </Button>
                <Button size="small" onClick={() => setCameraView('tubes')}>
                  2. 5 Ống Cao
                </Button>
                <Button size="small" onClick={() => setCameraView('rear_rotor')}>
                  3. Vòng Xoay Sau
                </Button>
                <Button size="small" onClick={() => setCameraView('exit_hole')}>
                  4. Lỗ Cuối Lồng Sau
                </Button>
                <Button size="small" onClick={() => setCameraView('left_tray')}>
                  5. Khay Nghiêng Trái
                </Button>
              </Space>
            }
          >
            <div
              ref={mountRef}
              style={{
                width: '100%',
                height: 640,
                borderRadius: 14,
                overflow: 'hidden',
                cursor: 'pointer',
                border: '1px solid var(--border-subtle)',
              }}
            />

            {/* Floating Interactive Ball Inspector HUD inside 3D Viewport */}
            {inspectedBall && (
              <div
                style={{
                  position: 'absolute',
                  top: 24,
                  left: 24,
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: 'rgba(15, 23, 42, 0.88)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid #f59e0b',
                  color: '#f8fafc',
                  zIndex: 20,
                  minWidth: 240,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <Space>
                    <LotteryBall number={inspectedBall.label} size={32} variant="gold" />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>
                        Đang Theo Dõi Bóng #{inspectedBall.label}
                      </div>
                      <Tag color="gold" style={{ margin: 0, fontSize: 10 }}>
                        {BALL_STATE_VI[inspectedBall.state] || inspectedBall.state}
                      </Tag>
                    </div>
                  </Space>
                  <Button
                    size="small"
                    type="text"
                    style={{ color: '#94a3b8' }}
                    onClick={() => {
                      simRef.current.inspectedBallId = null;
                      setInspectedBall(null);
                      setFollowBallMode(false);
                    }}
                  >
                    ✕
                  </Button>
                </div>
                <div className="mono-num" style={{ fontSize: 12, lineHeight: 1.6 }}>
                  <div>• Vận tốc tức thời: <strong>{inspectedBall.speed} m/s</strong></div>
                  <div>• Tọa độ 3D: <strong>({inspectedBall.pos})</strong></div>
                </div>
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12 }}>Camera bám theo bóng này:</span>
                  <Switch
                    size="small"
                    checked={followBallMode}
                    onChange={(v) => setFollowBallMode(v)}
                  />
                </div>
              </div>
            )}

            {/* Live Vietnamese MC Teleprompter / Subtitle Banner */}
            <div
              style={{
                position: 'absolute',
                bottom: 58,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 20px',
                borderRadius: 24,
                background: 'rgba(15, 23, 42, 0.88)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(245, 158, 11, 0.55)',
                color: '#fef08a',
                fontWeight: 600,
                fontSize: 13,
                zIndex: 15,
                maxWidth: '92%',
                textAlign: 'center',
                boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
                pointerEvents: 'none',
              }}
            >
              {liveSubtitle}
            </div>

            {/* Bottom Keyboard & Mouse Interactive Guide Bar */}
            <div
              style={{
                marginTop: 10,
                padding: '8px 14px',
                borderRadius: 10,
                background: 'var(--surface-elevated)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                fontSize: 12,
              }}
            >
              <Space wrap size={12}>
                <span>🖱️ <strong>Click 5 Ống Cao</strong>: Xả bóng</span>
                <span>🖱️ <strong>Click Lỗ Đáy Sau</strong>: Mở van bắt bóng</span>
                <span>🖱️ <strong>Click Bóng 3D</strong>: Soi vận tốc & bám Camera</span>
              </Space>
              <Space wrap size={8}>
                <Tag color="crimson">Space: Xả / Bắt bóng</Tag>
                <Tag color="gold">Phím B: Đảo tung bóng</Tag>
                <Tag color="blue">Phím 1-5: Đổi góc Camera</Tag>
              </Space>
            </div>
          </Card>
        </Col>

        {/* Right Sidebar: Studio Audio/Music Mixer, Mechanical Controls & Drawn Balls */}
        <Col xs={24} xl={7}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {/* Studio Sound, BGM & Vietnamese MC Voice Card */}
            <Card
              className="glass-card"
              size="small"
              title={
                <Space>
                  <CustomerServiceFilled style={{ color: '#e11d48' }} />
                  <span>Bàn Mixer Âm Thanh & Nhạc Trường Quay</span>
                </Space>
              }
            >
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space>
                    <CustomerServiceFilled style={{ color: '#f59e0b' }} />
                    <Text>Nhạc nền Xổ Số Truyền Hình:</Text>
                  </Space>
                  <Switch
                    checked={bgmEnabled}
                    onChange={handleToggleBGM}
                    checkedChildren="Đang phát"
                    unCheckedChildren="Tắt"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space>
                    <SoundFilled style={{ color: '#10b981' }} />
                    <Text>Âm thanh bóng va đập vật lý:</Text>
                  </Space>
                  <Switch
                    checked={sfxEnabled}
                    onChange={(v) => setSfxEnabled(v)}
                    checkedChildren="Bật"
                    unCheckedChildren="Tắt"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Space>
                    <AudioFilled style={{ color: '#3b82f6' }} />
                    <Text>Giọng đọc MC công bố số (Tiếng Việt):</Text>
                  </Space>
                  <Switch
                    checked={voiceEnabled}
                    onChange={(v) => setVoiceEnabled(v)}
                    checkedChildren="Bật"
                    unCheckedChildren="Tắt"
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <Text type="secondary">Âm lượng tổng:</Text>
                    <Text strong className="mono-num">{volume}%</Text>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    value={volume}
                    onChange={(val) => setVolume(val)}
                    style={{ margin: '6px 0 2px 0' }}
                  />
                </div>

                <Button
                  block
                  size="small"
                  type="dashed"
                  icon={<AudioFilled style={{ color: '#f59e0b' }} />}
                  onClick={() =>
                    soundEngine.announceFullDrawSummary(
                      GAME_META[gameType]?.name || 'Power 6 trên 55',
                      drawnBalls
                    )
                  }
                >
                  🎙️ Nghe Giọng MC Tiếng Việt Đọc Kết Quả
                </Button>
              </Space>
            </Card>

            {/* Mechanical & Camera Controls */}
            <Card
              className="glass-card"
              title="Điều Khiển Cơ Khí & Góc Máy Đạo Diễn"
              size="small"
            >
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text>Tự động mở lỗ sau theo chu kỳ:</Text>
                  <Switch
                    checked={autoMode}
                    onChange={(v) => setAutoMode(v)}
                    checkedChildren="Tự động"
                    unCheckedChildren="Thủ công"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text>Camera Đạo Diễn tự lia theo bóng:</Text>
                  <Switch
                    checked={cinematicCam}
                    onChange={(v) => setCinematicCam(v)}
                    checkedChildren="Bật"
                    unCheckedChildren="Tắt"
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Text>Tốc độ Vòng xoay sau & Cánh đảo:</Text>
                    <Text strong className="mono-num" style={{ color: '#f59e0b' }}>
                      {rotorRpm} RPM
                    </Text>
                  </div>
                  <Slider
                    min={20}
                    max={85}
                    value={rotorRpm}
                    onChange={(val) => setRotorRpm(val)}
                    style={{ margin: '6px 0 2px 0' }}
                  />
                </div>

                <div
                  style={{
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-elevated)',
                    fontSize: 12,
                    lineHeight: 1.65,
                  }}
                >
                  <div>• Đường kính bóng chuẩn: <strong>50.0 mm (78.5g)</strong></div>
                  <div>
                    • Van lỗ cuối lồng sau:{' '}
                    {trapdoorOpenUI ? (
                      <Tag color="success">ĐANG MỞ (CHỜ BÓNG LỌT LỖ)</Tag>
                    ) : (
                      <Tag color="error">ĐANG ĐÓNG</Tag>
                    )}
                  </div>
                </div>
              </Space>
            </Card>

            {/* Drawn Balls on the Front-Left Inclined Tray */}
            <Card
              className="glass-card"
              style={{ border: '1px solid var(--border-gold)' }}
              title={
                <Space>
                  <ThunderboltFilled style={{ color: '#f59e0b' }} />
                  <span>
                    Khay Nghiêng Trái ({drawnBalls.length}/{simRef.current.targetDrawCount} bóng)
                  </span>
                </Space>
              }
            >
              <Space direction="vertical" size={14} style={{ width: '100%' }}>
                {drawnBalls.length === 0 ? (
                  <Alert
                    type="info"
                    showIcon
                    icon={<InfoCircleOutlined />}
                    message="Sẵn sàng mở thưởng"
                    description="Click 5 ống cao để quay vật lý 3D hoặc bấm nút '⚡ Quay Nhanh Tức Thì & Chấm Giải Ngay' để đối soát vé mô phỏng!"
                  />
                ) : (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      background: 'var(--surface-elevated)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      justifyContent: 'center',
                    }}
                  >
                    {drawnBalls.map((item, idx) => (
                      <div key={idx} style={{ textAlign: 'center' }}>
                        <LotteryBall
                          number={item.label}
                          size={44}
                          variant={GAME_META[gameType]?.ballVariant || 'crimson'}
                          isBonus={item.isBonus}
                        />
                        <div className="mono-num" style={{ fontSize: 11, marginTop: 4, opacity: 0.75 }}>
                          {item.isBonus ? 'ĐB' : `#${item.order}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {drawnBalls.length > 0 && (
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    <Button
                      type="primary"
                      block
                      size="large"
                      icon={<SaveOutlined />}
                      loading={savingResult}
                      onClick={() => handleSavePhysicalDrawToDB()}
                    >
                      Chốt Kết Quả & Chấm Giải Vé Mô Phỏng
                    </Button>
                    {onAnalyzeFromStudio && (
                      <Button
                        block
                        icon={<BarChartOutlined />}
                        onClick={() => {
                          const { numbers } = buildOfficialDrawNumbersFromBalls(gameType, drawnBalls);
                          onAnalyzeFromStudio({
                            targetTab:
                              gameType === 'max3d' || gameType === 'max3dpro'
                                ? 'max3d_hub'
                                : 'analytics',
                            gameType,
                            dataSource: 'all',
                            drawnNumbers: numbers,
                          });
                        }}
                      >
                        Nạp Kết Quả Vừa Quay Sang Phân Tích AI / Soi Cầu →
                      </Button>
                    )}
                  </Space>
                )}
              </Space>
            </Card>
          </Space>
        </Col>
      </Row>

      {/* Latest Settled Session Outcome & Cross-Tab Data Feedback Card */}
      {lastSettledSession && lastSettledSession.draw && (
        <Card
          className="glass-card"
          style={{
            border: '2px solid #10b981',
            background: 'var(--surface-elevated)',
          }}
          title={
            <Space wrap>
              <CheckCircleFilled style={{ color: '#10b981', fontSize: 18 }} />
              <span>
                Báo Cáo Kết Quả Phiên Quay Thử Vừa Chốt: Kỳ {lastSettledSession.draw.drawId} (
                {GAME_META[lastSettledSession.draw.gameType]?.name})
              </span>
              <Tag color="green" className="mono-num">
                Win Rate: {lastSettledSession.winRatePct || 0}% | Hòa Vốn/Lãi:{' '}
                {lastSettledSession.breakevenRatePct || 0}% | Lose:{' '}
                {lastSettledSession.loseRatePct || 0}%
              </Tag>
            </Space>
          }
          extra={
            <Space wrap size={8}>
              {onAnalyzeFromStudio && (
                <>
                  <Button
                    size="small"
                    type="primary"
                    icon={<BarChartOutlined />}
                    onClick={() =>
                      onAnalyzeFromStudio({
                        targetTab: 'analytics',
                        gameType: lastSettledSession.draw.gameType,
                        dataSource: 'all',
                        drawnNumbers: lastSettledSession.draw.numbers,
                      })
                    }
                  >
                    Nạp Vào Thống Kê & Soi Cầu AI
                  </Button>
                  <Button
                    size="small"
                    icon={<RocketFilled />}
                    onClick={() =>
                      onAnalyzeFromStudio({
                        targetTab: 'max3d_hub',
                        gameType:
                          lastSettledSession.draw.gameType === 'max3dpro' ? 'max3dpro' : 'max3d',
                        dataSource: 'all',
                        drawnNumbers: lastSettledSession.draw.numbers,
                      })
                    }
                  >
                    Nạp Vào Phân Tích Max 3D
                  </Button>
                  <Button
                    size="small"
                    icon={<DatabaseFilled />}
                    onClick={() =>
                      onAnalyzeFromStudio({
                        targetTab: 'realdata',
                        gameType: lastSettledSession.draw.gameType,
                        drawnNumbers: lastSettledSession.draw.numbers,
                      })
                    }
                  >
                    Nạp Vào Kế Hoạch Hòa Vốn
                  </Button>
                </>
              )}
            </Space>
          }
        >
          <Row gutter={[16, 16]} align="middle">
            <Col xs={24} lg={10}>
              <div style={{ marginBottom: 8 }}>
                <Text type="secondary">Dãy bóng mở thưởng tại Trường Quay 3D:</Text>
              </div>
              <Space size={8} wrap>
                {(lastSettledSession.draw.numbers || []).slice(0, 8).map((num, idx) => (
                  <LotteryBall
                    key={idx}
                    number={num}
                    size={38}
                    variant={GAME_META[lastSettledSession.draw.gameType]?.ballVariant || 'crimson'}
                  />
                ))}
                {lastSettledSession.draw.bonusNumber && (
                  <LotteryBall
                    number={lastSettledSession.draw.bonusNumber}
                    size={38}
                    isBonus
                    tooltip="Bóng đặc biệt"
                  />
                )}
              </Space>
            </Col>
            <Col xs={24} lg={14}>
              <Row gutter={[12, 12]}>
                <Col xs={12} sm={6}>
                  <Statistic
                    title="Số Vé Đã Chấm"
                    value={lastSettledSession.settledTicketsCount || 0}
                    suffix={`(${lastSettledSession.settledWinnersCount || 0} trúng)`}
                    valueStyle={{ fontSize: 17, fontWeight: 700 }}
                  />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic
                    title="Tổng Tiền Mua Vé"
                    value={formatVND(lastSettledSession.totalTicketCost || 0)}
                    valueStyle={{ fontSize: 16, fontWeight: 700 }}
                  />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic
                    title="Tổng Tiền Trúng"
                    value={formatVND(lastSettledSession.totalPrizeWon || 0)}
                    valueStyle={{ fontSize: 16, fontWeight: 700, color: '#059669' }}
                  />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic
                    title="Lãi/Lỗ & ROI Phiên"
                    value={`${(lastSettledSession.netProfit || 0) >= 0 ? '+' : ''}${formatVND(
                      lastSettledSession.netProfit || 0
                    )} (${lastSettledSession.roiPct || 0}%)`}
                    valueStyle={{
                      fontSize: 15,
                      fontWeight: 800,
                      color: (lastSettledSession.netProfit || 0) >= 0 ? '#059669' : '#dc2626',
                    }}
                  />
                </Col>
              </Row>
            </Col>
          </Row>
        </Card>
      )}

      {/* Full Historical Log of 3D Studio Simulation Draws & Win/Lose/ROI Telemetry */}
      <Card
        className="glass-card"
        title={
          <Space wrap>
            <TrophyFilled style={{ color: '#f59e0b' }} />
            <span>
              Bảng Nhật Ký Trường Quay 3D — Ghi Chép Dãy Mua, Số Trùng, Tiền Thắng & Tỷ Lệ Win/Lose/ROI
            </span>
          </Space>
        }
        extra={
          <Space wrap>
            <Button
              size="small"
              icon={<SyncOutlined spin={loadingSessionData} />}
              onClick={fetchStudioSessionData}
            >
              Làm mới nhật ký
            </Button>
            <Popconfirm
              title="Reset xóa toàn bộ dữ liệu quay mô phỏng & vé mô phỏng?"
              description="Thao tác này chỉ xóa các kỳ quay thử 3D và vé mô phỏng để bạn test lại từ đầu. Toàn bộ 100% kết quả Vietlott thật (từ #00001 đến mới nhất) được giữ nguyên tuyệt đối."
              okText="Đồng ý Reset Mô Phỏng"
              cancelText="Hủy"
              okButtonProps={{ danger: true, loading: resettingSim }}
              onConfirm={handleResetSimulationData}
            >
              <Button danger size="small" icon={<ClearOutlined />} loading={resettingSim}>
                Reset Xóa Data Mô Phỏng & Vé Mô Phỏng (Giữ Data Thật)
              </Button>
            </Popconfirm>
          </Space>
        }
      >
        <Row gutter={[14, 14]} style={{ marginBottom: 16 }}>
          <Col xs={12} md={4}>
            <Card size="small" className="glass-card">
              <Statistic
                title="Tổng Phiên Quay 3D"
                value={totalSimSessions}
                suffix={`(${totalSimTicketsSettled} vé)`}
                valueStyle={{ fontSize: 17, fontWeight: 700 }}
              />
            </Card>
          </Col>
          <Col xs={12} md={5}>
            <Card size="small" className="glass-card">
              <Statistic
                title="Tỷ Lệ Trúng (Win Rate)"
                value={cumulativeWinRatePct}
                suffix={`% (${totalSimWinners}/${totalSimTicketsSettled})`}
                valueStyle={{ fontSize: 17, fontWeight: 700, color: '#059669' }}
              />
            </Card>
          </Col>
          <Col xs={12} md={5}>
            <Card size="small" className="glass-card">
              <Statistic
                title="Tỷ Lệ Hòa Vốn+ / Lose"
                value={cumulativeBreakevenRatePct}
                suffix={`% | Thua: ${cumulativeLoseRatePct}%`}
                valueStyle={{ fontSize: 17, fontWeight: 700, color: '#2563eb' }}
              />
            </Card>
          </Col>
          <Col xs={12} md={5}>
            <Card size="small" className="glass-card">
              <Statistic
                title="Tổng Vốn / Tổng Thưởng"
                value={formatVND(totalSimCost)}
                formatter={() => (
                  <span className="mono-num" style={{ fontSize: 14.5, fontWeight: 700 }}>
                    {formatVND(totalSimCost)} →{' '}
                    <span style={{ color: '#059669' }}>{formatVND(totalSimWon)}</span>
                  </span>
                )}
              />
            </Card>
          </Col>
          <Col xs={24} md={5}>
            <Card size="small" className="glass-card">
              <Statistic
                title="Lợi Nhuận Ròng & ROI"
                value={totalSimNetProfit}
                formatter={() => (
                  <span
                    className="mono-num"
                    style={{
                      fontSize: 15.5,
                      fontWeight: 800,
                      color: totalSimNetProfit >= 0 ? '#059669' : '#dc2626',
                    }}
                  >
                    {totalSimNetProfit >= 0 ? '+' : ''}
                    {formatVND(totalSimNetProfit)} ({cumulativeRoiPct >= 0 ? '+' : ''}
                    {cumulativeRoiPct}%)
                  </span>
                )}
              />
            </Card>
          </Col>
        </Row>

        <Table
          rowKey="_id"
          loading={loadingSessionData}
          dataSource={simulatedDraws}
          pagination={{ pageSize: 6 }}
          locale={{
            emptyText: (
              <Empty description="Chưa có phiên quay thử mô phỏng nào (Dữ liệu mô phỏng đã được Reset sạch)" />
            ),
          }}
          columns={[
            {
              title: 'Kỳ Quay Thử & Loại Hình',
              key: 'drawInfo',
              width: 175,
              render: (_, r) => (
                <div>
                  <Tag color={GAME_META[r.gameType]?.badgeColor || 'crimson'}>
                    {GAME_META[r.gameType]?.name}
                  </Tag>
                  <div className="mono-num" style={{ fontWeight: 700, marginTop: 4 }}>
                    Kỳ: {r.drawId}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {dayjs(r.drawDate).format('DD/MM/YYYY HH:mm')}
                  </div>
                </div>
              ),
            },
            {
              title: 'Kết Quả Bóng Mở Thưởng 3D',
              key: 'numbers',
              width: 260,
              render: (_, r) => (
                <Space size={6} wrap>
                  {(r.numbers || []).slice(0, 6).map((n, idx) => (
                    <LotteryBall
                      key={`${n}-${idx}`}
                      number={n}
                      size={30}
                      variant={GAME_META[r.gameType]?.ballVariant || 'crimson'}
                    />
                  ))}
                  {r.bonusNumber && (
                    <LotteryBall number={r.bonusNumber} size={30} isBonus />
                  )}
                  {(r.numbers || []).length > 6 && (
                    <Tag className="mono-num" style={{ margin: 0 }}>
                      +{r.numbers.length - 6} bộ
                    </Tag>
                  )}
                </Space>
              ),
            },
            {
              title: 'Dãy Vé Đã Mua & Ghi Chép Số Trùng',
              key: 'ticketSummaries',
              render: (_, r) => {
                const summaries = r.ticketSummaries || [];
                if (summaries.length === 0) {
                  return (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Quay thử tự do (Không đặt vé trước)
                    </Text>
                  );
                }
                return (
                  <Space direction="vertical" size={6} style={{ width: '100%' }}>
                    {summaries.map((ts, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '6px 8px',
                          borderRadius: 6,
                          background: 'var(--surface-subtle)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 12,
                        }}
                      >
                        <Space size={6} wrap>
                          <Tag color="gold" className="mono-num" style={{ margin: 0 }}>
                            {ts.ticketCode}
                          </Tag>
                          <Text strong>{ts.strategyName}</Text>
                          <span className="mono-num">Vốn: {formatVND(ts.ticketPrice)}</span>
                          {ts.totalWinAmount > 0 ? (
                            <Tag color="success" className="mono-num" style={{ margin: 0 }}>
                              Trúng {ts.bestPrizeName}: +{formatVND(ts.totalWinAmount)}
                            </Tag>
                          ) : (
                            <Tag color="default" style={{ margin: 0 }}>
                              Không trùng giải
                            </Tag>
                          )}
                        </Space>
                        <div style={{ marginTop: 4 }}>
                          {(ts.boards || []).map((b, bIdx) => (
                            <Tag
                              key={bIdx}
                              color={(b.matchedNumbers || []).length > 0 ? 'green' : 'default'}
                              className="mono-num"
                              style={{ marginTop: 2 }}
                            >
                              Bộ {b.boardLabel}: [{(b.numbers || []).join(' ')}]
                              {(b.matchedNumbers || []).length > 0
                                ? ` → Trùng (${b.matchedNumbers.join(', ')})`
                                : ''}
                            </Tag>
                          ))}
                        </div>
                      </div>
                    ))}
                  </Space>
                );
              },
            },
            {
              title: 'Tỷ Lệ Win/Lose & ROI',
              key: 'rates',
              width: 205,
              align: 'right',
              render: (_, r) => (
                <div>
                  <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
                    <Tag color="success" className="mono-num" style={{ margin: 0 }}>
                      Win: {r.winRatePct || 0}%
                    </Tag>
                    <Tag color="blue" className="mono-num" style={{ margin: 0 }}>
                      Hòa+: {r.breakevenRatePct || 0}%
                    </Tag>
                    <Tag color="error" className="mono-num" style={{ margin: 0 }}>
                      Lose: {r.loseRatePct || 0}%
                    </Tag>
                  </Space>
                  <div className="mono-num" style={{ fontSize: 12, marginTop: 4 }}>
                    Vốn: {formatVND(r.totalTicketCost || 0)} | Thắng:{' '}
                    <strong style={{ color: '#059669' }}>{formatVND(r.totalPrizeWon || 0)}</strong>
                  </div>
                  <div
                    className="mono-num"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: (r.netProfit || 0) >= 0 ? '#059669' : '#dc2626',
                    }}
                  >
                    Lãi/Lỗ: {(r.netProfit || 0) >= 0 ? '+' : ''}
                    {formatVND(r.netProfit || 0)} ({r.roiPct || 0}%)
                  </div>
                </div>
              ),
            },
            {
              title: 'Nạp Phân Tích Ngược',
              key: 'actions',
              width: 195,
              align: 'right',
              render: (_, r) => (
                <Space direction="vertical" size={4} style={{ alignItems: 'flex-end' }}>
                  {onAnalyzeFromStudio && (
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<BarChartOutlined />}
                      onClick={() =>
                        onAnalyzeFromStudio({
                          targetTab:
                            r.gameType === 'max3d' || r.gameType === 'max3dpro'
                              ? 'max3d_hub'
                              : 'analytics',
                          gameType: r.gameType,
                          dataSource: 'all',
                          drawnNumbers: r.numbers,
                        })
                      }
                    >
                      Nạp Sang Phân Tích AI
                    </Button>
                  )}
                  {onNavigateBuyWithNumbers && (
                    <Button
                      size="small"
                      icon={<ShoppingCartOutlined />}
                      onClick={() =>
                        onNavigateBuyWithNumbers({
                          gameType: r.gameType,
                          numbers: (r.numbers || []).slice(
                            0,
                            r.gameType === 'max3d' || r.gameType === 'max3dpro' ? 2 : 6
                          ),
                          sourceTab: 'studio3d_retest',
                          strategyName: `Test lại bộ số Kỳ ${r.drawId}`,
                        })
                      }
                    >
                      Nạp Lại Mua Vé Mô Phỏng
                    </Button>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </Space>
  );
}
