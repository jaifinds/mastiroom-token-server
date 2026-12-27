import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import {
  createRadialShadowTexture,
  createWoodGrainTexture,
  dampFactor,
  disposeObject3DResources,
} from '@/components/three/proceduralTextures';
import {
  computeCameraPose,
  getRelativeSeatLayout,
  type CameraLookAngles,
  type TrickstersCameraPreset,
} from '@/domain/trickstersCamera';
import type {
  TrickstersHatId,
  TrickstersLeadingEffectId,
  TrickstersPlayerSeat,
  TrickstersQuestionEffectId,
  TrickstersThemeKind,
} from '@/types/tricksters';

import LOUNGE_BG from '../../../assets/images/tricksters_lounge_bg.jpg';
import TABLE_TOP_BG from '../../../assets/images/tricksters_table_top_bg.jpg';
import TABLE_POV_BG from '../../../assets/images/tricksters_table_pov_bg.jpg';

export type { TrickstersCameraPreset };

interface Tricksters3DSceneProps {
  cameraPreset: TrickstersCameraPreset;
  lookAnglesRef: React.MutableRefObject<CameraLookAngles>;
  seats: TrickstersPlayerSeat[];
  localPlayerId: string;
  activeTurnPlayerId: string | null;
  themeCard: TrickstersThemeKind | null;
  localHatId: TrickstersHatId;
  questionEffectId: TrickstersQuestionEffectId;
  leadingEffectId: TrickstersLeadingEffectId;
  questionBurstKey: number;
  playTossBurstKey: number;
  showDynamite: boolean;
  dynamiteTargetPlayerId: string | null;
  dynamiteExploded: boolean;
  dynamiteCutWires: number[];
  dynamiteFusesCut: number;
  playedCardCount: number;
}

interface GLViewModuleLike {
  GLView: React.ComponentType<{
    style?: unknown;
    onContextCreate: (
      gl: WebGLRenderingContext & {
        drawingBufferWidth: number;
        drawingBufferHeight: number;
        endFrameEXP: () => void;
      },
    ) => void;
  }>;
}

function getGLView(): GLViewModuleLike['GLView'] | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-gl') as GLViewModuleLike;
    return mod?.GLView ?? null;
  } catch {
    return null;
  }
}

const VEST_COLORS: Record<TrickstersHatId, number> = {
  fedora: 0x9a3412,
  tophat: 0x1e3a8a,
  visor: 0x0e7490,
  crown: 0x6b21a8,
};

const ACCENT_COLORS: Record<TrickstersHatId, number> = {
  fedora: 0xf59e0b,
  tophat: 0xfbbf24,
  visor: 0x38bdf8,
  crown: 0xfde047,
};

const THEME_COLORS: Record<TrickstersThemeKind, number> = {
  sun: 0xf59e0b,
  moon: 0x2563eb,
  star: 0x10b981,
};

function buildHatMesh(hatId: TrickstersHatId): THREE.Group {
  const g = new THREE.Group();
  const accent = ACCENT_COLORS[hatId] ?? 0xf59e0b;
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });

  if (hatId === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.05, 20), darkMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 18), darkMat);
    crown.position.y = 0.13;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.06, 18), accentMat);
    band.position.y = 0.05;
    g.add(brim, crown, band);
  } else if (hatId === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20), darkMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.46, 18), darkMat);
    crown.position.y = 0.23;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 18), accentMat);
    band.position.y = 0.08;
    g.add(brim, crown, band);
  } else if (hatId === 'visor') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 20), accentMat);
    band.rotation.x = Math.PI / 2;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.22), accentMat);
    crest.position.set(0, 0.04, 0.24);
    g.add(band, crest);
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 20), accentMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 5; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 6), accentMat);
      const a = (i / 5) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.25, 0.11, Math.sin(a) * 0.25);
      g.add(spike);
    }
  }
  return g;
}

function buildMiniDynamite(fusesRemaining: number, exploded: boolean): THREE.Group {
  const g = new THREE.Group();
  for (let i = -1; i <= 1; i += 1) {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }),
    );
    stick.rotation.z = Math.PI / 2;
    stick.position.set(0, 0, i * 0.07);
    g.add(stick);
  }
  for (let i = -1; i <= 1; i += 1) {
    const litColor = exploded ? 0xef4444 : i + 1 < fusesRemaining ? 0x22c55e : 0x27272a;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 8, 8),
      new THREE.MeshStandardMaterial({
        color: litColor,
        emissive: litColor,
        emissiveIntensity: i + 1 < fusesRemaining || exploded ? 1.2 : 0,
      }),
    );
    orb.position.set(i * 0.06, 0.058, 0);
    g.add(orb);
  }
  return g;
}

