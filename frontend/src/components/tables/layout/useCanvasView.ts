import { useCallback, useEffect, useState, type RefObject } from 'react';

/** Zoom (buttons and mouse wheel) and pan offset of the floor canvas. */
export function useCanvasView(canvasRef: RefObject<HTMLDivElement | null>) {
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });

  const zoomIn = () => setZoom((prev) => Math.min(prev + 0.1, 3));
  const zoomOut = () => setZoom((prev) => Math.max(prev - 0.1, 0.3));
  const reset = () => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom((prev) => Math.max(0.3, Math.min(3, prev + delta)));
  }, []);

  // A non-passive listener is needed so the page does not scroll while zooming.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      if (canvas) canvas.removeEventListener('wheel', handleWheel);
    };
  }, [canvasRef, handleWheel]);

  return { zoom, panOffset, setPanOffset, zoomIn, zoomOut, reset };
}
