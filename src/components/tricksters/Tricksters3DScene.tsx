import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import type {
  TrickstersHatId,
  TrickstersLeadingEffectId,
  TrickstersPlayerSeat,
  TrickstersQuestionEffectId,
} from '@/types/tricksters';

import LOUNGE_BG from '../../../assets/images/tricksters_lounge_bg.jpg';
import TABLE_TOP_BG from '../../../assets/images/tricksters_table_top_bg.jpg';
import TABLE_POV_BG from '../../../assets/images/tricksters_table_pov_bg.jpg';

export type TrickstersCameraPreset = 'lounge' | 'matchmaking' | 'pov' | 'penalty' | 'spectator';

interface Tricksters3DSceneProps {
  cameraPreset: TrickstersCameraPreset;
  seats: TrickstersPlayerSeat[];
  activeTurnPlayerId: string | null;
  localHatId: TrickstersHatId;
  questionEffectId: TrickstersQuestionEffectId;
  leadingEffectId: TrickstersLeadingEffectId;
  questionBurstKey: number;
  showDynamite: boolean;
  dynamiteExploded: boolean;
  dynamiteCutWires: number[];
  dynamiteFusesCut: number;
  playedCardCount: number;
}

interface GLViewModuleLike {
  GLView: React.ComponentType<{
    style?: unknown;
    onContextCreate: (gl: WebGLRenderingContext & { drawingBufferWidth: number; drawingBufferHeight: number; endFrameEXP: () => void }) => void;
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

const CAMERA_TARGETS: Record<
  TrickstersCameraPreset,
  { pos: [number, number, number]; look: [number, number, number] }
> = {
  lounge: { pos: [0, 2.05, 4.15], look: [0, 1.35, -1.6] },
  matchmaking: { pos: [0, 7.2, 0.35], look: [0, 0.25, 0] },
  pov: { pos: [0, 2.85, 5.0], look: [0, 0.95, -0.4] },
  penalty: { pos: [0, 1.82, 2.45], look: [0, 0.92, 0] },
  spectator: { pos: [0, 4.75, 5.45], look: [0, 0.85, 0] },
};

const SEAT_POSITIONS: ReadonlyArray<[number, number, number]> = [
  [0, 0, -2.05],    // North (across table / hero in lounge)
  [2.05, 0, 0],     // East
  [0, 0, 2.05],     // South
  [-2.05, 0, 0],    // West
];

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

function buildHatMesh(hatId: TrickstersHatId): THREE.Group {
  const g = new THREE.Group();
  const accent = ACCENT_COLORS[hatId] ?? 0xf59e0b;
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  if (hatId === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 24), darkMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.28, 20), darkMat);
    crown.position.y = 0.14;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.06, 20), accentMat);
    band.position.y = 0.06;
    g.add(brim, crown, band);
  } else if (hatId === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 24), darkMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.48, 20), darkMat);
    crown.position.y = 0.24;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 20), accentMat);
    band.position.y = 0.08;
    g.add(brim, crown, band);
  } else if (hatId === 'visor') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.045, 10, 24), accentMat);
    band.rotation.x = Math.PI / 2;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.2), accentMat);
    crest.position.set(0, 0.04, 0.24);
    g.add(band, crest);
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 10, 24), accentMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), accentMat);
      const a = (i / 5) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.26, 0.12, Math.sin(a) * 0.26);
      g.add(spike);
    }
  }
  return g;
}