function buildArticulatedAvatar(
  hatId: TrickstersHatId,
  eliminated: boolean,
  fusesRemaining: number,
  handCount: number,
  isLocalSouth: boolean,
  shadowMat: THREE.MeshBasicMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const torsoColor = eliminated ? 0x334155 : (VEST_COLORS[hatId] ?? 0x9a3412);
  const accentColor = eliminated ? 0x64748b : (ACCENT_COLORS[hatId] ?? 0xf59e0b);
  const shirtMat = new THREE.MeshStandardMaterial({
    color: eliminated ? 0x475569 : 0xf1f5f9,
    roughness: 0.65,
  });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  // Soft radial contact shadow under chair & avatar
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.02, -0.05);
  group.add(shadowDisc);

  // Wooden chair back behind each player
  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.76, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x4d2e20, roughness: 0.72 }),
  );
  chairBack.position.set(0, 0.86, -0.34);
  group.add(chairBack);

  // Waistcoat body + rounded shoulder caps + crisp shirt collar + tie
  const body = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.36, 0.76, 16),
    new THREE.MeshStandardMaterial({ color: torsoColor, roughness: 0.5 }),
  );
  torso.position.y = 0.86;
  body.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.08), shirtMat);
  collar.position.set(0, 1.16, 0.25);
  body.add(collar);

  const tie = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.26, 4),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.38 }),
  );
  tie.rotation.x = Math.PI;
  tie.position.set(0, 0.99, 0.31);
  body.add(tie);

  // Articulated arms with rounded shoulders & dark gloved hands resting on the oak table
  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), shirtMat);
    shoulder.position.set(side * 0.31, 1.16, 0.02);
    body.add(shoulder);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.58, 10), shirtMat);
    sleeve.position.set(side * 0.34, 0.98, 0.22);
    sleeve.rotation.x = Math.PI / 2.2;
    sleeve.rotation.z = side * 0.24;
    body.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), gloveMat);
    hand.position.set(side * 0.28, 0.92, 0.52);
    body.add(hand);
  }

  // Head + visor mask + glowing eyes + switchable 3D hat (hidden slightly for South first-person seat)
  if (!isLocalSouth) {
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 18, 14),
      new THREE.MeshStandardMaterial({
        color: eliminated ? 0x475569 : 0xfff5e4,
        roughness: 0.4,
      }),
    );
    head.position.y = 1.5;
    body.add(head);

    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }),
    );
    mask.position.y = 1.52;
    body.add(mask);

    const eyeMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: eliminated ? 0.05 : 0.9,
    });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), eyeMat);
    eyeL.position.set(-0.11, 1.52, 0.3);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), eyeMat);
    eyeR.position.set(0.11, 1.52, 0.3);
    body.add(eyeL, eyeR);

    const hat = buildHatMesh(hatId);
    hat.position.y = 1.72;
    body.add(hat);
  }

  // Eliminated slump backwards matching u_spec.jpg
  if (eliminated) {
    body.rotation.x = -0.35;
    body.position.y = -0.06;
  }
  group.add(body);

  // Per-player fanned mini card stack resting on table in front of seat (matching u_reveal.jpg!)
  if (handCount > 0 && !eliminated) {
    const cardsGroup = new THREE.Group();
    cardsGroup.position.set(-0.22, 0.93, 0.86);
    const shown = Math.min(5, handCount);
    for (let i = 0; i < shown; i += 1) {
      const c = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.012, 0.24),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x1c1410 : 0x3b2618, roughness: 0.4 }),
      );
      c.position.set((i - (shown - 1) / 2) * 0.04, i * 0.008, 0);
      c.rotation.y = (i - (shown - 1) / 2) * 0.14;
      cardsGroup.add(c);
    }
    group.add(cardsGroup);
  }

  // Per-player 3-stick red dynamite prop resting on table (matching u_reveal.jpg!)
  const miniBomb = buildMiniDynamite(fusesRemaining, eliminated);
  miniBomb.position.set(0.28, 0.95, 0.88);
  group.add(miniBomb);

  return group;
}

