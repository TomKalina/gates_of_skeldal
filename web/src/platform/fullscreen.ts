export function isFullscreenToggle(e: Pick<KeyboardEvent, 'code' | 'altKey'>): boolean {
  return e.code === 'Enter' && e.altKey;
}

export function installFullscreenToggle(target: Window, root: HTMLElement): void {
  target.addEventListener(
    'keydown',
    (e) => {
      if (!isFullscreenToggle(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void root.requestFullscreen().catch(() => undefined);
    },
    { capture: true },
  );
}