function buildAvatarMesh(hatId: TrickstersHatId, eliminated: boolean): THREE.Group {
  const group = new THREE.Group();
  const torsoColor = eliminated ? 0x334155 : (VEST_COLORS[hatId] ?? 0x9a3412);
  const accentColor = eliminated ? 0x64748b : (ACCENT_COLORS[hatId] ?? 0xf59e0b);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.38, 0.72, 16),
    new THREE.MeshStandardMaterial({ color: torsoColor, roughness: 0.55 }),
  );
  torso.position.y = 0.85;
  group.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 20, 16),
    new THREE.MeshStandardMaterial({
      color: eliminated ? 0x475569 : 0xfff5e4,
      roughness: 0.4,
    }),
  );
  head.position.y = 1.48;
  group.add(head);

  const mask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 0.14, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 }),
  );
  mask.position.y = 1.5;
  group.add(mask);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: eliminated ? 0.05 : 0.85,
  });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
  eyeL.position.set(-0.12, 1.5, 0.31);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
  eyeR.position.set(0.12, 1.5, 0.31);
  group.add(eyeL, eyeR);

  const hat = buildHatMesh(hatId);
  hat.position.y = 1.78;
  group.add(hat);

  return group;
}

/**
 * Hardware-accelerated Three.js + `expo-gl` 3D Café Lounge Scene.
 * Falls back gracefully to our bespoke 3D-rendered tavern artwork if WebGL is unavailable
 * (e.g., Jest tests or unsupported GPUs). Zero copyrighted WePlay assets or animal IP.
 */
