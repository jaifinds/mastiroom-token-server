import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import {
  HOSPITAL_CAMERA_BOUNDS,
  LOBBY_CAMERA_BOUNDS,
  clampCameraInsideBounds,
  computeMicroShakeOffset,
} from '@/components/three/cameraRigMath';
import {
  createRadialShadowTexture,
  createTileGroutTexture,
  createWoodGrainTexture,
  dampFactor,
  disposeObject3DResources,
} from '@/components/three/proceduralTextures';
import {
  HIDE_AND_SEEK_CONSTANTS,
  clampHideAndSeekPosition,
  resolvePlayerTrailColorHex,
} from '@/domain/hideAndSeek';
import type {
  HideAndSeekPlayerState,
  HideAndSeekPropKind,
  HideAndSeekVector3,
} from '@/types/hideAndSeek';

import HS_LOBBY_BG from '../../../assets/images/hs_lobby_bg.jpg';
import HS_HOSPITAL_BG from '../../../assets/images/hs_hospital_bg.jpg';

interface HideAndSeek3DSceneProps {
  environment: 'lobby' | 'hospital';
  players: HideAndSeekPlayerState[];
  localPlayerId: string;
  joystickVecRef: React.MutableRefObject<{ x: number; y: number }>;
  cameraYawRef: React.MutableRefObject<number>;
  cameraPitchRef: React.MutableRefObject<number>;
  isSpectating: boolean;
  spectatorTargetId: string | null;
  isXrayActive: boolean;
  smokeBurstKey: number;
  xrayBurstKey: number;
  trailColorHex?: number;
  onLocalPositionTick: (pos: HideAndSeekVector3, yaw: number, isMoving: boolean) => void;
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

interface RiggedAvatar {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  propGroup: THREE.Group;
  currentProp: HideAndSeekPropKind | null;
  propYawRad: number;
  propPopScale: number;
  xrayOverlay: THREE.Mesh;
  stunHalo: THREE.Group;
  seekerVisor: THREE.Mesh;
  role: 'hider' | 'seeker';
}

function buildPropMesh(kind: HideAndSeekPropKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'trash_bin') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.27, 0.9, 18),
      new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.42, metalness: 0.45 }),
    );
    body.position.y = 0.45;
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.9 }),
    );
    inner.position.y = 0.89;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.036, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.65, roughness: 0.3 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.91;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.305, 0.3, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.4 }),
    );
    band.position.y = 0.28;
    g.add(body, inner, rim, band);
  } else if (kind === 'office_chair') {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.4, metalness: 0.68 });
    const fabricMat = new THREE.MeshStandardMaterial({ color: 0x202833, roughness: 0.88 });
    const casterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.44, 12), metalMat);
    pole.position.y = 0.26;
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.4), metalMat);
      leg.position.set(Math.sin(ang) * 0.19, 0.08, Math.cos(ang) * 0.19);
      leg.rotation.y = ang;
      const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), casterMat);
      wheel.position.set(Math.sin(ang) * 0.36, 0.042, Math.cos(ang) * 0.36);
      g.add(leg, wheel);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.56), fabricMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 0.1), fabricMat);
    back.position.set(0, 0.88, -0.24);
    back.rotation.x = -0.12;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.11), fabricMat);
    headrest.position.set(0, 1.32, -0.29);
    for (const ax of [-0.31, 0.31]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.05), metalMat);
      post.position.set(ax, 0.62, -0.02);
      const rest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.36), casterMat);
      rest.position.set(ax, 0.74, 0.02);
      g.add(post, rest);
    }
    g.add(pole, seat, back, headrest);
  } else if (kind === 'medical_cart') {
    const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.7 });
    for (let shelf = 0; shelf < 3; shelf += 1) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.54), steel);
      tray.position.y = 0.26 + shelf * 0.34;
      g.add(tray);
      if (shelf === 2) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.03), railMat);
        edge.position.set(0, 0.99, -0.26);
        g.add(edge);
        const bottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 }),
        );
        bottle.position.set(-0.22, 1.04, 0.05);
        g.add(bottle);
      }
    }
    for (const sx of [-0.39, 0.39]) {
      for (const sz of [-0.24, 0.24]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.98, 8), steel);
        leg.position.set(sx, 0.49, sz);
        const caster = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b }),
        );
        caster.rotation.z = Math.PI / 2;
        caster.position.set(sx, 0.045, sz);
        g.add(leg, caster);
      }
    }
  } else if (kind === 'box_crate') {
    const wood = new THREE.MeshStandardMaterial({ color: 0x805c3d, roughness: 0.88 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x4f3622, roughness: 0.92 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.82, 0.86), wood);
    box.position.y = 0.41;
    const strapH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.88), trim);
    strapH.position.y = 0.41;
    const strapTop = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.07, 0.88), trim);
    strapTop.position.y = 0.78;
    g.add(box, strapH, strapTop);
  } else {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.22, 0.56, 14),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 }),
    );
    pot.position.y = 0.28;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 }),
    );
    soil.position.y = 0.54;
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1f5c3f, roughness: 0.82 });
    const leafTipMat = new THREE.MeshStandardMaterial({ color: 0x2e7d54, roughness: 0.78 });
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.72, 6),
        i % 2 === 0 ? foliageMat : leafTipMat,
      );
      leaf.position.set(Math.sin(ang) * 0.16, 0.84, Math.cos(ang) * 0.16);
      leaf.rotation.z = -Math.sin(ang) * 0.42;
      leaf.rotation.x = Math.cos(ang) * 0.42;
      g.add(leaf);
    }
    g.add(pot, soil);
  }
  return g;
}

