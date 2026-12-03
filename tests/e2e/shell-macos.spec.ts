/** Modo Mac (Contrato de apresentação v1): as marcas que o Aplicativo para Mac
 * escreve em <html> são simuladas por addInitScript, antes da primeira pintura.
 * Chromium em modo demo; não certifica o WKWebView nem o material do app. */
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { attachOnboardingApi, onboardingOrigin, onboardingOwner } from "./helpers/onboarding-workspace-api";
import { buildOnboardingWorkspaceBrowser } from "./helpers/onboarding-workspace-browser";
import { chooseTheme } from "./helpers/theme";

const BAND = 52;
/** INFERIDO (ADR-0003): área aproximada dos botões de janela do macOS. */
const WINDOW_BUTTONS = 80;
const DOCK_KEY = "segundo-cerebro-desktop-navigation-v1";
const WORKSPACE = ["/", "/capturar", "/tarefas", "/tarefas?view=kanban", "/calendario", "/financeiro", "/conhecimento", "/projetos", "/habitos", "/cofre", "/configuracoes", "/integracoes", "/ajuda"];
const STANDALONE = ["/entrar", "/cadastro", "/sair", "/offline", "/privacidade", "/termos-de-servico", "/conheca", "/nao-existe-aqui"];
const SIZES = [[900, 600], [1280, 800], [1600, 900]] as const;
const THEMES = ["light", "dark"] as const;

test.use({ serviceWorkers: "block", contextOptions: { reducedMotion: "reduce" } });

type Marks = { shell?: boolean; glass?: "on" | "off"; height?: number };
async function mark(page: Page, { shell = true, glass = "on", height = BAND }: Marks = {}) {
  await page.addInitScript((marks) => {
    const apply = () => {
      const root = document.documentElement;
      if (!root) return false;
      if (marks.shell) root.setAttribute("data-shell", "macos");
      root.setAttribute("data-shell-glass", marks.glass);
      root.style.setProperty("--shell-titlebar-height", `${marks.height}px`);
      return true;
    };
    if (!apply()) new MutationObserver((_, observer) => { if (apply()) observer.disconnect(); }).observe(document, { childList: true });
  }, { shell, glass, height });
}

async function open(page: Page, route: string) {
  await page.goto(route, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
}

/** Em repouso: nenhum texto ou controle visível começa dentro da faixa. */
function intrusions(page: Page, band = BAND) {
  return page.evaluate((height) => {
    const interactive = "a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex='-1']), [role='button'], [contenteditable='true']";
    const shown = (element: Element) => element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const inBand = (box: DOMRect) => box.width > 1 && box.height > 1 && box.bottom > 0 && box.right > 0 && box.left < innerWidth && box.top < height - 0.5;
    const found: string[] = [];
    const report = (element: Element, box: DOMRect) => found.push(`${element.tagName}.${element.getAttribute("class") ?? ""} "${element.textContent?.trim().slice(0, 30)}" top=${Math.round(box.top)}`);
    for (const element of document.querySelectorAll(interactive)) {
      const box = element.getBoundingClientRect();
      if (shown(element) && inBand(box)) report(element, box);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.textContent?.trim() || !parent || parent.closest("script, style") || !shown(parent) || parent.getBoundingClientRect().width <= 1) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (inBand(box)) report(parent, box);
    }
    return found;
  }, band);
}

/** Em qualquer posição de rolagem: o ponteiro nunca alcança um controle na faixa
 * (inclui a zona dos botões de janela). */
function reachable(page: Page, band = BAND) {
  return page.evaluate(({ height, buttons }) => {
    const found = new Set<string>();
    const xs = [2, 14, 28, 42, 56, 70, buttons - 1];
    for (let x = buttons + 20; x < innerWidth - 2; x += 24) xs.push(x);
    for (const x of xs) for (const y of [2, 14, 26, 38, height - 2]) {
      const control = document.elementFromPoint(x, y)?.closest("a[href], button, input, select, textarea, summary, [role='button'], [contenteditable='true']");
      if (control) found.add(`${x},${y} ${control.tagName}.${control.getAttribute("class") ?? ""}`);
    }
    return [...found];
  }, { height: band, buttons: WINDOW_BUTTONS });
}

