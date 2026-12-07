(() => {
  const theme = window.noteworthyTheme;
  const preferences = window.noteworthyPreferences;
  let mode = "system";
  try {
    const stored = preferences
      ? preferences.readPreference(localStorage, "noteworthy-theme", "myinkdrop-theme")
      : localStorage.getItem("noteworthy-theme");
    mode = theme.normalizeThemeMode(stored);
  } catch {}
  let resolved = "light";
  try {
    resolved = theme.resolveTheme(mode, window.matchMedia("(prefers-color-scheme: dark)").matches);
  } catch {}
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themeMode = mode;
})();