function buildPlayerAvatar(
  player: HideAndSeekPlayerState,
  shadowMat: THREE.MeshBasicMaterial,
): RiggedAvatar {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();

  const isSeeker = player.role === 'seeker';
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1d63b8,
    roughness: 0.46,
    metalness: 0.1,
  });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x154a8a, roughness: 0.58 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c9a8, roughness: 0.6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(player.hairColor || '#5C3A21'),
    roughness: 0.72,
  });

  // Soft grounded radial contact shadow blob directly underneath character
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Rounded Capsule tracksuit torso (non-boxy stylized silhouette!) + collar + zipper + numbered back plate
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 6, 14), suitMat);
  torso.scale.set(1.12, 1.0, 0.74);
  torso.position.y = 1.12;
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.09, 14), cuffMat);
  waist.scale.set(1.06, 1.0, 0.74);
  waist.position.y = 0.81;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16), stripeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.44;
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.56, 0.02), stripeMat);
  zip.position.set(0, 1.12, 0.178);
  const backBadge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.022), stripeMat);
  backBadge.position.set(0, 1.22, -0.175);
  const backTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.032, 0.026),
    new THREE.MeshBasicMaterial({ color: isSeeker ? 0xe11d48 : 0x1d63b8 }),
  );
  backTrim.position.set(0, 1.22, -0.179);

  // Head + Hair + expressive eyes + optional wide-brim fedora
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 16), skinMat);
  head.position.y = 1.72;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.268, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hair.position.set(0, 1.75, -0.02);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  eyeL.position.set(-0.085, 1.72, 0.225);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
  eyeR.position.set(0.085, 1.72, 0.225);

  // Seeker rose/crimson threat visor band (subtle read in 3D!)
  const seekerVisor = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.08, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );
  seekerVisor.position.set(0, 1.75, 0.18);
  seekerVisor.visible = isSeeker;

  bodyGroup.add(torso, waist, collar, zip, backBadge, backTrim, head, hair, eyeL, eyeR, seekerVisor);

  if (player.hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.6 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.43, 0.04, 20), hatMat);
    brim.position.y = 1.92;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.21, 16), hatMat);
    crown.position.y = 2.02;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.252, 0.045, 16), bandMat);
    band.position.y = 1.95;
    bodyGroup.add(brim, crown, band);
  }

  // Rounded capsule arms & legs with crisp white tracksuit stripes + sneakers
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.38, 4, 10), suitMat);
  leftArm.position.set(-0.36, 1.12, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.38, 4, 10), suitMat);
  rightArm.position.set(0.36, 1.12, 0);
  const lStripe = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.036), stripeMat);
  lStripe.position.set(-0.072, 0, 0);
  const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.036), stripeMat);
  rStripe.position.set(0.072, 0, 0);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), skinMat);
  handL.position.y = -0.3;
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), skinMat);
  handR.position.y = -0.3;
  leftArm.add(lStripe, handL);
  rightArm.add(rStripe, handR);

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.46, 4, 10), suitMat);
  leftLeg.position.set(-0.15, 0.42, 0);
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.46, 4, 10), suitMat);
  rightLeg.position.set(0.15, 0.42, 0);
  const llStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.045), stripeMat);
  llStripe.position.set(-0.095, 0, 0);
  const rlStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.045), stripeMat);
  rlStripe.position.set(0.095, 0, 0);
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.32), shoeMat);
  lShoe.position.set(0, -0.34, 0.05);
  const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.32), shoeMat);
  rShoe.position.set(0, -0.34, 0.05);
  const lSole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.035, 0.33), soleMat);
  lSole.position.y = -0.055;
  const rSole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.035, 0.33), soleMat);
  rSole.position.y = -0.055;
  lShoe.add(lSole);
  rShoe.add(rSole);
  leftLeg.add(llStripe, lShoe);
  rightLeg.add(rlStripe, rShoe);

  // Warm grounded contact ring matching retro lobby floor light pool
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.64, 24),
    new THREE.MeshBasicMaterial({
      color: isSeeker ? 0xfb7185 : 0xfde68a,
      transparent: true,
      opacity: isSeeker ? 0.24 : 0.19,
      side: THREE.DoubleSide,
    }),
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.02;

  bodyGroup.add(leftArm, rightArm, leftLeg, rightLeg, glowRing);
  root.add(bodyGroup);

  // Spinning golden stun star halo shown above a countered Seeker
  const stunHalo = new THREE.Group();
  stunHalo.position.y = 2.26;
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), starMat);
    star.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
    stunHalo.add(star);
  }
  stunHalo.visible = false;
  root.add(stunHalo);

  const propGroup = new THREE.Group();
  root.add(propGroup);

  // Through-wall X-ray silhouette overlay (crimson for seekers, sky-cyan for hiders)
  const xrayMat = new THREE.MeshBasicMaterial({
    color: isSeeker ? 0xf43f5e : 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.78,
    depthTest: false,
  });
  const xrayOverlay = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.08, 4, 12), xrayMat);
  xrayOverlay.position.y = 0.96;
  xrayOverlay.visible = false;
  xrayOverlay.renderOrder = 999;
  root.add(xrayOverlay);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    propGroup,
    currentProp: null,
    propYawRad: 0,
    propPopScale: 1,
    xrayOverlay,
    stunHalo,
    seekerVisor,
    role: player.role,
  };
}