/** Com Vidro: texto sem superfície opaca própria usa somente a tinta principal. */
function weakTextOnGlass(page: Page) {
  return page.evaluate(() => {
    const ink = getComputedStyle(document.body).color;
    const alpha = (color: string) => {
      if (color === "transparent") return 0;
      const parts = color.slice(color.indexOf("(") + 1, -1).split(/[\s,/]+/).filter(Boolean);
      return color.startsWith("color(") ? (parts.length === 5 ? Number(parts[4]) : 1) : parts.length === 4 ? Number(parts[3]) : 1;
    };
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!node.textContent?.trim() || !parent || parent.closest("script, style, :disabled, [aria-disabled='true']")) continue;
      if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || parent.getBoundingClientRect().width < 2) continue;
      const color = getComputedStyle(parent).color;
      if (color === ink) continue;
      let solid = false;
      for (let element: Element | null = parent; element && element !== document.body; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (alpha(style.backgroundColor) >= 0.9 || style.backgroundImage !== "none") { solid = true; break; }
      }
      if (!solid) found.push(`${parent.tagName}.${parent.getAttribute("class") ?? ""} ${color} "${node.textContent.trim().slice(0, 30)}"`);
    }
    return found;
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const backgroundOf = (page: Page, selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).backgroundColor);
const TRANSPARENT = "rgba(0, 0, 0, 0)";

/** Alfa real do pixel, sem o branco padrão do navegador: prova o que o app veria. */
async function pixelAlpha(page: Page, x: number, y: number) {
  const image = await page.screenshot({ omitBackground: true, clip: { x, y, width: 1, height: 1 }, caret: "hide" });
  const { data } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[3];
}

async function topOf(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box, selector).not.toBeNull();
  return box!.y;
}

test("publica a versão 1 do contrato em todas as rotas, com ou sem o app", async ({ request }) => {
  for (const route of [...WORKSPACE, ...STANDALONE, "/design-system", "/recuperar-senha"]) {
    const response = await request.get(route);
    const html = await response.text();
    expect(html.match(/<meta name="sc-shell-contract" content="1"\/?>/g) ?? [], `${route} (${response.status()})`).toHaveLength(1);
  }
});

