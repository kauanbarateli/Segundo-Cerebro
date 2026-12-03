import { readFileSync } from "node:fs";
import postcss, { type AtRule, type Rule } from "postcss";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contrastRatio } from "../design-system/validate.mjs";
import tokens from "../design-system/tokens/tokens.json";
import { SHELL_CONTRACT_META, titlebarInset } from "../src/lib/theme";

const source = (path: string) => readFileSync(path, "utf8");
const [globalRules, macRules, ...extra] = source("src/app/globals.css").split("/* ===== Modo Mac");
const sheet = postcss.parse(`/* ===== Modo Mac${macRules}`);
const scoped = /^(?:html\[data-shell="macos"\]|:where\(html\[data-shell="macos"\])/;

function insideKeyframes(rule: Rule) {
  for (let parent = rule.parent; parent && parent.type !== "root"; parent = parent.parent) {
    if (parent.type === "atrule" && (parent as AtRule).name === "keyframes") return true;
  }
  return false;
}

afterEach(() => vi.unstubAllGlobals());

describe("Modo Mac: contrato de apresentação v1", () => {
  it("anuncia a versão 1 no layout raiz e no limite global de erro", () => {
    expect(SHELL_CONTRACT_META).toEqual({ name: "sc-shell-contract", content: "1" });
    for (const path of ["src/app/layout.tsx", "src/app/global-error.tsx"]) {
      expect(source(path), path).toContain("<meta {...SHELL_CONTRACT_META} />");
    }
  });

  it("mantém todo o Modo Mac num único bloco ao fim de globals.css", () => {
    expect(extra).toEqual([]);
    expect(macRules).toBeTruthy();
    expect(globalRules).not.toContain("data-shell");
  });

  it("não aplica nenhuma regra sem a marca data-shell=\"macos\"", () => {
    const selectors: string[] = [];
    sheet.walkRules((rule) => { if (!insideKeyframes(rule)) selectors.push(...rule.selectors); });
    expect(selectors.length).toBeGreaterThan(30);
    expect(selectors.filter((selector) => !scoped.test(selector.trim()))).toEqual([]);
  });

  it("não declara nada fora de uma regra e só acrescenta o quadro-chave da faixa", () => {
    const atRules: string[] = [];
    sheet.walkAtRules((rule) => { atRules.push(rule.name === "keyframes" ? `keyframes ${rule.params}` : rule.name); });
    expect(new Set(atRules)).toEqual(new Set(["media", "supports", "keyframes shell-titlebar-edge"]));
    expect(sheet.nodes.filter((node) => node.type === "decl")).toEqual([]);
  });

  it("devolve 0 no navegador comum e a altura informada no Modo Mac", () => {
    let shell: string | null = null;
    let padding = "auto";
    const computed = vi.fn(() => ({ scrollPaddingTop: padding }));
    vi.stubGlobal("document", { documentElement: { getAttribute: () => shell } });
    vi.stubGlobal("getComputedStyle", computed);
    expect(titlebarInset()).toBe(0);
    expect(computed).not.toHaveBeenCalled();
    shell = "macos";
    expect(titlebarInset()).toBe(0);
    padding = "52px";
    expect(titlebarInset()).toBe(52);
    padding = "65px";
    expect(titlebarInset()).toBe(65);
  });
});

/** Cor resultante do fundo geral do app: tinta do tema (--canvas) com opacidade
 * `floor` sobre um papel de parede arbitrário. Preto e branco limitam qualquer um. */
function over(canvas: string, floor: number, wallpaper: "#000000" | "#ffffff") {
  const channel = (color: string, index: number) => Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);
  return "#" + [0, 1, 2].map((index) => Math.round(channel(canvas, index) * floor + channel(wallpaper, index) * (1 - floor)).toString(16).padStart(2, "0")).join("");
}
const worst = (theme: "light" | "dark", ink: "ink" | "ink-muted" | "ink-subtle", floor: number) =>
  Math.min(...(["#000000", "#ffffff"] as const).map((wallpaper) => contrastRatio(tokens.color[theme][ink], over(tokens.color[theme].canvas, floor, wallpaper))));
const minimumFloor = (theme: "light" | "dark", ink: "ink" | "ink-muted" | "ink-subtle", target: number) => {
  for (let percent = 0; percent <= 100; percent += 1) if (worst(theme, ink, percent / 100) >= target) return percent;
  return null;
};

describe("Modo Mac: piso de opacidade que o app precisa garantir", () => {
  it("mede o menor piso (em %) com que cada tinta ainda cumpre 4,5:1", () => {
    // Valores publicados em docs/implementation/modo-mac-contrato-v1.md.
    expect({
      light: { ink: minimumFloor("light", "ink", 4.5), muted: minimumFloor("light", "ink-muted", 4.5), subtle: minimumFloor("light", "ink-subtle", 4.5) },
      dark: { ink: minimumFloor("dark", "ink", 4.5), muted: minimumFloor("dark", "ink-muted", 4.5), subtle: minimumFloor("dark", "ink-subtle", 4.5) },
    }).toMatchInlineSnapshot(`
      {
        "dark": {
          "ink": 60,
          "muted": 78,
          "subtle": 83,
        },
        "light": {
          "ink": 52,
          "muted": 88,
          "subtle": 90,
        },
      }
    `);
  });
});