function buildRetroLobbyScene(scene: THREE.Scene, floorTex: THREE.DataTexture, wallTex: THREE.DataTexture): THREE.Mesh[] {
  const neonAccents: THREE.Mesh[] = [];
  scene.background = new THREE.Color(0x1c1512);
  scene.fog = new THREE.FogExp2(0x1c1512, 0.038);

  scene.add(new THREE.HemisphereLight(0xffe8d2, 0x1b1715, 0.85));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.05);
  key.position.set(2, 12, 6);
  scene.add(key);
  const barGlow = new THREE.PointLight(0xf59e0b, 4.4, 18);
  barGlow.position.set(5.6, 2.9, -4.4);
  scene.add(barGlow);
  const warmLeft = new THREE.PointLight(0xfb923c, 2.0, 14);
  warmLeft.position.set(-4.8, 2.8, -5.2);
  scene.add(warmLeft);

  // Single-draw-call procedural tile-grout charcoal lounge floor + amber square inlays
  floorTex.repeat.set(3, 3);
  const loungeFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 19),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xffffff,
      roughness: 0.54,
      metalness: 0.12,
    }),
  );
  loungeFloor.rotation.x = -Math.PI / 2;
  scene.add(loungeFloor);

  const inlayMat = new THREE.MeshBasicMaterial({ color: 0xc26114 });
  for (const [ix, iz] of [
    [-3.4, -1.4],
    [1.8, 0.4],
    [-2.0, 3.2],
  ]) {
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 4), inlayMat);
    outer.rotation.x = -Math.PI / 2;
    outer.rotation.z = Math.PI / 4;
    outer.position.set(ix, 0.012, iz);
    scene.add(outer);
  }

  // Enclosed ceiling + hanging spotlight cones
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 20),
    new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.95 }),
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 6.1;
  scene.add(ceil);

  for (const [lx, lz] of [
    [-3.2, -1.6],
    [2.8, -1.4],
    [0, 2.6],
  ]) {
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.34, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x26201c, side: THREE.DoubleSide }),
    );
    shade.position.set(lx, 5.2, lz);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    );
    bulb.position.set(lx, 5.05, lz);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 4.9, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    cone.position.set(lx, 2.55, lz);
    scene.add(shade, bulb, cone);
  }

  // Grained fluted walnut vertical wood-slat walls + dark frieze + warm cove strip
  wallTex.repeat.set(3, 1);
  const woodWall = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.78 });
  const woodRib = new THREE.MeshStandardMaterial({ color: 0x62412c, roughness: 0.74 });
  const frieze = new THREE.MeshStandardMaterial({ color: 0x1a1513, roughness: 0.9 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 6.2, 0.4), woodWall);
  backWall.position.set(0, 3.1, -8.2);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 18), woodWall);
  leftWall.position.set(-10.2, 3.1, 0);
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 18), woodWall);
  rightWall.position.set(10.2, 3.1, 0);
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(22, 1.0, 0.5), frieze);
  topBand.position.set(0, 5.65, -8.1);
  const coveLight = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.08, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.85 }),
  );
  coveLight.position.set(0, 5.1, -7.9);
  scene.add(backWall, leftWall, rightWall, topBand, coveLight);
  neonAccents.push(coveLight);

  const ribGeo = new THREE.BoxGeometry(0.14, 5.1, 0.08);
  for (let x = -9.6; x <= 9.6; x += 0.62) {
    const rib = new THREE.Mesh(ribGeo, woodRib);
    rib.position.set(x, 2.55, -7.96);
    scene.add(rib);
  }

  // Green exit doorway on back-left wall
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 3.0, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55 }),
  );
  doorFrame.position.set(-7.6, 1.5, -7.96);
  const doorInset = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 2.75, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 }),
  );
  doorInset.position.set(-7.6, 1.38, -7.94);
  scene.add(doorFrame, doorInset);

  // L-shaped Lounge Bar Counter with glowing orange geometric trim, teal countertop & glassware
  const barFront = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 1.15, 0.98),
    new THREE.MeshStandardMaterial({ color: 0x5d3e2b, roughness: 0.58 }),
  );
  barFront.position.set(5.9, 0.58, -4.6);
  const barReturn = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.15, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x5d3e2b, roughness: 0.58 }),
  );
  barReturn.position.set(3.48, 0.58, -5.6);
  const barTop = new THREE.Mesh(
    new THREE.BoxGeometry(6.15, 0.14, 1.36),
    new THREE.MeshStandardMaterial({ color: 0x1e7e78, roughness: 0.28, metalness: 0.35 }),
  );
  barTop.position.set(5.9, 1.2, -4.6);
  const barNeon = new THREE.Mesh(
    new THREE.BoxGeometry(5.55, 0.14, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xe87a24, emissive: 0xe87a24, emissiveIntensity: 1.4 }),
  );
  barNeon.position.set(5.9, 0.62, -4.08);
  const barUnderGlow = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.07, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.1 }),
  );
  barUnderGlow.position.set(5.9, 1.1, -4.06);
  const barSign = new THREE.Mesh(
    new THREE.BoxGeometry(5.3, 1.08, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.9 }),
  );
  barSign.position.set(6.0, 4.18, -7.6);
  scene.add(barFront, barReturn, barTop, barNeon, barUnderGlow, barSign);
  neonAccents.push(barNeon, barSign);

  // Back-bar shelves + glowing bottles + foreground wine glasses
  const bottleColors = [0x16a34a, 0xf59e0b, 0xdc2626, 0xfef08a, 0x38bdf8, 0xa855f7];
  const bottleGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.44, 8);
  const bottleMats = bottleColors.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.2, metalness: 0.2 }),
  );
  const shelfBoardGeo = new THREE.BoxGeometry(4.6, 0.08, 0.45);
  for (let shelf = 0; shelf < 2; shelf += 1) {
    const board = new THREE.Mesh(shelfBoardGeo, frieze);
    board.position.set(5.4, 1.82 + shelf * 0.72, -7.75);
    scene.add(board);
    for (let b = 0; b < 8; b += 1) {
      const bottle = new THREE.Mesh(bottleGeo, bottleMats[(b + shelf) % bottleMats.length]);
      bottle.position.set(3.4 + b * 0.56, 2.06 + shelf * 0.72, -7.72);
      scene.add(bottle);
    }
  }
  for (const gx of [4.8, 5.2, 6.7]) {
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.04, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.75 }),
    );
    glass.position.set(gx, 1.36, -4.48);
    scene.add(glass);
  }

  // Retro orange-bordered cooler fridge
  const fridge = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 2.15, 0.92),
    new THREE.MeshStandardMaterial({ color: 0xe87a24, roughness: 0.38 }),
  );
  fridge.position.set(8.6, 1.08, -6.5);
  const fridgeGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 1.68, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0xbfe7f5,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.45,
    }),
  );
  fridgeGlass.position.set(8.6, 1.14, -6.01);
  scene.add(fridge, fridgeGlass);

  // 3 Tall Barstools with circular footrests
  const stoolTopMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.3 });
  const stoolLegMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.28 });
  for (const sx of [4.1, 5.65, 7.2]) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.11, 18), stoolTopMat);
    seat.position.set(sx, 0.94, -3.52);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.92, 10), stoolLegMat);
    stem.position.set(sx, 0.46, -3.52);
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 18), stoolLegMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.set(sx, 0.32, -3.52);
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16), stoolLegMat);
    basePlate.position.set(sx, 0.02, -3.52);
    scene.add(seat, stem, footRing, basePlate);
  }

  // Green upholstered armchairs + small side table with amber vase
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x2d5a4c, roughness: 0.85 });
  const armMat = new THREE.MeshStandardMaterial({ color: 0x23473c, roughness: 0.88 });
  for (const cx of [-6.0, -4.4, -1.9, -0.3]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 0.88), chairMat);
    seat.position.set(cx, 0.26, -6.8);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.74, 0.22), chairMat);
    back.position.set(cx, 0.68, -7.15);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.86), armMat);
    armL.position.set(cx - 0.42, 0.4, -6.8);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.86), armMat);
    armR.position.set(cx + 0.42, 0.4, -6.8);
    scene.add(seat, back, armL, armR);
  }
  const sideTbl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.28, 0.52, 12),
    new THREE.MeshStandardMaterial({ color: 0x5d3e2b, roughness: 0.6 }),
  );
  sideTbl.position.set(-3.15, 0.26, -6.95);
  const vase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 }),
  );
  vase.position.set(-3.15, 0.66, -6.95);
  scene.add(sideTbl, vase);

  // Framed wall poster artwork
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 1.3, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }),
  );
  frame.position.set(1.6, 2.75, -7.9);
  const art = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 1.12, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.68 }),
  );
  art.position.set(1.6, 2.75, -7.89);
  scene.add(frame, art);

  return neonAccents;
}