test("o limite global de erro também publica o contrato e deixa a faixa livre", async ({ page }) => {
  // Em modo demo o servidor recusa /onboarding e o navegador mostra o limite global,
  // que substitui o layout raiz. O app lê o marcador no DOM ao fim da navegação.
  await page.setViewportSize({ width: 900, height: 600 });
  await mark(page);
  await page.goto("/onboarding", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Não foi possível carregar o Segundo Cérebro" })).toBeVisible();
  await expect(page.locator("meta[name='sc-shell-contract']")).toHaveAttribute("content", "1");
  expect(await intrusions(page)).toEqual([]);
  expect(await reachable(page)).toEqual([]);
});

for (const theme of THEMES) for (const [width, height] of SIZES) {
  test(`faixa livre, sem rolagem lateral e texto legível sobre o Vidro: ${theme} ${width}×${height}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width, height });
    await mark(page);
    for (const route of [...WORKSPACE, ...STANDALONE]) {
      await open(page, route);
      await expect(page.locator("html"), route).toHaveAttribute("data-theme", theme);
      await expect(page.locator("html"), route).toHaveAttribute("data-shell", "macos");
      expect(await intrusions(page), `${route}: conteúdo na faixa`).toEqual([]);
      expect(await reachable(page), `${route}: controle na faixa`).toEqual([]);
      expect(await overflow(page), `${route}: rolagem lateral`).toBeLessThanOrEqual(0);
      expect(await backgroundOf(page, "html"), route).toBe(TRANSPARENT);
      expect(await backgroundOf(page, "body"), route).toBe(TRANSPARENT);
      if (await page.locator(".workspace-shell").count()) expect(await backgroundOf(page, ".shell-sidebar"), route).toBe(TRANSPARENT);
      expect(await weakTextOnGlass(page), `${route}: tinta fraca sobre o Vidro`).toEqual([]);
      for (const position of [120, 600, 100_000]) {
        await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), position);
        expect(await reachable(page), `${route}: controle sob a faixa ao rolar ${position}`).toEqual([]);
      }
    }
  });
}

for (const theme of THEMES) {
  test(`Vidro: fundo transparente, faixa sólida ao rolar e superfícies opacas: ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 1280, height: 600 });
    await mark(page);
    await open(page, "/configuracoes");
    expect(await pixelAlpha(page, 1270, 10), "faixa em repouso").toBe(0);
    expect(await pixelAlpha(page, 4, 300), "menu lateral").toBe(0);
    for (const selector of [".settings-panel", ".shell-sidebar-search", ".shell-capture"]) {
      expect(await backgroundOf(page, selector), selector).not.toBe(TRANSPARENT);
    }
    await page.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
    await expect.poll(() => pixelAlpha(page, 1270, 10), { message: "faixa com conteúdo por baixo" }).toBe(255);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

    // O app atualiza o Vidro em tempo real por evaluateJavaScript.
    await page.evaluate(() => document.documentElement.setAttribute("data-shell-glass", "off"));
    await expect.poll(() => pixelAlpha(page, 4, 300)).toBe(255);
    expect(await pixelAlpha(page, 1270, 10)).toBe(255);
    expect(await backgroundOf(page, "body")).not.toBe(TRANSPARENT);
    await page.evaluate(() => document.documentElement.setAttribute("data-shell-glass", "on"));
    await expect.poll(() => pixelAlpha(page, 4, 300)).toBe(0);

    for (const route of ["/entrar", "/privacidade"]) {
      await open(page, route);
      expect(await pixelAlpha(page, 4, 10), `${route}: faixa`).toBe(0);
    }
  });

  test(`Vidro desligado: mesmas cores do navegador comum: ${theme}`, async ({ browser }) => {
    const colors = async (marked: boolean) => {
      const context = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });
      try {
        const page = await context.newPage();
        if (marked) await mark(page, { glass: "off" });
        await page.clock.setFixedTime(new Date("2026-12-02T15:00:00Z"));
        const result: string[][] = [];
        for (const route of ["/", "/tarefas", "/entrar"]) {
          await open(page, route);
          result.push(await page.evaluate(() => [...document.querySelectorAll("html, body, body *")].filter((element) => !element.closest("script, style, next-route-announcer")).map((element) => {
            const style = getComputedStyle(element);
            return `${element.tagName}.${element.getAttribute("class") ?? ""} ${style.color} ${style.backgroundColor}`;
          })));
        }
        return result;
      } finally { await context.close(); }
    };
    expect(await colors(true)).toEqual(await colors(false));
  });
}

