// Ticks for "a frame every N seconds" from screen capture. Timers in a worker
// keep their pace while the page is in a background tab (the user is watching
// the shared tab), where the page's own timers are slowed down.
let timer: ReturnType<typeof setInterval> | undefined;
self.onmessage = (e: MessageEvent<{ start?: number; stop?: true }>) => {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  if (e.data.start) timer = setInterval(() => self.postMessage('tick'), e.data.start);
};
