/**
 * Browser preference, separate from domain rules and account preferences (T-027).
 * Adapted from novo-segundo-cerebro@151b2db, src/components/theme/tema-init.ts.
 * Keep this module free of `use client`: the server layout needs the script's
 * literal value, not a React client reference. Its stable bytes can be hashed
 * directly for the blocking Content Security Policy planned in T-014.
 */
export const THEME_STORAGE_KEY = "segundo-cerebro-theme";
export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

/**
 * Synchronous head script. No interpolation or request-specific values.
 * The preceding stylesheet supplies --canvas from the generated JSON tokens.
 * Reading it after resolving data-theme also colors the browser chrome correctly.
 * It also paints the sidebar presentation state (layout Codex) before React:
 * a saved browser choice wins; otherwise the sidebar starts collapsed up to 1050px.
 * Finally it paints the desktop navigation preference (doc21): only the literal
 * "dock" selects the dock; anything else, or blocked storage, keeps the sidebar.
 * CSS applies the dock only on eligible desktops, never on phones or touch-only.
 */
export const THEME_INIT_SCRIPT = `(function(){var r=document.documentElement;var p=r.getAttribute('data-account-theme');if(p!=='light'&&p!=='dark'&&p!=='system'){try{p=localStorage.getItem('segundo-cerebro-theme');}catch(e){}}var t=p==='light'||p==='dark'?p:window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';r.setAttribute('data-theme',t);r.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');var c=getComputedStyle(r).getPropertyValue('--canvas').trim();if(m&&c)m.setAttribute('content',c);var s=null;try{s=localStorage.getItem('segundo-cerebro-sidebar');}catch(e){}r.setAttribute('data-sidebar',s==='collapsed'||s==='expanded'?s:window.matchMedia('(max-width: 1050px)').matches?'collapsed':'expanded');var d=null;try{d=localStorage.getItem('segundo-cerebro-desktop-navigation-v1');}catch(e){}r.setAttribute('data-desktop-navigation',d==='dock'?'dock':'sidebar');})();`;

export function parseThemePreference(value: string | null): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function readThemePreference(): ThemePreference {
  const account = document.documentElement.getAttribute("data-account-theme");
  if (account === "light" || account === "dark" || account === "system") return account;
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function saveThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // The current tab still honors the choice when persistence is unavailable.
  }
}

export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = preference === "system"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    : preference;
  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.style.colorScheme = resolved;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const canvas = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim();
  if (themeColor && canvas) themeColor.setAttribute("content", canvas);
  return resolved;
}

/**
 * Contrato de apresentação v1 (Modo Mac): ADR-0003 do repositório do app para Mac;
 * lado web descrito em docs/implementation/modo-mac-contrato-v1.md.
 * O app escreve as marcas em <html>; o site só anuncia a versão que entende.
 */
export const SHELL_CONTRACT_META = { name: "sc-shell-contract", content: "1" } as const;

/**
 * Altura, em px, coberta pela faixa de título do app; 0 no navegador comum.
 * Para cálculos de rolagem e posicionamento que `scroll-padding` não alcança.
 */
export function titlebarInset(): number {
  const root = document.documentElement;
  if (root.getAttribute("data-shell") !== "macos") return 0;
  return Number.parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
}