test("sem data-shell nada muda, mesmo com os demais sinais presentes", async ({ browser }) => {
  test.setTimeout(120_000);
  const dump = async (stray: boolean) => {
    const context = await browser.newContext({ viewport: { width: 900, height: 600 }, serviceWorkers: "block", reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      if (stray) await mark(page, { shell: false });
      await page.clock.setFixedTime(new Date("2026-12-02T15:00:00Z"));
      const result: string[][] = [];
      for (const route of ["/", "/capturar", "/entrar", "/conheca", "/offline"]) {
        await open(page, route);
        await expect(page.locator("html")).not.toHaveAttribute("data-shell", /.*/);
        result.push(await page.evaluate(() => {
          const keys = ["display", "position", "top", "padding", "margin", "min-height", "color", "background-color", "z-index"];
          const elements = [...document.querySelectorAll("html, body, body *")].filter((element) => !element.closest("script, style, next-route-announcer")).map((element) => {
            const style = getComputedStyle(element), box = element.getBoundingClientRect();
            return `${element.tagName}.${element.getAttribute("class") ?? ""} ${keys.map((key) => style.getPropertyValue(key)).join("|")} @${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.width)}x${Math.round(box.height)}`;
          });
          const workspace = document.querySelector(".shell-workspace");
          return [...elements, getComputedStyle(document.body, "::before").content, workspace ? getComputedStyle(workspace, "::before").content : "none", getComputedStyle(document.documentElement).scrollPaddingTop];
        }));
      }
      return result;
    } finally { await context.close(); }
  };
  const plain = await dump(false);
  for (const route of plain) expect(route.slice(-3)).toEqual(["none", "none", "auto"]);
  expect(await dump(true)).toEqual(plain);
});

test.describe("hidratação", () => {
  // Com o service worker bloqueado o registro do PWA falha mesmo sem as marcas.
  test.use({ serviceWorkers: "allow" });

  test("marcas sobrevivem à hidratação, à troca de tema, à navegação e ao recolher o menu", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await mark(page);
    await open(page, "/");
    const html = page.locator("html");
    const marked = async (step: string) => {
      await expect(html, step).toHaveAttribute("data-shell", "macos");
      await expect(html, step).toHaveAttribute("data-shell-glass", "on");
      expect(await html.evaluate((root) => root.style.getPropertyValue("--shell-titlebar-height")), step).toBe("52px");
      expect(await html.evaluate((root) => getComputedStyle(root).scrollPaddingTop), step).toBe("52px");
    };
    await marked("hidratação");
    await chooseTheme(page, "dark");
    await marked("tema escuro");
    expect(await html.evaluate((root) => root.style.colorScheme)).toBe("dark");
    await page.locator(".shell-sidebar").getByRole("link", { name: "Tarefas", exact: true }).click();
    await expect(page).toHaveURL(/\/tarefas$/);
    await marked("navegação no cliente");
    await page.getByRole("button", { name: "Recolher navegação" }).click();
    await expect.poll(async () => (await page.locator(".shell-sidebar").boundingBox())!.width).toBe(96);
    await marked("menu recolhido");
    expect(await intrusions(page)).toEqual([]);
    // O trilho recolhido contém os botões de janela.
    expect((await page.locator(".shell-sidebar").boundingBox())!.width).toBeGreaterThan(WINDOW_BUTTONS);
    await page.reload({ waitUntil: "networkidle" });
    await marked("recarga");
    expect(errors).toEqual([]);
  });

  test("tema da conta (data-account-theme) convive com as marcas", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    // Simula a preferência de uma conta conectada no HTML do servidor.
    await page.route((url) => url.pathname === "/configuracoes", async (route) => {
      const response = await route.fetch();
      if (!response.headers()["content-type"]?.startsWith("text/html")) { await route.fulfill({ response }); return; }
      await route.fulfill({ response, body: (await response.text()).replace("<html lang=\"pt-BR\"", "<html lang=\"pt-BR\" data-account-theme=\"dark\"") });
    });
    await page.emulateMedia({ colorScheme: "light" });
    await mark(page);
    await open(page, "/configuracoes");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-account-theme", "dark");
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(html).toHaveAttribute("data-shell", "macos");
    await expect(html).toHaveAttribute("data-shell-glass", "on");
    expect(await intrusions(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test("atalho de pular, diálogos, gaveta e folha ficam abaixo da faixa", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await mark(page);
  await open(page, "/");
  const skip = page.locator(".skip-link");
  // focus() em vez de Tab: o WebKit não alcança links com Tab sem a preferência do sistema.
  await skip.focus();
  await expect(skip).toBeFocused();
  await expect.poll(async () => (await skip.boundingBox())!.y).toBeGreaterThanOrEqual(BAND);

  const inside = async (label: string) => {
    const dialog = page.locator("dialog[open]");
    await expect(dialog, label).toBeVisible();
    await expect.poll(async () => (await dialog.boundingBox())!.y, { message: label }).toBeGreaterThanOrEqual(BAND);
    const box = (await dialog.boundingBox())!;
    expect(box.y + box.height, label).toBeLessThanOrEqual(page.viewportSize()!.height + 0.5);
    expect(await dialog.evaluate((element) => getComputedStyle(element).backgroundColor), label).not.toBe(TRANSPARENT);
    await page.keyboard.press("Escape");
    await expect(dialog, label).toBeHidden();
  };
  await page.getByRole("button", { name: "Capturar", exact: true }).click();
  await inside("captura rápida");
  await page.getByRole("button", { name: "Buscar informações" }).filter({ visible: true }).first().click();
  await inside("busca");

  for (const [width, height] of [[900, 600], [600, 700]] as const) {
    await page.setViewportSize({ width, height });
    await open(page, "/design-system");
    for (const name of ["Abrir drawer", "Abrir painel inferior"]) {
      await page.getByRole("button", { name }).click();
      await inside(`${name} ${width}`);
    }
  }
});

test("janela ampliada cai no menu modal sem controles sob a faixa", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 600 });
  await mark(page);
  await open(page, "/");
  expect(await intrusions(page)).toEqual([]);
  expect(await reachable(page)).toEqual([]);
  await page.getByRole("button", { name: "Abrir navegação" }).click();
  await expect(page.getByRole("button", { name: "Fechar navegação" })).toBeVisible();
  await expect.poll(() => topOf(page, ".shell-sidebar-close")).toBeGreaterThanOrEqual(BAND);
  await expect.poll(() => reachable(page)).toEqual([]);
});

test("dock interna: conta descontada da faixa", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "dock"), DOCK_KEY);
  await page.setViewportSize({ width: 1051, height: 600 });
  await mark(page);
  await open(page, "/cofre");
  await expect(page.locator("nav.desktop-dock")).toBeVisible();
  expect(await intrusions(page)).toEqual([]);
  expect(await reachable(page)).toEqual([]);
  // Na demonstração todas as áreas cabem na dock; "Mais áreas" não é exercitado aqui.
  await page.getByRole("button", { name: /perfil de demonstração/ }).filter({ visible: true }).first().click();
  const profile = page.locator("#shell-profile");
  await expect(profile).toBeVisible();
  expect((await profile.boundingBox())!.y).toBeGreaterThanOrEqual(BAND);
});