function buildCafeEnvironment(scene: THREE.Scene): THREE.Mesh[] {
  const neonBars: THREE.Mesh[] = [];

  // Hardwood Floor + Dark Teal Circular Rug
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(15, 36),
    new THREE.MeshStandardMaterial({ color: 0x162d3d, roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(3.45, 40),
    new THREE.MeshStandardMaterial({ color: 0x1b3b4b, roughness: 0.96 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.012;
  scene.add(rug);

  // Curved Café Walls + Chair Rail Wainscoting (lean segment count for mid-range Android GPUs)
  const backWall = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 8.2, 6.2, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x183244, side: THREE.BackSide, roughness: 0.85 }),
  );
  backWall.position.y = 3.1;
  scene.add(backWall);

  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(8.1, 0.09, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0x4d2e20, roughness: 0.7 }),
  );
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 1.15;
  scene.add(rail);

  // Bar Counter + 3 Bar Stools (left wall matching u_spec.jpg)
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.12, 5.2),
    new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.6 }),
  );
  bar.position.set(-5.6, 0.56, -1.6);
  scene.add(bar);

  const barTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.1, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x855138, roughness: 0.45 }),
  );
  barTop.position.set(-5.6, 1.16, -1.6);
  scene.add(barTop);

  for (let i = 0; i < 3; i += 1) {
    const stoolTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.55 }),
    );
    stoolTop.position.set(-4.65, 0.78, -3.1 + i * 1.45);
    const stoolLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.06, 0.78, 8),
      new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.4 }),
    );
    stoolLeg.position.set(-4.65, 0.39, -3.1 + i * 1.45);
    scene.add(stoolTop, stoolLeg);
  }

  // Retro Glowing Arcade Cabinet (back-left matching u_reveal.jpg!)
  const arcade = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.25, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 }),
  );
  arcade.position.set(-3.4, 1.12, -5.8);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.58, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.1,
    }),
  );
  screen.position.set(-3.4, 1.45, -5.36);
  scene.add(arcade, screen);
  neonBars.push(screen);

  // Leather Diner Booths (right wall matching u_reveal.jpg!)
  for (let i = 0; i < 2; i += 1) {
    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.15, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65 }),
    );
    booth.position.set(5.6, 0.58, -2.5 + i * 2.5);
    scene.add(booth);
  }

  // Concentric Ring Dartboard (back-right wall matching u_reveal.jpg!)
  const dartOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.08, 24),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 }),
  );
  dartOuter.rotation.x = Math.PI / 2;
  dartOuter.position.set(3.1, 2.35, -6.2);
  const dartGreen = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.05, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0x16a34a }),
  );
  dartGreen.position.set(3.1, 2.35, -6.15);
  const dartBull = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.35 }),
  );
  dartBull.position.set(3.1, 2.35, -6.14);
  scene.add(dartOuter, dartGreen, dartBull);

  // Glowing Neon Wall Frames (Cyan + Magenta café ambiance matching u_spec.jpg!)
  const neonSpecs: Array<{ pos: [number, number, number]; w: number; color: number }> = [
    { pos: [-1.4, 3.55, -6.1], w: 2.3, color: 0x22d3ee },
    { pos: [-1.4, 3.05, -6.1], w: 1.5, color: 0xf472b6 },
    { pos: [-6.1, 3.35, -1.6], w: 2.6, color: 0x22d3ee },
  ];
  neonSpecs.forEach((spec, i) => {
    const barMesh = new THREE.Mesh(
      new THREE.BoxGeometry(i === 2 ? 0.08 : spec.w, 0.14, i === 2 ? spec.w : 0.08),
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 1.5,
      }),
    );
    barMesh.position.set(...spec.pos);
    scene.add(barMesh);
    neonBars.push(barMesh);
  });

  // 3 Green-Shaded Hanging Pendant Lamps with Glowing Warm Amber Bulbs
  const lampPositions: Array<[number, number, number]> = [
    [0, 3.9, 0],
    [-3.2, 3.7, -3.2],
    [3.2, 3.7, -3.2],
  ];
  const cordGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.4, 6);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x18181b });
  const shadeGeo = new THREE.ConeGeometry(0.46, 0.3, 18, 1, true);
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, side: THREE.DoubleSide, roughness: 0.45 });
  const bulbGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.8 });
  const beamGeo = new THREE.ConeGeometry(1.9, 3.6, 18, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  lampPositions.forEach(([lx, ly, lz]) => {
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.set(lx, ly + 1.2, lz);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.set(lx, ly, lz);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(lx, ly - 0.1, lz);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(lx, ly - 1.9, lz);
    scene.add(cord, shade, bulb, beam);
  });

  // Tabletop glowing coaster rings on café floor border
  const brassRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.48, 0.04, 8, 48),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.72 }),
  );
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 0.015;
  scene.add(brassRing);

  return neonBars;
}

