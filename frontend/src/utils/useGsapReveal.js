import { useEffect } from 'react';
import gsap from 'gsap';

/**
 * Subtle, human-crafted GSAP page & card reveal animation.
 * Respects prefers-reduced-motion and clears transform props after completion.
 */
export function useGsapReveal(containerRef, triggerKey) {
  useEffect(() => {
    const el = containerRef?.current;
    if (!el) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.32, ease: 'power2.out', clearProps: 'transform,opacity' }
      );

      const children = el.querySelectorAll(':scope > div > *, :scope > *');
      if (children.length > 1 && children.length <= 16) {
        gsap.fromTo(
          children,
          { opacity: 0, y: 8 },
          {
            opacity: 1,
            y: 0,
            duration: 0.28,
            stagger: 0.035,
            ease: 'power2.out',
            clearProps: 'transform,opacity'
          }
        );
      }
    }, el);

    return () => ctx.revert();
  }, [containerRef, triggerKey]);
}
