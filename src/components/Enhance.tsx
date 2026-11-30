"use client";
import { useEffect } from "react";
import { readEnv, shouldUseWebGL } from "../lib/capability";

/** Progressive enhancement. Renders nothing; the page is complete without it. */
export default function Enhance() {
  useEffect(() => {
    const env = readEnv();
    const cleanups: Array<() => void> = [];
    const start = () => {
      if (env.reducedMotion) return;
      document.documentElement.classList.add("js-enhanced");
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
      document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
      cleanups.push(() => io.disconnect());
      if (!env.saveData) {
        Promise.all([import("lenis"), import("gsap"), import("gsap/ScrollTrigger")]).then(([{ default: Lenis }, { gsap }, { ScrollTrigger }]) => {
          gsap.registerPlugin(ScrollTrigger);
          const lenis = new Lenis();
          lenis.on("scroll", ScrollTrigger.update);
          const tick = (t: number) => lenis.raf(t * 1000);
          gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
          const ring = document.querySelector<SVGCircleElement>("#goal-ring-fill");
          if (ring) gsap.fromTo(ring, { strokeDashoffset: 283 }, { strokeDashoffset: 283 * 0.22, ease: "none", scrollTrigger: { trigger: "#goal", start: "top 80%", end: "bottom 40%", scrub: true } });
          cleanups.push(() => { gsap.ticker.remove(tick); lenis.destroy(); });
        });
      }
      if (shouldUseWebGL(env)) {
        const host = document.getElementById("hero-gl");
        if (host) import("./HeroShader").then(({ mountHero }) => cleanups.push(mountHero(host)));
      }
    };
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(start, { timeout: 1500 }); else setTimeout(start, 200);
    return () => cleanups.forEach((c) => c());
  }, []);
  return null;
}
