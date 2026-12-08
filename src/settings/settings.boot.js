(() => {
  const settings = window.noteworthySettings;
  if (!settings) {
    return;
  }

  try {
    const resolved = settings.readSettings(localStorage, {
      systemReducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    settings.applySettings(document, resolved);
  } catch {}
})();