function buildHospitalWardScene(scene: THREE.Scene, floorTex: THREE.DataTexture, wallTex: THREE.DataTexture): void {
  scene.background = new THREE.Color(0x26353a);
  scene.fog = new THREE.FogExp2(0x26353a, 0.042);

  scene.add(new THREE.HemisphereLight(0xd8edf5, 0x263238, 0.8));
  const ceilA = new THREE.PointLight(0xe0f2fe, 2.4, 20);
  ceilA.position.set(-4.5, 4.4, 2);
  const ceilB = new THREE.PointLight(0xcfe5ee, 2.4, 20);
  ceilB.position.set(4.5, 4.4, -4);
  const exitGlow = new THREE.PointLight(0x22c55e, 1.4, 10);
  exitGlow.position.set(0, 3.2, -12.0);
  scene.add(ceilA, ceilB, exitGlow);

  // Single-draw-call procedural slate tile-grout hospital floor (cuts ~180 draw calls -> 1!)
  floorTex.repeat.set(4, 4);
  const hospFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 30),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.1,
    }),
  );
  hospFloor.rotation.x = -Math.PI / 2;
  scene.add(hospFloor);

  // Enclosed ceiling + recessed glowing fluorescent tubes
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 28),
    new THREE.MeshStandardMaterial({ color: 0x3b4447, roughness: 0.92 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 5.3;
  scene.add(ceiling);
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff });
  const tubeGeo = new THREE.BoxGeometry(1.8, 0.08, 0.46);
  for (const fx of [-5.2, 0, 5.2]) {
    for (const fz of [-7.5, -1.5, 4.5]) {
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set(fx, 5.24, fz);
      scene.add(tube);
    }
  }

  // Procedural tiled slate-teal walls + baseboard + beige upper frieze
  wallTex.repeat.set(4, 1);
  const tealWall = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.72 });
  const upperWall = new THREE.MeshStandardMaterial({ color: 0x7a766d, roughness: 0.85 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x2f3b40, roughness: 0.6 });
  const addWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const low = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.66, d), tealWall);
    low.position.set(x, y * 0.66, z);
    const high = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.34, d), upperWall);
    high.position.set(x, h * 0.66 + h * 0.17, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d + 0.03), baseboardMat);
    base.position.set(x, 0.12, z);
    scene.add(low, high, base);
  };
  addWall(24, 5.3, 0.4, 0, 2.65, -13.4);
  addWall(24, 5.3, 0.4, 0, 2.65, 13.4);
  addWall(0.4, 5.3, 27, -12.0, 2.65, 0);
  addWall(0.4, 5.3, 27, 12.0, 2.65, 0);

  // Central corridor partition pillar
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.2, 1.1), tealWall);
  pillar.position.set(0, 2.6, 0);
  const pillarBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 1.18), baseboardMat);
  pillarBase.position.set(0, 0.13, 0);
  scene.add(pillar, pillarBase);

  // Patient beds with side rails, blankets, pillows, IV poles & blue-white striped privacy curtains
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xcbe4f0, roughness: 0.72 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x6ea8be, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb6c2cc, metalness: 0.68, roughness: 0.28 });
  const curtainA = new THREE.MeshStandardMaterial({ color: 0x5b8fa8, roughness: 0.85 });
  const curtainB = new THREE.MeshStandardMaterial({ color: 0xdce8ee, roughness: 0.85 });

  for (const bz of [-6.0, 2.0]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 1.28), metalMat);
    frame.position.set(-8.8, 0.56, bz);
    const mat = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 1.14), mattressMat);
    mat.position.set(-8.8, 0.8, bz);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 1.18), blanketMat);
    blanket.position.set(-8.32, 0.81, bz);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.14, 0.84),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc }),
    );
    pillow.position.set(-9.65, 0.98, bz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.05), metalMat);
    rail.position.set(-8.9, 1.04, bz + 0.62);
    // IV drip pole beside bed
    const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.15, 8), metalMat);
    ivPole.position.set(-10.2, 1.08, bz + 0.85);
    const ivBag = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.85 }),
    );
    ivBag.position.set(-10.2, 1.98, bz + 0.85);
    scene.add(frame, mat, blanket, pillow, rail, ivPole, ivBag);

    // Overhead curtain rail + pleated blue-white striped privacy curtain (shared geometry)
    const track = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.06), metalMat);
    track.position.set(-8.8, 2.74, bz + 1.45);
    scene.add(track);
    const curtainGeo = new THREE.BoxGeometry(0.32, 2.38, 0.08);
    for (let s = 0; s < 8; s += 1) {
      const strip = new THREE.Mesh(curtainGeo, s % 2 === 0 ? curtainA : curtainB);
      strip.position.set(-9.9 + s * 0.32, 1.54, bz + 1.45);
      strip.rotation.y = s % 2 === 0 ? 0.24 : -0.24;
      scene.add(strip);
    }
  }

  // Waiting room teal chairs row
  const tealChairMat = new THREE.MeshStandardMaterial({ color: 0x3d7a74, roughness: 0.62 });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.12), metalMat);
  beam.position.set(-2.42, 0.44, -10.8);
  scene.add(beam);
  for (let i = 0; i < 4; i += 1) {
    const x = -3.8 + i * 0.92;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.66), tealChairMat);
    seat.position.set(x, 0.52, -10.8);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.09), tealChairMat);
    back.position.set(x, 0.92, -11.08);
    scene.add(seat, back);
  }

  // Supply cabinet bookshelf with folders
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 2.3, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.58 }),
  );
  cab.position.set(-8.6, 1.15, -12.6);
  const binderColors = [0x1d4ed8, 0x059669, 0xd97706, 0xb91c1c];
  for (let i = 0; i < 4; i += 1) {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.36, 0.34),
      new THREE.MeshStandardMaterial({ color: binderColors[i] }),
    );
    b.position.set(-9.1 + i * 0.33, 1.65, -12.4);
    scene.add(b);
  }
  scene.add(cab);

  // Detailed Wheelchair prop
  const wcSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.6), new THREE.MeshStandardMaterial({ color: 0x1e2228 }));
  wcSeat.position.set(3.8, 0.58, 6.2);
  const wcBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.66, 0.08), new THREE.MeshStandardMaterial({ color: 0x1e2228 }));
  wcBack.position.set(3.8, 0.94, 6.5);
  for (const wx of [3.42, 4.18]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 8, 22), metalMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(wx, 0.36, 6.2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), metalMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(wx, 0.36, 6.2);
    scene.add(wheel, hub);
  }
  scene.add(wcSeat, wcBack);

  // Standing Water Cooler with blue jug & tap buttons
  const coolerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 1.08, 0.56),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 }),
  );
  coolerBody.position.set(2.8, 0.54, -10.6);
  const jug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.56, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 }),
  );
  jug.position.set(2.8, 1.35, -10.6);
  scene.add(coolerBody, jug);

  // Restroom zone: weathered brown stalls with chrome latches + urinals + porcelain pedestal sinks
  const stallMat = new THREE.MeshStandardMaterial({ color: 0x6e4f3a, roughness: 0.85 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 });
  for (let i = 0; i < 3; i += 1) {
    const z = -5.5 + i * 2.5;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, 2.0), stallMat);
    door.position.set(9.2, 1.25, z);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), metalMat);
    latch.position.set(9.18, 1.15, z + 0.72);
    const divider = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.25, 0.12), stallMat);
    divider.position.set(10.5, 1.25, z - 1.15);
    scene.add(door, latch, divider);
  }
  for (const uz of [-1.2, 0.4, 2.0]) {
    const urinal = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.48), porcelainMat);
    urinal.position.set(11.45, 0.96, uz);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), metalMat);
    pipe.position.set(11.45, 1.52, uz);
    scene.add(urinal, pipe);
  }
  for (const sz of [3.8, 5.6, 7.4]) {
    const basin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.72), porcelainMat);
    basin.position.set(11.3, 0.92, sz);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.22, 8), metalMat);
    faucet.position.set(11.48, 1.12, sz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.82, 12), porcelainMat);
    ped.position.set(11.38, 0.41, sz);
    scene.add(basin, faucet, ped);
  }

  // Rolling medical carts, UV disinfection stand, potted ferns & decorative trash bin
  for (const [cx, cz] of [
    [-3.8, 4.2],
    [4.4, -3.0],
  ]) {
    const cart = buildPropMesh('medical_cart');
    cart.position.set(cx, 0, cz);
    scene.add(cart);
  }
  const uvBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 12), metalMat);
  uvBase.position.set(-4.8, 0.08, 0.4);
  const uvLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1.55, 10),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  uvLamp.position.set(-4.8, 0.92, 0.4);
  scene.add(uvBase, uvLamp);

  for (const [px, pz] of [
    [-5.8, -10.8],
    [6.8, -10.2],
    [-6.2, 9.6],
  ]) {
    const plant = buildPropMesh('potted_plant');
    plant.position.set(px, 0, pz);
    scene.add(plant);
  }
  const bin = buildPropMesh('trash_bin');
  bin.position.set(5.4, 0, 8.8);
  scene.add(bin);

  // Doorways + Glowing Green EXIT Wall Signs
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const exitMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const doorA = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 0.15), doorMat);
  doorA.position.set(0, 1.4, -13.18);
  const exitA = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.08), exitMat);
  exitA.position.set(0, 3.25, -13.12);
  const doorB = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.8, 1.9), doorMat);
  doorB.position.set(-11.78, 1.4, 0);
  const exitB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.95), exitMat);
  exitB.position.set(-11.72, 3.25, 0);
  scene.add(doorA, exitA, doorB, exitB);
}