/**
 * Full Hardware-Accelerated Three.js + `expo-gl` 3D Tricksters Cafe World.
 * Features:
 * - Articulated 3D players (min 3 / max 4) with chairs, waistcoats, gloved arms,
 *   switchable 3D hats, personal fanned mini-cards, and personal 3-stick dynamite props.
 * - Full café room props (bar counter, stools, booths, dartboard, arcade, neon bars, lamps).
 * - Interactive drag-to-look-around orbit camera driven directly via `lookAnglesRef` (60fps).
 * - Flying 3D card toss arc, upright Theme Card centerpiece, 3D pliers snip animation,
 *   3-light green->all-red dynamite detonation, particle explosion burst, and shockwave rings.
 * - Safe fallback to bespoke 3D-rendered café backgrounds when WebGL is unavailable.
 */
export function Tricksters3DScene(props: Tricksters3DSceneProps) {
  const [glFailed, setGlFailed] = useState(false);
  const stateRef = useRef(props);
  stateRef.current = props;
  const rafRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const GLViewComp = !glFailed ? getGLView() : null;

  if (!GLViewComp) {
    const fallbackSrc =
      props.cameraPreset === 'matchmaking'
        ? TABLE_TOP_BG
        : props.cameraPreset === 'lounge' || props.cameraPreset === 'loading'
          ? LOUNGE_BG
          : TABLE_POV_BG;
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image source={fallbackSrc} style={styles.fallbackImg} resizeMode="cover" />
      </View>
    );
  }

  const handleContextCreate = (
    gl: WebGLRenderingContext & {
      drawingBufferWidth: number;
      drawingBufferHeight: number;
      endFrameEXP: () => void;
    },
  ) => {
    try {
      const width = gl.drawingBufferWidth || 854;
      const height = gl.drawingBufferHeight || 420;

      const renderer = new THREE.WebGLRenderer({
        canvas: {
          width,
          height,
          style: {},
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          clientWidth: width,
          clientHeight: height,
        } as unknown as HTMLCanvasElement,
        context: gl,
        antialias: true,
        powerPreference: 'default',
      });
      renderer.setSize(width, height, false);
      renderer.setPixelRatio(1);
      renderer.setClearColor(0x0f212e, 1);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0f212e, 0.055);

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 45);
      camera.position.set(0, 2.0, 4.1);

      scene.add(new THREE.HemisphereLight(0xfde68a, 0x0f212e, 0.82));
      const pendantLight = new THREE.PointLight(0xffe4b5, 3.15, 18);
      pendantLight.position.set(0, 3.7, 0);
      scene.add(pendantLight);
      const cyanRim = new THREE.PointLight(0x22d3ee, 1.85, 16);
      cyanRim.position.set(-4.5, 3.0, -3.5);
      scene.add(cyanRim);
      const warmRight = new THREE.PointLight(0xf472b6, 1.15, 15);
      warmRight.position.set(4.5, 2.8, -3.0);
      scene.add(warmRight);

      const neonBars = buildCafeEnvironment(scene);

      // Shared procedural DataTextures (zero DOM canvas, zero external fetches)
      const oakTex = createWoodGrainTexture(0xb47451, 0x8a5136, 128);
      const shadowTex = createRadialShadowTexture(64);
      const sharedShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      });

      // Center Round Oak Wooden Card Table with organic wood grain + grounded floor shadow
      const tableShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 3.7), sharedShadowMat);
      tableShadow.rotation.x = -Math.PI / 2;
      tableShadow.position.y = 0.022;
      scene.add(tableShadow);

      const tableTop = new THREE.Mesh(
        new THREE.CylinderGeometry(1.56, 1.56, 0.14, 32),
        new THREE.MeshStandardMaterial({
          map: oakTex,
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.08,
        }),
      );
      tableTop.position.y = 0.84;
      scene.add(tableTop);

      const tableRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.57, 0.095, 10, 32),
        new THREE.MeshStandardMaterial({ color: 0x855138, roughness: 0.55 }),
      );
      tableRim.rotation.x = Math.PI / 2;
      tableRim.position.y = 0.84;
      scene.add(tableRim);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.54, 0.84, 18),
        new THREE.MeshStandardMaterial({ color: 0x4d2e20, roughness: 0.7 }),
      );
      pedestal.position.y = 0.42;
      scene.add(pedestal);

      // Dynamic Player Avatars container
      const avatarGroup = new THREE.Group();
      scene.add(avatarGroup);
      let lastAvatarSignature = '';

      // Center Upright Theme Card (matching u_spec.jpg!)
      const uprightThemeCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.62, 0.02),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.45 }),
      );
      uprightThemeCard.position.set(0, 1.24, 0);
      scene.add(uprightThemeCard);

      // Rotating 3D Amber Turn Pointer Arrow
      const pointer = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.42, 4),
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.9,
        }),
      );
      pointer.rotation.x = Math.PI / 2;
      pointer.position.set(0, 1.0, 0);
      scene.add(pointer);

      // Center Card Stack Pile + flickering amber table candle lantern
      const deckStack = new THREE.Group();
      deckStack.position.set(0, 0.94, 0);
      for (let i = 0; i < 4; i += 1) {
        const cardMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.015, 0.44),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0x261a14 : 0xd4af37,
            roughness: 0.4,
          }),
        );
        cardMesh.position.y = i * 0.018;
        cardMesh.rotation.y = (i - 1.5) * 0.14;
        deckStack.add(cardMesh);
      }
      scene.add(deckStack);

      const candleBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.095, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.3 }),
      );
      candleBase.position.set(-0.56, 0.94, -0.34);
      const candleFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.042, 0.14, 8),
        new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      );
      candleFlame.position.set(-0.56, 1.04, -0.34);
      const candleLight = new THREE.PointLight(0xf59e0b, 0.9, 4.5);
      candleLight.position.set(-0.56, 1.18, -0.34);
      scene.add(candleBase, candleFlame, candleLight);

      // Rising smoldering smoke wisps for dynamite & detonation (shared geometry!)
      const wispGeo = new THREE.SphereGeometry(0.065, 8, 8);
      const smokeWisps: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i += 1) {
        const w = new THREE.Mesh(
          wispGeo,
          new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0 }),
        );
        w.position.set(0, 1.3 + i * 0.15, 0);
        scene.add(w);
        smokeWisps.push(w);
      }

      // Flying 3D Toss Card Animation
      const flyingCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.016, 0.4),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xd97706, emissiveIntensity: 0.4 }),
      );
      flyingCard.visible = false;
      scene.add(flyingCard);

      // Large Center 3-Stick Dynamite Bundle + 3 LEDs + 3 Curved Wires + Animated Silver Pliers (u_boom.jpg!)
      const bombGroup = new THREE.Group();
      bombGroup.position.set(0, 1.06, 0);
      for (let i = -1; i <= 1; i += 1) {
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.58, 12),
          new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }),
        );
        stick.rotation.z = Math.PI / 2;
        stick.position.set(0, 0, i * 0.17);
        bombGroup.add(stick);
      }
      const lightMeshes: THREE.Mesh[] = [];
      for (let i = -1; i <= 1; i += 1) {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.058, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0x22c55e,
            emissive: 0x22c55e,
            emissiveIntensity: 1.4,
          }),
        );
        orb.position.set(i * 0.14, 0.14, 0);
        bombGroup.add(orb);
        lightMeshes.push(orb);
      }
      const wireColors = [0xef4444, 0x3b82f6, 0xeab308];
      const wireMeshes: THREE.Mesh[] = [];
      wireColors.forEach((hex, idx) => {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-0.27, 0.04, (idx - 1) * 0.15),
          new THREE.Vector3(0, 0.36, (idx - 1) * 0.15),
          new THREE.Vector3(0.27, 0.04, (idx - 1) * 0.15),
        );
        const wire = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 14, 0.02, 6, false),
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.4 }),
        );
        bombGroup.add(wire);
        wireMeshes.push(wire);
      });

      // Silver metal pliers aiming at the bomb wires (matching u_boom.jpg!)
      const pliers = new THREE.Group();
      const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 });
      const jawL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.28), steelMat);
      jawL.position.set(-0.04, 0, -0.14);
      jawL.rotation.y = 0.12;
      const jawR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.28), steelMat);
      jawR.position.set(0.04, 0, -0.14);
      jawR.rotation.y = -0.12;
      const handleL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      handleL.rotation.x = Math.PI / 2;
      handleL.position.set(-0.09, 0, 0.18);
      const handleR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      handleR.rotation.x = Math.PI / 2;
      handleR.position.set(0.09, 0, 0.18);
      pliers.add(jawL, jawR, handleL, handleR);
      pliers.position.set(-0.42, 0.22, 0.62);
      pliers.lookAt(0, 0.22, 0);
      bombGroup.add(pliers);
      scene.add(bombGroup);

      // Explosion 3D Particle Pool (24 spark/smoke chunks sharing one geometry!)
      const sparkGeo = new THREE.DodecahedronGeometry(0.075, 0);
      const particles: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
      for (let i = 0; i < 24; i += 1) {
        const mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xf59e0b : 0xef4444,
          emissive: i % 3 === 0 ? 0xfde047 : 0xef4444,
          emissiveIntensity: 1.4,
        });
        const pm = new THREE.Mesh(sparkGeo, mat);
        pm.visible = false;
        scene.add(pm);
        particles.push({ mesh: pm, vel: new THREE.Vector3() });
      }

      // Leading Effect Halo Ring & Question Effect Shockwave Ring
      const leadRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.035, 10, 32),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfde047, emissiveIntensity: 1.15 }),
      );
      leadRing.rotation.x = Math.PI / 2;
      leadRing.position.y = 0.93;
      scene.add(leadRing);

      const qBurst = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.065, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xef4444,
          emissiveIntensity: 1.35,
          transparent: true,
          opacity: 0,
        }),
      );
      qBurst.rotation.x = Math.PI / 2;
      qBurst.position.y = 1.08;
      scene.add(qBurst);

      let prevBurstKey = stateRef.current.questionBurstKey;
      let prevTossKey = stateRef.current.playTossBurstKey;
      let prevExploded = stateRef.current.dynamiteExploded;
      let burstTimer = 0;
      let tossTimer = 0;
      let particleTimer = 0;
      const curLook = new THREE.Vector3(0, 1.32, -1.8);
      const tmpTargetPos = new THREE.Vector3();
      const tmpTargetLook = new THREE.Vector3();
      let time = 0;
      let prevMs = Date.now();

      cleanupRef.current = () => {
        disposeObject3DResources(scene);
        oakTex.dispose();
        shadowTex.dispose();
        sharedShadowMat.dispose();
        scene.clear();
        renderer.dispose();
      };

      const animate = () => {
        if (!mountedRef.current) return;
        rafRef.current = requestAnimationFrame(animate);
        const nowMs = Date.now();
        const dt = Math.min(0.05, Math.max(0.008, (nowMs - prevMs) / 1000));
        prevMs = nowMs;
        time += dt;
        const p = stateRef.current;

        const layout = getRelativeSeatLayout(p.seats, p.localPlayerId);
        const sig =
          p.seats.length === 0
            ? `solo:${p.localHatId}:${p.cameraPreset}`
            : layout
                .map((x) => `${x.seat.id}:${x.slot}:${x.seat.hatId}:${x.seat.isEliminated}:${x.seat.fusesCut}:${x.seat.handCount}`)
                .join('|') + `:${p.cameraPreset}`;

        if (sig !== lastAvatarSignature) {
          lastAvatarSignature = sig;
          while (avatarGroup.children.length > 0) {
            const old = avatarGroup.children[0];
            avatarGroup.remove(old);
            disposeObject3DResources(old);
          }
          if (p.seats.length === 0) {
            const hero = buildArticulatedAvatar(p.localHatId, false, 3, 5, false, sharedShadowMat);
            hero.position.set(0, 0, -2.05);
            hero.lookAt(0, 0, 2);
            avatarGroup.add(hero);
          } else {
            layout.forEach(({ seat, slot, coords }) => {
              const isSouth = slot === 'south' && p.cameraPreset !== 'matchmaking' && p.cameraPreset !== 'spectator';
              const mesh = buildArticulatedAvatar(
                seat.hatId,
                seat.isEliminated,
                Math.max(0, 3 - seat.fusesCut),
                seat.handCount,
                isSouth,
                sharedShadowMat,
              );
              mesh.position.set(...coords);
              mesh.lookAt(0, 0, 0);
              avatarGroup.add(mesh);
            });
          }
        }

        // Idle breathing bob for seated avatars
        avatarGroup.children.forEach((child, idx) => {
          child.position.y = Math.sin(time * 2.0 + idx * 1.1) * 0.032;
        });

        // Subtle neon sign pulse
        neonBars.forEach((bar, idx) => {
          const mat = bar.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 1.2 + Math.sin(time * 2.4 + idx) * 0.25;
        });

        // Frame-rate-independent damped camera interpolation + dynamic FOV tension zoom
        const pose = computeCameraPose(
          p.cameraPreset,
          p.lookAnglesRef.current,
          time,
          p.dynamiteExploded,
        );
        const camAlpha = dampFactor(6.2, dt);
        tmpTargetPos.set(pose.position[0], pose.position[1], pose.position[2]);
        tmpTargetLook.set(pose.lookAt[0], pose.lookAt[1], pose.lookAt[2]);
        camera.position.lerp(tmpTargetPos, camAlpha);
        curLook.lerp(tmpTargetLook, camAlpha);
        camera.lookAt(curLook);
        const targetFov =
          p.dynamiteExploded && particleTimer > 0.45
            ? 51.5
            : p.cameraPreset === 'penalty'
              ? 42
              : p.cameraPreset === 'spectator'
                ? 52
                : 48;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * dampFactor(5.5, dt);
          camera.updateProjectionMatrix();
        }

        // Upright Theme Card centerpiece visible in spectator/overview (matching u_spec.jpg!)
        uprightThemeCard.visible = Boolean(p.themeCard && !p.showDynamite && p.cameraPreset !== 'lounge');
        if (p.themeCard) {
          const tCol = THEME_COLORS[p.themeCard] ?? 0xf59e0b;
          const tm = uprightThemeCard.material as THREE.MeshStandardMaterial;
          tm.color.setHex(tCol);
          tm.emissive.setHex(tCol);
          uprightThemeCard.rotation.y = Math.sin(time * 1.1) * 0.25;
        }

        // Rotating amber turn pointer arrow targeting active seat coordinates
        pointer.visible = !p.showDynamite && layout.length > 0 && p.cameraPreset !== 'lounge';
        const turnEntry = layout.find((e) => e.seat.id === p.activeTurnPlayerId);
        if (turnEntry) {
          const [tx, , tz] = turnEntry.coords;
          pointer.position.set(tx * 0.36, 1.0 + Math.sin(time * 5) * 0.04, tz * 0.36);
          pointer.lookAt(tx, 1.0, tz);
        }

        // Leading Effect halo ring
        const leadColor =
          p.leadingEffectId === 'royal_glow'
            ? 0xa855f7
            : p.leadingEffectId === 'emerald_pulse'
              ? 0x10b981
              : 0xfde047;
        const lm = leadRing.material as THREE.MeshStandardMaterial;
        lm.color.setHex(leadColor);
        lm.emissive.setHex(leadColor);
        const pulse = 1 + Math.sin(time * 3.5) * 0.08;
        leadRing.scale.set(pulse, pulse, 1);

        // Card Stack + Flying Card Toss Arc
        deckStack.visible = !p.showDynamite && p.cameraPreset !== 'lounge' && p.cameraPreset !== 'loading';
        if (p.playTossBurstKey !== prevTossKey) {
          prevTossKey = p.playTossBurstKey;
          tossTimer = 1;
        }
        if (tossTimer > 0) {
          tossTimer = Math.max(0, tossTimer - dt * 2.7);
          flyingCard.visible = true;
          const arc = Math.sin(tossTimer * Math.PI);
          flyingCard.position.set(0, 0.96 + arc * 0.72, tossTimer * 1.65);
          flyingCard.rotation.x = (1 - tossTimer) * Math.PI * 2;
        } else {
          flyingCard.visible = false;
        }

        // Subtle candle flame flicker
        candleFlame.scale.set(
          1 + Math.sin(time * 13) * 0.08,
          1 + Math.cos(time * 11) * 0.14,
          1 + Math.sin(time * 13) * 0.08,
        );
        candleLight.intensity = 0.85 + Math.sin(time * 9.5) * 0.2;

        // 3D Center Dynamite Bundle + Silver Pliers jaw snip + smoke wisps
        bombGroup.visible = p.showDynamite;
        if (p.showDynamite) {
          bombGroup.rotation.y = Math.sin(time * 0.9) * 0.2;
          pliers.position.x = -0.35 + Math.sin(time * 2.4) * 0.08;
          const snip = Math.sin(time * 4.5) * 0.08;
          jawL.rotation.y = 0.12 + snip;
          jawR.rotation.y = -0.12 - snip;
          smokeWisps.forEach((w, idx) => {
            const phase = (time * 0.7 + idx / smokeWisps.length) % 1;
            w.position.set(
              Math.sin(time * 2.0 + idx) * 0.12,
              1.26 + phase * 0.95,
              Math.cos(time * 1.5 + idx) * 0.08,
            );
            w.scale.setScalar(0.6 + phase * 1.4);
            (w.material as THREE.MeshBasicMaterial).opacity =
              (p.dynamiteExploded ? 0.55 : 0.26) * (1 - phase);
          });
          const remaining = Math.max(0, 3 - p.dynamiteFusesCut);
          lightMeshes.forEach((m, i) => {
            const mat = m.material as THREE.MeshStandardMaterial;
            if (p.dynamiteExploded) {
              mat.color.setHex(0xef4444);
              mat.emissive.setHex(0xef4444);
            } else if (i < remaining) {
              mat.color.setHex(0x22c55e);
              mat.emissive.setHex(0x22c55e);
            } else {
              mat.color.setHex(0x27272a);
              mat.emissive.setHex(0x000000);
            }
          });
          wireMeshes.forEach((w, idx) => {
            w.visible = !p.dynamiteCutWires.includes(idx);
          });
        } else {
          smokeWisps.forEach((w) => {
            (w.material as THREE.MeshBasicMaterial).opacity = 0;
          });
        }

        // Trigger 3D Particle Explosion Burst once on lethal wire cut
        if (p.dynamiteExploded && !prevExploded) {
          particleTimer = 1;
          particles.forEach((pt, idx) => {
            pt.mesh.visible = true;
            pt.mesh.position.set(0, 1.1, 0);
            const angle = (idx / particles.length) * Math.PI * 2;
            pt.vel.set(
              Math.cos(angle) * (0.04 + (idx % 3) * 0.025),
              0.07 + (idx % 4) * 0.025,
              Math.sin(angle) * (0.04 + (idx % 3) * 0.025),
            );
          });
        }
        prevExploded = p.dynamiteExploded;
        if (particleTimer > 0) {
          const frameScale = dt * 60;
          particleTimer = Math.max(0, particleTimer - dt * 1.32);
          particles.forEach((pt) => {
            pt.mesh.position.addScaledVector(pt.vel, frameScale);
            pt.vel.y -= 0.004 * frameScale;
            pt.mesh.rotation.x += 0.14 * frameScale;
            pt.mesh.scale.setScalar(Math.max(0.1, particleTimer));
            if (particleTimer <= 0.03) pt.mesh.visible = false;
          });
        }

        // Question Effect expanding shockwave
        if (p.questionBurstKey !== prevBurstKey) {
          prevBurstKey = p.questionBurstKey;
          burstTimer = 1;
        }
        const bm = qBurst.material as THREE.MeshStandardMaterial;
        if (burstTimer > 0) {
          burstTimer = Math.max(0, burstTimer - dt * 1.8);
          const qColor =
            p.questionEffectId === 'shockwave'
              ? 0xf59e0b
              : p.questionEffectId === 'shatter'
                ? 0x38bdf8
                : 0xef4444;
          bm.color.setHex(qColor);
          bm.emissive.setHex(qColor);
          bm.opacity = burstTimer;
          const s = 1 + (1 - burstTimer) * 3.4;
          qBurst.scale.set(s, s, 1);
        } else {
          bm.opacity = 0;
        }

        renderer.render(scene, camera);
        gl.endFrameEXP();
      };

      animate();
    } catch {
      if (mountedRef.current) setGlFailed(true);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <GLViewComp style={StyleSheet.absoluteFill} onContextCreate={handleContextCreate} />
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackImg: { width: '100%', height: '100%' },
});