test("a faixa acompanha a altura informada pelo app", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mark(page, { height: 65, glass: "off" });
  for (const route of ["/", "/entrar", "/privacidade"]) {
    await open(page, route);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop), route).toBe("65px");
    expect(await intrusions(page, 65), route).toEqual([]);
    expect(await reachable(page, 65), route).toEqual([]);
  }
});

test.describe("onboarding", () => {
  let bundle = "", styles = "";
  test.beforeAll(async () => {
    const built = await buildOnboardingWorkspaceBrowser();
    bundle = built.code;
    styles = built.css;
  });
  for (const theme of THEMES) {
    test(`respeita a faixa e o Vidro: ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 900, height: 600 });
      await mark(page);
      const { trace } = await attachOnboardingApi(page, theme);
      await page.goto(onboardingOrigin + "/onboarding");
      await page.addStyleTag({ content: styles });
      await page.addScriptTag({ content: bundle });
      await page.evaluate((actor) => (globalThis as unknown as { __startOnboarding(ownerId: string): void }).__startOnboarding(actor), onboardingOwner);
      for (const step of ["Sua vida, com mais clareza.", "Como podemos chamar você?"]) {
        await expect(page.getByRole("heading", { level: 1, name: step, exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator("html")).toHaveAttribute("data-account-theme", theme);
        await expect.poll(() => intrusions(page), { message: step }).toEqual([]);
        expect(await reachable(page), step).toEqual([]);
        expect(await backgroundOf(page, ".onboarding"), step).toBe(TRANSPARENT);
        await expect.poll(() => weakTextOnGlass(page), { message: step }).toEqual([]);
        if (step === "Sua vida, com mais clareza.") await page.getByRole("button", { name: "Começar", exact: true }).click();
      }
      expect(trace.errors).toEqual([]);
      expect(trace.unexpected).toEqual([]);
    });
  }
});

test("registra capturas com e sem as marcas, em claro e escuro", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const variants = [["sem-marcas", null], ["mac-vidro-desligado", "off"], ["mac-vidro-ligado", "on"]] as const;
  for (const theme of THEMES) for (const [variant, glass] of variants) {
    const context = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      if (glass) await mark(page, { glass });
      for (const route of ["/", "/tarefas", "/entrar"]) {
        await open(page, route);
        const name = `${theme}-${route === "/" ? "inicio" : route.slice(1)}-${variant}.png`;
        // Com Vidro o PNG preserva a transparência: o material pertence ao app.
        await page.screenshot({ path: info.outputPath(name), omitBackground: glass === "on", animations: "disabled", caret: "hide" });
      }
    } finally { await context.close(); }
  }
});