export function Tricksters3DScene(props: Tricksters3DSceneProps) {
  const [glFailed, setGlFailed] = useState(false);
  const stateRef = useRef(props);
  stateRef.current = props;
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const GLViewComp = !glFailed ? getGLView() : null;

  if (!GLViewComp) {
    const fallbackSrc =
      props.cameraPreset === 'matchmaking'
        ? TABLE_TOP_BG
        : props.cameraPreset === 'lounge'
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
      const width = gl.drawingBufferWidth || 800;
      const height = gl.drawingBufferHeight || 400;

      const renderer = new THREE.WebGLRenderer({
        canvas: {
          width,
          height,
          style: {},
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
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
      scene.fog = new THREE.FogExp2(0x0f212e, 0.065);

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 45);
      camera.position.set(0, 2.05, 4.15);

      // Lighting matching the recording: warm overhead pendant + cyan/magenta neon rim lights
      scene.add(new THREE.AmbientLight(0xcbe8f6, 0.72));
      const pendant = new THREE.PointLight(0xffe4b5, 2.6, 18);
      pendant.position.set(0, 4.4, 0);
      scene.add(pendant);
      const cyanRim = new THREE.PointLight(0x22d3ee, 1.8, 15);
      cyanRim.position.set(-4.2, 3.0, -3.5);
      scene.add(cyanRim);
      const magentaRim = new THREE.PointLight(0xf472b6, 1.2, 14);
      magentaRim.position.set(4.2, 2.8, -3.2);
      scene.add(magentaRim);

      // Floor + dark teal café rug + curved café wall backdrop
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(14, 36),
        new THREE.MeshStandardMaterial({ color: 0x162d3d, roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);

      const rug = new THREE.Mesh(
        new THREE.CircleGeometry(3.3, 40),
        new THREE.MeshStandardMaterial({ color: 0x1b3b4b, roughness: 0.95 }),
      );
      rug.rotation.x = -Math.PI / 2;
      rug.position.y = 0.01;
      scene.add(rug);

      const backWall = new THREE.Mesh(
        new THREE.CylinderGeometry(8.5, 8.5, 6.2, 32, 1, true),
        new THREE.MeshStandardMaterial({
          color: 0x183244,
          side: THREE.BackSide,
          roughness: 0.85,
        }),
      );
      backWall.position.y = 3.1;
      scene.add(backWall);

      // Subtle glowing cyan neon bar representing JOKOO CAFE ambiance
      const neonBar = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.14, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x22d3ee,
          emissiveIntensity: 1.4,
        }),
      );
      neonBar.position.set(-1.6, 3.15, -5.6);
      scene.add(neonBar);

      // Round Warm Oak Wooden Card Table
      const tableTop = new THREE.Mesh(
        new THREE.CylinderGeometry(1.52, 1.52, 0.14, 48),
        new THREE.MeshStandardMaterial({ color: 0xb47451, roughness: 0.45, metalness: 0.08 }),
      );
      tableTop.position.y = 0.84;
      scene.add(tableTop);

      const tableRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.53, 0.09, 12, 48),
        new THREE.MeshStandardMaterial({ color: 0x855138, roughness: 0.55 }),
      );
      tableRim.rotation.x = Math.PI / 2;
      tableRim.position.y = 0.84;
      scene.add(tableRim);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.52, 0.84, 20),
        new THREE.MeshStandardMaterial({ color: 0x4d2e20, roughness: 0.7 }),
      );
      pedestal.position.y = 0.42;
      scene.add(pedestal);

      // 4 Chairs at N/E/S/W
      for (let i = 0; i < 4; i++) {
        const [x, , z] = SEAT_POSITIONS[i];
        const chair = new THREE.Mesh(
          new THREE.BoxGeometry(0.58, 0.1, 0.58),
          new THREE.MeshStandardMaterial({ color: 0x3e2616, roughness: 0.75 }),
        );
        chair.position.set(x, 0.45, z);
        scene.add(chair);
      }

      // Dynamic Player Avatars container
      const avatarGroup = new THREE.Group();
      scene.add(avatarGroup);
      let lastAvatarSignature = '';

      // Rotating 3D Amber Turn Pointer Arrow
      const pointer = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.42, 4),
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.85,
        }),
      );
      pointer.rotation.x = Math.PI / 2;
      pointer.position.set(0, 1.0, 0);
      scene.add(pointer);

      // Center Card Stack Pile
      const deckStack = new THREE.Group();
      deckStack.position.set(0, 0.94, 0);
      for (let i = 0; i < 4; i++) {
        const cardMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.015, 0.44),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x261a14 : 0xd4af37, roughness: 0.4 }),
        );
        cardMesh.position.y = i * 0.018;
        cardMesh.rotation.y = (i - 1.5) * 0.12;
        deckStack.add(cardMesh);
      }
      scene.add(deckStack);

      // 3-Stick Dynamite Bundle + 3 Glowing Lights + 3 Colored Wire Arcs (f_19 & f_25!)
      const bombGroup = new THREE.Group();
      bombGroup.position.set(0, 1.04, 0);
      for (let i = -1; i <= 1; i++) {
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.56, 12),
          new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }),
        );
        stick.rotation.z = Math.PI / 2;
        stick.position.set(0, 0, i * 0.16);
        bombGroup.add(stick);
      }
      const lightMeshes: THREE.Mesh[] = [];
      for (let i = -1; i <= 1; i++) {
        const lightOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0x22c55e,
            emissive: 0x22c55e,
            emissiveIntensity: 1.3,
          }),
        );
        lightOrb.position.set(i * 0.14, 0.13, 0);
        bombGroup.add(lightOrb);
        lightMeshes.push(lightOrb);
      }
      const wireColors = [0xef4444, 0x3b82f6, 0xeab308];
      const wireMeshes: THREE.Mesh[] = [];
      wireColors.forEach((hex, idx) => {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-0.26, 0.04, (idx - 1) * 0.14),
          new THREE.Vector3(0, 0.34, (idx - 1) * 0.14),
          new THREE.Vector3(0.26, 0.04, (idx - 1) * 0.14),
        );
        const wire = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 14, 0.018, 6, false),
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.35 }),
        );
        bombGroup.add(wire);
        wireMeshes.push(wire);
      });
      scene.add(bombGroup);

      // Leading Effect Halo Ring
      const leadRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.035, 10, 32),
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xfde047,
          emissiveIntensity: 1.1,
        }),
      );
      leadRing.rotation.x = Math.PI / 2;
      leadRing.position.y = 0.93;
      scene.add(leadRing);

      // Question Effect Burst Ring
      const qBurst = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.06, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xef4444,
          emissiveIntensity: 1.3,
          transparent: true,
          opacity: 0,
        }),
      );
      qBurst.rotation.x = Math.PI / 2;
      qBurst.position.y = 1.08;
      scene.add(qBurst);

      let prevBurstKey = stateRef.current.questionBurstKey;
      let burstTimer = 0;
      const curLook = new THREE.Vector3(0, 1.35, -1.6);
      let time = 0;

      const animate = () => {
        if (!mountedRef.current) return;
        rafRef.current = requestAnimationFrame(animate);
        time += 0.016;
        const p = stateRef.current;

        // Rebuild avatars only when seat composition/hat/elimination changes
        const sig =
          p.seats.length === 0
            ? `lounge:${p.localHatId}`
            : p.seats.map((s) => `${s.id}:${s.hatId}:${s.isEliminated}`).join('|');
        if (sig !== lastAvatarSignature) {
          lastAvatarSignature = sig;
          while (avatarGroup.children.length > 0) {
            avatarGroup.remove(avatarGroup.children[0]);
          }
          if (p.seats.length === 0) {
            const hero = buildAvatarMesh(p.localHatId, false);
            hero.position.set(0, 0, -1.9);
            avatarGroup.add(hero);
          } else {
            p.seats.slice(0, 4).forEach((seat, idx) => {
              const mesh = buildAvatarMesh(seat.hatId, seat.isEliminated);
              const [sx, sy, sz] = SEAT_POSITIONS[idx];
              mesh.position.set(sx, sy, sz);
              mesh.lookAt(0, sy, 0);
              avatarGroup.add(mesh);
            });
          }
        }

        // Idle breathing bob for seated avatars
        avatarGroup.children.forEach((child, idx) => {
          child.position.y = Math.sin(time * 2.1 + idx * 1.1) * 0.035;
        });

        // Smooth camera interpolation + explosion screen shake
        const camCfg = CAMERA_TARGETS[p.cameraPreset];
        camera.position.x += (camCfg.pos[0] - camera.position.x) * 0.08;
        camera.position.y += (camCfg.pos[1] - camera.position.y) * 0.08;
        camera.position.z += (camCfg.pos[2] - camera.position.z) * 0.08;
        curLook.x += (camCfg.look[0] - curLook.x) * 0.08;
        curLook.y += (camCfg.look[1] - curLook.y) * 0.08;
        curLook.z += (camCfg.look[2] - curLook.z) * 0.08;
        if (p.dynamiteExploded) {
          camera.position.x += (Math.random() - 0.5) * 0.14;
          camera.position.y += (Math.random() - 0.5) * 0.1;
        }
        camera.lookAt(curLook);

        // Turn arrow + Leading effect color
        pointer.visible = !p.showDynamite && p.seats.length > 0 && p.cameraPreset !== 'lounge';
        const turnSeatIdx = p.seats.findIndex((s) => s.id === p.activeTurnPlayerId);
        if (turnSeatIdx >= 0) {
          const [tx, , tz] = SEAT_POSITIONS[turnSeatIdx];
          pointer.position.set(tx * 0.35, 1.0 + Math.sin(time * 5) * 0.04, tz * 0.35);
          pointer.lookAt(tx, 1.0, tz);
        }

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

        // Card stack vs 3-stick dynamite visibility
        deckStack.visible = !p.showDynamite && p.playedCardCount >= 0 && p.cameraPreset !== 'lounge';
        bombGroup.visible = p.showDynamite;
        if (p.showDynamite) {
          bombGroup.rotation.y = Math.sin(time * 0.8) * 0.22;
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
        }

        // Question Effect expanding shockwave ring
        if (p.questionBurstKey !== prevBurstKey) {
          prevBurstKey = p.questionBurstKey;
          burstTimer = 1;
        }
        const bm = qBurst.material as THREE.MeshStandardMaterial;
        if (burstTimer > 0) {
          burstTimer = Math.max(0, burstTimer - 0.03);
          const qColor =
            p.questionEffectId === 'shockwave'
              ? 0xf59e0b
              : p.questionEffectId === 'shatter'
                ? 0x38bdf8
                : 0xef4444;
          bm.color.setHex(qColor);
          bm.emissive.setHex(qColor);
          bm.opacity = burstTimer;
          const s = 1 + (1 - burstTimer) * 3.2;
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
  fallbackImg: {
    width: '100%',
    height: '100%',
  },
});
