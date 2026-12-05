"use client";

import { useThree, type RootState } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";

type Frameloop = RootState["frameloop"];

/**
 * Compiles the scene's shaders before the first frame, without blocking the page.
 *
 * Normally three.js compiles every material's shader program during the first render,
 * and the main thread waits for each one in turn: hundreds of milliseconds of frozen
 * page on a laptop, seconds on a phone. Here the render loop is paused, all programs are
 * sent to the GPU at once with `compileAsync` (which polls KHR_parallel_shader_compile
 * where the browser has it, so the page keeps responding), and the loop resumes when they
 * are ready. Place it last inside the <Canvas>, so the scene's objects are already mounted.
 *
 * `frameloop`: pass the Canvas's own frameloop prop when it can change, so the loop
 * resumes in the mode the Canvas wants now (for example "never" once scrolled away).
 */
export function ShaderWarmup({ frameloop }: { frameloop?: Frameloop }) {
  const get = useThree((s) => s.get);
  const want = useRef(frameloop);
  useEffect(() => {
    want.current = frameloop;
  }, [frameloop]);

  useLayoutEffect(() => {
    const { gl, scene, camera, setFrameloop, invalidate, frameloop: initial } = get();
    let alive = true;
    setFrameloop("never");
    const resume = () => {
      if (!alive) return;
      alive = false;
      setFrameloop(want.current ?? initial);
      invalidate(); // a "demand" canvas needs one frame to show anything
    };
    gl.compileAsync(scene, camera).then(resume, resume);
    // never hold the scene back for long, whatever happens to the promise
    const id = setTimeout(resume, 4000);
    return () => {
      clearTimeout(id);
      resume();
    };
  }, [get]);

  return null;
}
