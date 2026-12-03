let activeLocks = 0;
let savedScrollY = 0;
let prevBodyStyle: {
  position: string;
  top: string;
  left: string;
  right: string;
  width: string;
  overflow: string;
  overscrollBehavior: string;
} | null = null;
let prevHtmlOverflow = '';
let prevHtmlOverscroll = '';

export function lockBackgroundScroll(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  if (activeLocks === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const body = document.body;
    const html = document.documentElement;

    prevBodyStyle = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
    };
    prevHtmlOverflow = html.style.overflow;
    prevHtmlOverscroll = html.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
  }

  activeLocks += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);

    if (activeLocks === 0 && typeof document !== 'undefined') {
      const body = document.body;
      const html = document.documentElement;

      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;

      if (prevBodyStyle) {
        body.style.position = prevBodyStyle.position;
        body.style.top = prevBodyStyle.top;
        body.style.left = prevBodyStyle.left;
        body.style.right = prevBodyStyle.right;
        body.style.width = prevBodyStyle.width;
        body.style.overflow = prevBodyStyle.overflow;
        body.style.overscrollBehavior = prevBodyStyle.overscrollBehavior;
      }

      prevBodyStyle = null;
      window.scrollTo(0, savedScrollY);
    }
  };
}
