// A rendered frame can span multiple callbacks when the browser is overloaded.
export const measure = async (page, duration = 5000) =>
  page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const canvas = document.querySelector("#map canvas");
        const start = performance.now(),
          before = canvas.renderedFrames;
        let callbacks = 0;
        requestAnimationFrame(function frame() {
          callbacks++;
          const elapsed = performance.now() - start;
          if (elapsed < duration) return requestAnimationFrame(frame);
          const frames = canvas.renderedFrames - before;
          resolve({
            frames,
            callbacks,
            ms: Math.round(elapsed),
            fps: +((1000 * frames) / elapsed).toFixed(2),
            pixels: [canvas.width, canvas.height],
          });
        });
      }),
    duration,
  );
