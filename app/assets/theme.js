// Synchronous, read-only bootstrap. Keep the light default in sync with loadOptions.
;(() => {
  let dark = false
  try {
    dark = JSON.parse(localStorage.getItem('jpd316:display') ?? '{}')?.dark === true
  } catch { /* unavailable or malformed preference */ }
  document.documentElement.classList.add(dark ? 'dark' : 'light')
})()