/**
 * High-craft Three.js + `expo-gl` 3D engine for **Hide and Seek**.
 * - Enclosed ceiling Retro Lounge Lobby (`lobby`) + Hospital Ward & Restroom (`hospital`).
 * - Detailed blue-tracksuit avatars, Seeker visors, stun star halos, running cycle + dust puffs.
 * - Smoothly interpolated ±45° prop rotation, Transform pop-in + smoke cloud burst,
 *   X-ray volumetric scan cone + through-wall wireframe silhouettes, and elevated spectator camera.
 */
export function HideAndSeek3DScene(props: HideAndSeek3DSceneProps) {
  const GLViewComp = getGLView();
  const [glFailed, setGlFailed] = useState(false);

  const propsRef = useRef(props);
  propsRef.current = props;
  const lastSmokeKeyRef = useRef(props.smokeBurstKey);
  const lastXrayKeyRef = useRef(props.xrayBurstKey);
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

  useEffect(() => {
    setGlFailed(false);
  }, [props.environment]);

  const fallbackImg = props.environment === 'lobby' ? HS_LOBBY_BG : HS_HOSPITAL_BG;

  if (!GLViewComp || glFailed) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <Image source={fallbackImg} style={StyleSheet.absoluteFill} resizeMode="cover" />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Image source={fallbackImg} style={[StyleSheet.absoluteFill, { opacity: 0.2 }]} resizeMode="cover" />
      <GLViewComp
        key={props.environment}
        style={StyleSheet.absoluteFill}
        onContextCreate={(gl) => {
          if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          cleanupRef.current?.();
          try {
            const width = gl.drawingBufferWidth || 800;
            const height = gl.drawingBufferHeight || 360;
            const renderer = new THREE.WebGLRenderer({
              canvas: {
                width,
                height,
                style: {},
                addEventListener: () => undefined,
                removeEventListener: () => undefined,
                clientHeight: height,
                clientWidth: width,
              } as unknown as HTMLCanvasElement,
              context: gl,
              antialias: true,
            });
            renderer.setSize(width, height);
            renderer.setPixelRatio(1);

            const scene = new THREE.Scene();
            const shadowTex = createRadialShadowTexture(64);
            const sharedShadowMat = new THREE.MeshBasicMaterial({
              map: shadowTex,
              transparent: true,
              depthWrite: false,
            });
            const isLobby = propsRef.current.environment === 'lobby';
            const floorTex = isLobby
              ? createTileGroutTexture(0x262932, 0x313641, 0x171a20, 128, 4)
              : createTileGroutTexture(0x525b63, 0x5f6972, 0x353c42, 128, 4);
            const wallTex = isLobby
              ? createWoodGrainTexture(0x4a3222, 0x332116, 128)
              : createTileGroutTexture(0x4a6268, 0x526b72, 0x2f3e42, 128, 4);

            let lobbyNeon: THREE.Mesh[] = [];
            if (isLobby) {
              lobbyNeon = buildRetroLobbyScene(scene, floorTex, wallTex);
            } else {
              buildHospitalWardScene(scene, floorTex, wallTex);
            }

            const camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.1, 70);
            const curLook = new THREE.Vector3(0, 1.25, 0);
            const tmpDesiredPos = new THREE.Vector3();
            const tmpDesiredLook = new THREE.Vector3();
            const avatars = new Map<string, RiggedAvatar>();

            // Pre-allocated fixed-size Smoke/Trail Particle Pool (ZERO runtime allocs / ZERO shader churn!)
            const POOL_SIZE = 36;
            const puffGeo = new THREE.SphereGeometry(0.3, 12, 10);
            const smokePool: Array<{
              mesh: THREE.Mesh;
              mat: THREE.MeshBasicMaterial;
              active: boolean;
              vx: number;
              vy: number;
              vz: number;
              life: number;
              maxLife: number;
            }> = [];
            for (let i = 0; i < POOL_SIZE; i += 1) {
              const mat = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0,
              });
              const m = new THREE.Mesh(puffGeo, mat);
              m.visible = false;
              scene.add(m);
              smokePool.push({
                mesh: m,
                mat,
                active: false,
                vx: 0,
                vy: 0,
                vz: 0,
                life: 0,
                maxLife: 0.7,
              });
            }
            let poolCursor = 0;
            const spawnSmoke = (x: number, z: number, count: number, scale = 1, colorHex = 0xffffff) => {
              for (let i = 0; i < count; i += 1) {
                const slot = smokePool[poolCursor];
                poolCursor = (poolCursor + 1) % POOL_SIZE;
                slot.active = true;
                slot.life = 0;
                slot.maxLife = 0.58 + Math.random() * 0.32;
                slot.vx = (Math.random() - 0.5) * 1.55;
                slot.vy = 0.85 + Math.random() * 1.4;
                slot.vz = (Math.random() - 0.5) * 1.55;
                slot.mesh.visible = true;
                slot.mesh.position.set(
                  x + (Math.random() - 0.5) * 0.55,
                  0.32 + Math.random() * 0.85,
                  z + (Math.random() - 0.5) * 0.55,
                );
                slot.mesh.scale.setScalar(scale * (0.55 + Math.random() * 0.7));
                slot.mat.color.setHex(colorHex);
                slot.mat.opacity = 0.88;
              }
            };
            const tmpShake = { x: 0, y: 0, z: 0 };
            const tmpCamTarget = { x: 0, y: 0, z: 0 };
            const tmpCamDesired = { x: 0, y: 0, z: 0 };
            const tmpCamClamped = { x: 0, y: 0, z: 0 };
            let shakeIntensity = 0;

            cleanupRef.current = () => {
              smokePool.forEach((pf) => pf.mat.dispose());
              puffGeo.dispose();
              disposeObject3DResources(scene);
              floorTex.dispose();
              wallTex.dispose();
              shadowTex.dispose();
              sharedShadowMat.dispose();
              scene.clear();
              renderer.dispose();
            };

            // Expanding cyan X-ray Vision radar ring + volumetric forward scan cone
            const scanRing = new THREE.Mesh(
              new THREE.TorusGeometry(1.0, 0.085, 10, 40),
              new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.0,
                depthTest: false,
              }),
            );
            scanRing.rotation.x = Math.PI / 2;
            scanRing.position.y = 0.88;
            const scanCone = new THREE.Mesh(
              new THREE.ConeGeometry(4.2, 11.0, 20, 1, true),
              new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.0,
                side: THREE.DoubleSide,
                depthWrite: false,
              }),
            );
            scanCone.rotation.x = Math.PI / 2;
            scene.add(scanRing, scanCone);
            let scanProgress = 1;

            const localPos: HideAndSeekVector3 = {
              ...(propsRef.current.players.find((p) => p.id === propsRef.current.localPlayerId)
                ?.position ?? { x: 0, y: 0, z: 2 }),
            };
            let localYaw = 0;
            let wasMoving = false;
            let dustTimer = 0;
            const remoteDustTimers = new Map<string, number>();
            let prevTime = Date.now();
            let animPhase = 0;

            const tick = () => {
              if (!mountedRef.current) return;
              rafRef.current = requestAnimationFrame(tick);
              const now = Date.now();
              const dt = Math.min(0.05, Math.max(0.008, (now - prevTime) / 1000));
              prevTime = now;
              animPhase += dt;

              const p = propsRef.current;
              const isHospital = p.environment === 'hospital';
              const meState = p.players.find((pl) => pl.id === p.localPlayerId);
              const joy = p.joystickVecRef.current;
              const camYaw = p.cameraYawRef.current;
              const camPitch = p.cameraPitchRef.current;
              const isMoving =
                Math.hypot(joy.x, joy.y) > 0.12 && !p.isSpectating && !meState?.isEliminated;

              if (isMoving) {
                const speed = meState?.propKind
                  ? HIDE_AND_SEEK_CONSTANTS.propWalkSpeed
                  : HIDE_AND_SEEK_CONSTANTS.walkSpeed;
                const fwdX = -Math.sin(camYaw);
                const fwdZ = -Math.cos(camYaw);
                const rightX = Math.cos(camYaw);
                const rightZ = -Math.sin(camYaw);
                const moveX = fwdX * -joy.y + rightX * joy.x;
                const moveZ = fwdZ * -joy.y + rightZ * joy.x;
                const clamped = clampHideAndSeekPosition(
                  { x: localPos.x + moveX * speed * dt, y: 0, z: localPos.z + moveZ * speed * dt },
                  isHospital,
                );
                localPos.x = clamped.x;
                localPos.z = clamped.z;
                const targetYaw = Math.atan2(moveX, moveZ);
                let diff = targetYaw - localYaw;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                localYaw += diff * Math.min(1, dt * 14);
                dustTimer += dt;
                if (dustTimer > 0.2) {
                  dustTimer = 0;
                  spawnSmoke(localPos.x, localPos.z, 2, 0.42, p.trailColorHex ?? 0xffffff);
                }
                wasMoving = true;
                p.onLocalPositionTick({ ...localPos }, localYaw, true);
              } else if (wasMoving) {
                // Broadcast final resting pose so remote clients stop the running animation immediately
                wasMoving = false;
                p.onLocalPositionTick({ ...localPos }, localYaw, false);
              }

              // Subtle lobby neon glow pulse
              lobbyNeon.forEach((m, idx) => {
                const mat = m.material as THREE.MeshStandardMaterial;
                mat.emissiveIntensity = 1.0 + Math.sin(animPhase * 2.2 + idx * 0.9) * 0.22;
              });

              if (p.smokeBurstKey !== lastSmokeKeyRef.current) {
                lastSmokeKeyRef.current = p.smokeBurstKey;
                spawnSmoke(localPos.x, localPos.z, 16, 1.2);
                shakeIntensity = Math.max(shakeIntensity, 0.08);
              }
              if (p.xrayBurstKey !== lastXrayKeyRef.current) {
                lastXrayKeyRef.current = p.xrayBurstKey;
                scanProgress = 0;
                shakeIntensity = Math.max(shakeIntensity, 0.06);
              }

              const present = new Set<string>();
              for (const pl of p.players) {
                present.add(pl.id);
                let rig = avatars.get(pl.id);
                if (!rig) {
                  rig = buildPlayerAvatar(pl, sharedShadowMat);
                  avatars.set(pl.id, rig);
                  scene.add(rig.root);
                }

                const isMe = pl.id === p.localPlayerId;
                const px = isMe ? localPos.x : pl.position.x;
                const pz = isMe ? localPos.z : pl.position.z;
                const pyaw = isMe ? localYaw : pl.yaw;
                if (isMe) {
                  rig.root.position.set(px, 0, pz);
                  rig.root.rotation.y = pyaw;
                } else {
                  const dxR = px - rig.root.position.x;
                  const dzR = pz - rig.root.position.z;
                  if (Math.hypot(dxR, dzR) > 6.0 || (rig.root.position.x === 0 && rig.root.position.z === 0 && rig.root.rotation.y === 0)) {
                    rig.root.position.set(px, 0, pz);
                    rig.root.rotation.y = pyaw;
                  } else {
                    const moveLerp = dampFactor(10, dt);
                    rig.root.position.x += dxR * moveLerp;
                    rig.root.position.z += dzR * moveLerp;
                    let rDiff = pyaw - rig.root.rotation.y;
                    while (rDiff > Math.PI) rDiff -= Math.PI * 2;
                    while (rDiff < -Math.PI) rDiff += Math.PI * 2;
                    rig.root.rotation.y += rDiff * moveLerp;
                  }
                  if (pl.isMoving && !pl.isEliminated) {
                    const nextRemoteTimer = (remoteDustTimers.get(pl.id) ?? 0) + dt;
                    if (nextRemoteTimer > 0.24) {
                      remoteDustTimers.set(pl.id, 0);
                      const remoteHex = resolvePlayerTrailColorHex(pl);
                      spawnSmoke(rig.root.position.x, rig.root.position.z, 1, 0.4, remoteHex);
                    } else {
                      remoteDustTimers.set(pl.id, nextRemoteTimer);
                    }
                  } else {
                    remoteDustTimers.set(pl.id, 0);
                  }
                }
                rig.seekerVisor.visible = pl.role === 'seeker';

                if (pl.propKind !== rig.currentProp) {
                  while (rig.propGroup.children.length > 0) {
                    const oldProp = rig.propGroup.children[0];
                    rig.propGroup.remove(oldProp);
                    disposeObject3DResources(oldProp);
                  }
                  rig.currentProp = pl.propKind;
                  rig.propPopScale = 0.25;
                  if (pl.propKind) {
                    rig.propGroup.add(buildPropMesh(pl.propKind));
                  }
                }
                rig.bodyGroup.visible = !pl.propKind;
                rig.propGroup.visible = Boolean(pl.propKind);
                if (pl.propKind) {
                  // Smooth pop-in scale + smooth ±45° rotation interpolation
                  rig.propPopScale += (1 - rig.propPopScale) * dampFactor(12, dt);
                  rig.propGroup.scale.setScalar(rig.propPopScale);
                  const targetPropYaw = (pl.propRotationDeg * Math.PI) / 180;
                  let yDiff = targetPropYaw - rig.propYawRad;
                  while (yDiff > Math.PI) yDiff -= Math.PI * 2;
                  while (yDiff < -Math.PI) yDiff += Math.PI * 2;
                  rig.propYawRad += yDiff * dampFactor(12, dt);
                  rig.propGroup.rotation.y = rig.propYawRad;
                }

                // Stunned spinning golden stars above countered Seeker
                const stunnedNow = pl.isStunned && now < pl.stunnedUntilMs;
                rig.stunHalo.visible = stunnedNow && !pl.isEliminated;
                if (stunnedNow) rig.stunHalo.rotation.y += dt * 4.5;

                // Collapsed body on elimination + expressive forward sprint torso lean
                if (pl.isEliminated) {
                  rig.bodyGroup.visible = true;
                  rig.propGroup.visible = false;
                  rig.bodyGroup.rotation.x += (-Math.PI / 2 - rig.bodyGroup.rotation.x) * dampFactor(9, dt);
                  rig.bodyGroup.position.y = 0.25;
                } else {
                  const moving = isMe ? isMoving : pl.isMoving;
                  if (moving) {
                    const swing = Math.sin(animPhase * 12.5) * 0.78;
                    rig.leftLeg.rotation.x = swing;
                    rig.rightLeg.rotation.x = -swing;
                    rig.leftArm.rotation.x = -swing * 0.9;
                    rig.rightArm.rotation.x = swing * 0.9;
                    rig.bodyGroup.rotation.x += (0.14 - rig.bodyGroup.rotation.x) * dampFactor(12, dt);
                    rig.bodyGroup.position.y = Math.abs(Math.sin(animPhase * 12.5)) * 0.095;
                  } else {
                    const breathe = Math.sin(animPhase * 2.4) * 0.025;
                    rig.leftLeg.rotation.x = 0;
                    rig.rightLeg.rotation.x = 0;
                    rig.leftArm.rotation.x = breathe;
                    rig.rightArm.rotation.x = -breathe;
                    rig.bodyGroup.rotation.x += (0 - rig.bodyGroup.rotation.x) * dampFactor(10, dt);
                    rig.bodyGroup.position.y = breathe * 0.45;
                  }
                }

                rig.xrayOverlay.visible = p.isXrayActive && !isMe && !pl.isEliminated;
                const mat = rig.xrayOverlay.material as THREE.MeshBasicMaterial;
                mat.color.setHex(pl.role === 'seeker' ? 0xf43f5e : 0x38bdf8);
              }
              for (const [id, rig] of avatars.entries()) {
                if (!present.has(id)) {
                  scene.remove(rig.root);
                  disposeObject3DResources(rig.root);
                  avatars.delete(id);
                  remoteDustTimers.delete(id);
                }
              }

              for (let i = 0; i < POOL_SIZE; i += 1) {
                const slot = smokePool[i];
                if (!slot.active) continue;
                slot.life += dt;
                if (slot.life >= slot.maxLife) {
                  slot.active = false;
                  slot.mesh.visible = false;
                  continue;
                }
                slot.mesh.position.x += slot.vx * dt;
                slot.mesh.position.y += slot.vy * dt;
                slot.mesh.position.z += slot.vz * dt;
                slot.mesh.scale.addScalar(dt * 0.85);
                slot.mat.opacity = (1 - slot.life / slot.maxLife) * 0.88;
              }

              // X-ray radar ring + forward scan cone
              if (scanProgress < 1) {
                scanProgress = Math.min(1, scanProgress + dt * 0.78);
                scanRing.position.set(localPos.x, 0.88, localPos.z);
                scanRing.scale.setScalar(0.8 + scanProgress * 20);
                (scanRing.material as THREE.MeshBasicMaterial).opacity = (1 - scanProgress) * 0.78;
                scanCone.position.set(
                  localPos.x - Math.sin(camYaw) * 5.2,
                  1.3,
                  localPos.z - Math.cos(camYaw) * 5.2,
                );
                scanCone.rotation.z = camYaw;
                (scanCone.material as THREE.MeshBasicMaterial).opacity = (1 - scanProgress) * 0.14;
              } else {
                (scanRing.material as THREE.MeshBasicMaterial).opacity = 0;
                (scanCone.material as THREE.MeshBasicMaterial).opacity = p.isXrayActive ? 0.06 : 0;
              }

              // Zero-allocation damped camera + AABB wall-clipping pull-in + micro shake (never shifts 2D hitboxes!)
              const camBounds = isHospital ? HOSPITAL_CAMERA_BOUNDS : LOBBY_CAMERA_BOUNDS;
              shakeIntensity = Math.max(0, shakeIntensity - dt * 0.42);
              computeMicroShakeOffset(shakeIntensity, animPhase, tmpShake);

              if (p.isSpectating) {
                const targetPlayer = p.players.find((pl) => pl.id === p.spectatorTargetId);
                const tx = targetPlayer ? targetPlayer.position.x : 0;
                const tz = targetPlayer ? targetPlayer.position.z : 0;
                tmpCamTarget.x = tx;
                tmpCamTarget.y = 1.0;
                tmpCamTarget.z = tz;
                tmpCamDesired.x = tx + Math.sin(camYaw) * 9.4;
                tmpCamDesired.y = 6.6;
                tmpCamDesired.z = tz + Math.cos(camYaw) * 9.4;
                clampCameraInsideBounds(tmpCamTarget, tmpCamDesired, camBounds, tmpCamClamped);
                tmpDesiredPos.set(tmpCamClamped.x, tmpCamClamped.y, tmpCamClamped.z);
                tmpDesiredLook.set(tx, 1.0, tz);
                camera.position.lerp(tmpDesiredPos, dampFactor(4.5, dt));
                curLook.lerp(tmpDesiredLook, dampFactor(5.5, dt));
                camera.lookAt(curLook);
              } else {
                const dist = p.environment === 'lobby' ? 5.9 : 5.0;
                const height = 2.4 + camPitch * 2.2;
                tmpCamTarget.x = localPos.x;
                tmpCamTarget.y = 1.28;
                tmpCamTarget.z = localPos.z;
                tmpCamDesired.x = localPos.x + Math.sin(camYaw) * dist;
                tmpCamDesired.y = Math.max(1.25, Math.min(5.0, height));
                tmpCamDesired.z = localPos.z + Math.cos(camYaw) * dist;
                clampCameraInsideBounds(tmpCamTarget, tmpCamDesired, camBounds, tmpCamClamped);
                tmpDesiredPos.set(
                  tmpCamClamped.x + tmpShake.x,
                  tmpCamClamped.y + tmpShake.y,
                  tmpCamClamped.z + tmpShake.z,
                );
                tmpDesiredLook.set(localPos.x, 1.28, localPos.z);
                camera.position.lerp(tmpDesiredPos, dampFactor(9.0, dt));
                curLook.lerp(tmpDesiredLook, dampFactor(11.0, dt));
                camera.lookAt(curLook);
              }
              const targetFov = isMoving && !p.isSpectating ? 62 : 58;
              if (Math.abs(camera.fov - targetFov) > 0.05) {
                camera.fov += (targetFov - camera.fov) * dampFactor(6.0, dt);
                camera.updateProjectionMatrix();
              }

              renderer.render(scene, camera);
              gl.endFrameEXP();
            };

            tick();
          } catch {
            setGlFailed(true);
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
          }
        }}
      />
    </View>
  );
}
