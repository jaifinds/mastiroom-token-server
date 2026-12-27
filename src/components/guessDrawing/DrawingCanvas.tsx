import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GD_CONSTANTS, resolveStrokeAppearance } from '@/domain/guessDrawing';
import {
  interpolateStrokePoints,
  simplifyStrokePoints,
} from '@/domain/guessDrawingCanvasMath';
import { guessDrawingAudio } from '@/services/guessDrawing/guessDrawingAudio';
import type {
  DrawingStroke,
  DrawingThicknessKind,
  DrawingToolKind,
  StrokePoint,
} from '@/types/guessDrawing';

interface DrawingCanvasProps {
  strokes: DrawingStroke[];
  editable: boolean;
  tool?: DrawingToolKind;
  color?: string;
  thickness?: DrawingThicknessKind;
  compact?: boolean;
  onStrokeComplete?: (stroke: DrawingStroke) => void;
}

/**
 * Pure React Native multi-stroke freehand drawing board (zero extra native SVG module needed!).
 * Supports Pen, Marker, Brush, Highlighter (translucent), and Eraser across 4 thickness presets
 * and normalized 0..1 coordinates so every player sees identical strokes at any screen size.
 */
export function DrawingCanvas({
  strokes,
  editable,
  tool = 'pen',
  color = '#111827',
  thickness = 'medium',
  compact = false,
  onStrokeComplete,
}: DrawingCanvasProps) {
  const [layout, setLayout] = useState({ width: 320, height: compact ? 150 : 250 });
  const [draftPoints, setDraftPoints] = useState<StrokePoint[] | null>(null);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const toolRef = useRef({ tool, color, thickness, editable, onStrokeComplete });
  toolRef.current = { tool, color, thickness, editable, onStrokeComplete };
  const activePointsRef = useRef<StrokePoint[]>([]);

  const toNormalized = (lx: number, ly: number): StrokePoint => ({
    x: Math.max(0, Math.min(1, lx / Math.max(1, layoutRef.current.width))),
    y: Math.max(0, Math.min(1, ly / Math.max(1, layoutRef.current.height))),
  });

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => toolRef.current.editable,
        onMoveShouldSetPanResponder: () => toolRef.current.editable,
        onPanResponderGrant: (evt) => {
          if (!toolRef.current.editable) return;
          const pt = toNormalized(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
          activePointsRef.current = [pt];
          setDraftPoints([pt]);
          guessDrawingAudio.playSfx('draw');
        },
        onPanResponderMove: (evt) => {
          if (!toolRef.current.editable) return;
          const pts = activePointsRef.current;
          if (pts.length >= GD_CONSTANTS.canvasMaxPointsPerStroke * 2) return;
          const next = toNormalized(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
          const prev = pts[pts.length - 1];
          if (prev && Math.hypot(next.x - prev.x, next.y - prev.y) < 0.0055) return;
          pts.push(next);
          setDraftPoints([...pts]);
        },
        onPanResponderRelease: () => {
          if (!toolRef.current.editable) return;
          const pts = activePointsRef.current;
          if (pts.length > 0 && toolRef.current.onStrokeComplete) {
            const look = resolveStrokeAppearance(
              toolRef.current.tool,
              toolRef.current.thickness,
              toolRef.current.color,
            );
            const leanPoints = simplifyStrokePoints(
              pts,
              0.008,
              GD_CONSTANTS.canvasMaxPointsPerStroke,
            );
            toolRef.current.onStrokeComplete({
              id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              tool: toolRef.current.tool,
              color: look.color,
              width: look.width,
              opacity: look.opacity,
              points: leanPoints,
            });
          }
          activePointsRef.current = [];
          setDraftPoints(null);
        },
        onPanResponderTerminate: () => {
          activePointsRef.current = [];
          setDraftPoints(null);
        },
      }),
    [],
  );

  const renderStroke = (stroke: DrawingStroke, keyPrefix: string) => {
    const scale = compact ? 0.62 : 1;
    const strokeW = Math.max(1.5, stroke.width * scale);
    if (!stroke.points || stroke.points.length === 0) return null;
    if (layout.width <= 0 || layout.height <= 0) return null;

    const pts = interpolateStrokePoints(
      stroke.points,
      compact ? 0.04 : 0.022,
      compact ? 90 : 140,
    );

    if (pts.length === 1) {
      const cx = pts[0].x * layout.width;
      const cy = pts[0].y * layout.height;
      return (
        <View
          key={`${keyPrefix}-dot`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: cx - strokeW / 2,
            top: cy - strokeW / 2,
            width: strokeW,
            height: strokeW,
            borderRadius: strokeW / 2,
            backgroundColor: stroke.color,
            opacity: stroke.opacity,
          }}
        />
      );
    }

    const segments: React.ReactNode[] = [];
    for (let i = 1; i < pts.length; i += 1) {
      const x1 = pts[i - 1].x * layout.width;
      const y1 = pts[i - 1].y * layout.height;
      const x2 = pts[i].x * layout.width;
      const y2 = pts[i].y * layout.height;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(strokeW, Math.hypot(dx, dy) + strokeW * 0.65);
      const angle = Math.atan2(dy, dx);
      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      segments.push(
        <View
          key={`${keyPrefix}-${i}`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: midX - len / 2,
            top: midY - strokeW / 2,
            width: len,
            height: strokeW,
            borderRadius: strokeW / 2,
            backgroundColor: stroke.color,
            opacity: stroke.opacity,
            transform: [{ rotate: `${angle}rad` }],
          }}
        />,
      );
    }
    return <React.Fragment key={keyPrefix}>{segments}</React.Fragment>;
  };

  const draftLook = resolveStrokeAppearance(tool, thickness, color);

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 10 && height > 10) {
          setLayout({ width, height });
        }
      }}
      style={[styles.canvas, compact && styles.canvasCompact]}
    >
      {strokes.length === 0 && !draftPoints ? (
        <View pointerEvents="none" style={styles.hintWrap}>
          {editable ? (
            <View style={styles.hintInner}>
              <Ionicons name="pencil-outline" size={24} color="#CBD5E1" />
              <Text style={styles.hintTxt}>Slide to Draw</Text>
            </View>
          ) : (
            <Text style={styles.hintTxt}>
              {compact ? 'No drawing' : 'Waiting for strokes...'}
            </Text>
          )}
        </View>
      ) : null}

      {strokes.map((st, idx) => renderStroke(st, st.id || `s-${idx}`))}

      {draftPoints
        ? renderStroke(
            {
              id: 'draft',
              tool,
              color: draftLook.color,
              width: draftLook.width,
              opacity: draftLook.opacity,
              points: draftPoints,
            },
            'draft',
          )
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  canvasCompact: {
    flex: 0,
    height: 146,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  hintWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintInner: {
    alignItems: 'center',
    gap: 4,
  },
  hintTxt: {
    color: '#CBD5E1',
    fontSize: 16,
    fontWeight: '700',
  },
});
