import { useEffect, useRef, useState, RefObject } from 'react';

interface UsePullToRefreshOptions {
  enabled: boolean;
  isRefreshing: boolean;
  onRefresh: () => void | Promise<void>;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  threshold?: number;
  maxPull?: number;
}

interface UsePullToRefreshResult {
  pullDistance: number;
  isPulling: boolean;
  isReadyToRefresh: boolean;
  justCompleted: boolean;
}

function getWindowScrollTop(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  return (
    window.scrollY ||
    window.pageYOffset ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0
  );
}

function isTargetAllowedForPull(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;

  let el: HTMLElement | null = target;
  while (el && el !== document.body && el !== document.documentElement) {
    const tag = el.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'OPTION' ||
      tag === 'CANVAS' ||
      tag === 'VIDEO' ||
      el.isContentEditable ||
      el.hasAttribute('data-no-pull-refresh')
    ) {
      return false;
    }

    const style = window.getComputedStyle(el);
    if (style.position === 'fixed') {
      return false;
    }

    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      el.scrollHeight > el.clientHeight + 2 &&
      el.scrollTop > 2
    ) {
      return false;
    }

    el = el.parentElement;
  }

  return true;
}

export function usePullToRefresh({
  enabled,
  isRefreshing,
  onRefresh,
  scrollContainerRef,
  threshold = 56,
  maxPull = 92,
}: UsePullToRefreshOptions): UsePullToRefreshResult {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);

  const enabledRef = useRef(enabled);
  const isRefreshingRef = useRef(isRefreshing);
  const onRefreshRef = useRef(onRefresh);
  const pullDistanceRef = useRef(0);
  const trackingRef = useRef(false);
  const pullingRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lastTriggerAtRef = useRef(0);
  const wasRefreshingRef = useRef(isRefreshing);
  const triggeredByPullRef = useRef(false);

  enabledRef.current = enabled;
  isRefreshingRef.current = isRefreshing;
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (wasRefreshingRef.current && !isRefreshing) {
      if (triggeredByPullRef.current) {
        triggeredByPullRef.current = false;
        setJustCompleted(true);
        timer = setTimeout(() => {
          setJustCompleted(false);
        }, 1400);
      }
    }
    wasRefreshingRef.current = isRefreshing;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isRefreshing]);

  useEffect(() => {
    if (!enabled) {
      trackingRef.current = false;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
      setIsPulling(false);
      setPullDistance(0);
    }
  }, [enabled]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const resetGesture = () => {
      trackingRef.current = false;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
      setIsPulling(false);
      setPullDistance(0);
    };

    const isAtTop = (): boolean => {
      const winTop = getWindowScrollTop();
      const containerTop = scrollContainerRef?.current ? scrollContainerRef.current.scrollTop : 0;
      return winTop <= 2 && containerTop <= 2;
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (!enabledRef.current || isRefreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (!isAtTop()) return;
      if (!isTargetAllowedForPull(e.target)) return;

      const touch = e.touches[0];
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      trackingRef.current = true;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!trackingRef.current) return;
      if (!enabledRef.current || isRefreshingRef.current || e.touches.length !== 1) {
        resetGesture();
        return;
      }

      const touch = e.touches[0];
      const dx = touch.clientX - startXRef.current;
      const dy = touch.clientY - startYRef.current;

      if (!pullingRef.current) {
        if (!isAtTop()) {
          trackingRef.current = false;
          return;
        }
        if (dy < -6 || Math.abs(dx) > Math.abs(dy) * 1.15) {
          trackingRef.current = false;
          return;
        }
        if (dy > 10 && dy > Math.abs(dx)) {
          pullingRef.current = true;
          setIsPulling(true);
        } else {
          return;
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const rawPull = Math.max(0, dy - 10);
      const damped = Math.min(maxPull, Math.round(rawPull * 0.48));
      if (damped !== pullDistanceRef.current) {
        pullDistanceRef.current = damped;
        setPullDistance(damped);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!trackingRef.current) return;

      const wasPulling = pullingRef.current;
      const finalDistance = pullDistanceRef.current;
      resetGesture();

      if (
        e.type === 'touchend' &&
        wasPulling &&
        finalDistance >= threshold &&
        enabledRef.current &&
        !isRefreshingRef.current &&
        Date.now() - lastTriggerAtRef.current > 1200
      ) {
        lastTriggerAtRef.current = Date.now();
        triggeredByPullRef.current = true;
        setJustCompleted(false);
        void onRefreshRef.current();
      }
    };

    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [maxPull, scrollContainerRef, threshold]);

  return {
    pullDistance,
    isPulling,
    isReadyToRefresh: pullDistance >= threshold,
    justCompleted,
  };
}
