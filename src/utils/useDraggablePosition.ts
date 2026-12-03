import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface FloatingPos {
  x: number;
  y: number;
}

interface UseDraggablePositionOptions {
  storageKey: string;
  getDefaultPos: () => FloatingPos;
  buttonSize?: number;
  panelWidth?: number;
  panelHeight?: number;
  minY?: number;
}

function clampPos(pos: FloatingPos, buttonSize: number, minY = 56): FloatingPos {
  if (typeof window === 'undefined') return pos;
  const pad = 10;
  const safeMinY = Math.max(pad, minY);
  const maxX = Math.max(pad, window.innerWidth - buttonSize - pad);
  const maxY = Math.max(safeMinY, window.innerHeight - buttonSize - pad);
  return {
    x: Math.min(Math.max(pad, pos.x), maxX),
    y: Math.min(Math.max(safeMinY, pos.y), maxY),
  };
}

export function useDraggablePosition({
  storageKey,
  getDefaultPos,
  buttonSize = 56,
  panelWidth = 384,
  panelHeight = 520,
  minY = 56,
}: UseDraggablePositionOptions) {
  const [pos, setPos] = useState<FloatingPos>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 80 };
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          const rescued = clampPos(parsed, buttonSize, minY);
          if (rescued.x !== parsed.x || rescued.y !== parsed.y) {
            try {
              localStorage.setItem(storageKey, JSON.stringify(rescued));
            } catch {}
          }
          return rescued;
        }
      }
    } catch {}
    return clampPos(getDefaultPos(), buttonSize, minY);
  });

  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const suppressNextClickRef = useRef(false);

  // Keep inside viewport on window resize
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => clampPos(prev, buttonSize, minY));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [buttonSize, minY]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      if (st.pointerId !== null && e.pointerId !== st.pointerId) return;

      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.moved && Math.hypot(dx, dy) > 5) {
        st.moved = true;
        suppressNextClickRef.current = true;
        setIsDragging(true);
      }

      if (st.moved) {
        const next = clampPos({ x: st.origX + dx, y: st.origY + dy }, buttonSize, minY);
        setPos(next);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st.active) return;
      if (st.pointerId !== null && e.pointerId !== st.pointerId) return;

      const moved = st.moved;
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;

      st.active = false;
      st.pointerId = null;
      st.moved = false;
      setIsDragging(false);

      if (moved) {
        const finalPos = clampPos({ x: st.origX + dx, y: st.origY + dy }, buttonSize, minY);
        setPos(finalPos);
        try {
          localStorage.setItem(storageKey, JSON.stringify(finalPos));
        } catch {}
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);
      } else {
        suppressNextClickRef.current = false;
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [buttonSize, minY, storageKey]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      try {
        (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
      } catch {}
      dragStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: pos.x,
        origY: pos.y,
        moved: false,
      };
      suppressNextClickRef.current = false;
    },
    [pos.x, pos.y]
  );

  const shouldSuppressClick = useCallback(() => {
    return suppressNextClickRef.current;
  }, []);

  // Compute clamped popup coordinates guaranteed to fit inside viewport regardless of where icon was dragged
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const effW = Math.min(panelWidth, vw - 20);
  const effH = Math.min(panelHeight, vh - 90);
  const openLeft = pos.x + buttonSize / 2 > vw / 2;
  const openAbove = pos.y + buttonSize / 2 > vh / 2;

  const desiredPanelX = openLeft ? pos.x + buttonSize - effW : pos.x;
  const desiredPanelY = openAbove ? pos.y - effH - 12 : pos.y + buttonSize + 12;

  const panelX = Math.min(Math.max(10, desiredPanelX), Math.max(10, vw - effW - 10));
  const panelY = Math.min(Math.max(minY, desiredPanelY), Math.max(minY, vh - effH - 10));

  return {
    pos,
    isDragging,
    onPointerDown,
    shouldSuppressClick,
    panelOffsetX: panelX - pos.x,
    panelOffsetY: panelY - pos.y,
  };
}
