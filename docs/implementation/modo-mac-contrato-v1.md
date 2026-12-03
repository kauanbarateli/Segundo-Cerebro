# Modo Mac — lado web do Contrato de apresentação v1

Ticket T02 do Aplicativo para Mac. A decisão e o contrato são do `docs/adr/0003-contrato-de-apresentacao-unidirecional.md` no repositório do app (`kauanbarateli/Segundo_cerebro_app_mac`); este arquivo só registra como o site o cumpre. O acordo é unidirecional: não há ponte, comando, dado pessoal, mudança de servidor, Auth, banco ou migration.

## Contrato

| Lado | Sinal | Valores |
| --- | --- | --- |
| App → página | `data-shell` em `<html>`, injetado em `documentStart` | `macos` |
| App → página | `data-shell-glass` em `<html>`, no início e a cada mudança nos Ajustes | `on`, `off` |
| App → página | `--shell-titlebar-height` no `style` de `<html>` | px; padrão `52px` |
| Página → app | `<meta name="sc-shell-contract" content="1">` em todas as rotas | versão suportada |

Sem `data-shell="macos"`, nenhuma regra nova se aplica. `data-shell-glass` ou a variável sozinhos não mudam nada.

## Onde está

- [`src/lib/theme.ts`](../../src/lib/theme.ts): marcador publicado (`SHELL_CONTRACT_META`) e `titlebarInset()` (0 no navegador).
- [`src/app/globals.css`](../../src/app/globals.css): toda a apresentação, no bloco "Modo Mac" ao fim do arquivo. Todo seletor dele parte de `html[data-shell="macos"]`; um teste garante isso.
- Não há módulo novo em `src/`: os inventários de fontes das verificações locais fixam a lista de arquivos alcançados por imports, e o Modo Mac não precisa alterá-los.
- `src/app/layout.tsx` e `src/app/global-error.tsx`: meta. O limite global de erro substitui o layout raiz, então repete o marcador. O script de tema não mudou (o hash da CSP é o mesmo).
- Capturar, Tarefas e o seletor de período do Financeiro calculam rolagem ou posição em JavaScript; passam a descontar `titlebarInset()`.

## Composição escolhida

Menu lateral de altura total atrás dos botões de janela; a coluna de conteúdo começa abaixo da faixa. É a composição das janelas com barra lateral no macOS 26+: os botões pertencem ao menu, que ganha continuidade do topo à base, e o conteúdo mantém uma borda superior clara. A alternativa (faixa de ponta a ponta sobre o workspace) criaria uma terceira zona horizontal e gastaria altura também no menu, sem ganho.

- Telas sem menu (entrada, cadastro, saída, offline, páginas legais, apresentação, onboarding, 404): faixa fixa de ponta a ponta; o conteúdo começa abaixo.
- A faixa não tem conteúdo nem controle. Com conteúdo passando por baixo ela é sólida (`--canvas`); com Vidro, fica transparente só em repouso. Sem suporte a linha do tempo de rolagem, permanece sólida. É estado ligado à posição, não movimento, e vale também com movimento reduzido.
- Menu recolhido: 96 px, para conter os botões (≈80 px).
- Janelas até 900 px de altura apertam marca, busca, utilidades e conta: a lista de módulos fica com pelo menos o mesmo espaço do navegador nas alturas medidas (600, 700, 800 e 900).
- Até 600 px de largura (janela estreita ou ampliada), o menu modal reserva a faixa com uma borda transparente.
- Diálogos, gavetas e folhas começam abaixo da faixa; atalhos de pular, dock interna, "Mais áreas", conta e a dica fixa de Capturar descontam a mesma altura. `scroll-padding-top` impede que foco e âncoras parem atrás dela.

## Vidro

Com `data-shell-glass="on"`, ficam transparentes `html`, `body`, o menu lateral (≥601 px), o fundo do onboarding e o da apresentação. Cartões, editores, formulários, diálogos, menus, toasts e a linha do tempo do Calendário continuam sólidos. A dock usa `--glass-fallback`, sem desfoque.

O DS 2.1 só valida a tinta principal sobre fundo arbitrário. Por isso o texto que fica direto no fundo passa a usar `--ink`; cada superfície sólida recupera `--ink-muted` e `--ink-subtle`. Uma superfície esquecida na lista deixa o texto mais forte, nunca ilegível. Erros de campo e avisos sem superfície ganham `--surface`.

## Valores

Nenhuma cor nova. Aliases locais ao Modo Mac:

| Valor | Origem |
| --- | --- |
| `--shell-titlebar: var(--shell-titlebar-height, 52px)` | INFERIDO (ADR-0003) |
| Botões de janela ≈ 80 px | INFERIDO (ADR-0003 / ticket) |
| `--layout-sidebar-collapsed: 96px` | RECOMENDADO |
| `--layout-topbar: var(--target) + var(--space-3)` (56 px; no navegador, 76 px) | RECOMENDADO |
| Compactação do menu até 900 px de altura | RECOMENDADO |
| Transição da faixa em `--space-2` (8 px) de rolagem | RECOMENDADO |
| `--shell-solid-ink-muted`, `--shell-solid-ink-subtle` (guardam as tintas originais) | RECOMENDADO |

## Contraste

Calculado com `contrastRatio` do design system sobre os tokens (OBSERVADO nos valores de `tokens.json`).

Fundos sólidos (navegador e Modo Mac sem Vidro):

| Tinta / fundo | claro: canvas · surface · hover | escuro: canvas · surface · hover |
| --- | --- | --- |
| `ink` | 16,60 · 18,13 · 14,66 | 17,19 · 16,01 · 13,92 |
| `ink-muted` | 5,95 · 6,50 · 5,26 | 9,05 · 8,43 · 7,33 |
| `ink-subtle` | 5,69 · 6,21 · 5,02 | 7,23 · 6,74 · 5,86 |

Com Vidro o material é do app, então o site não consegue medir o fundo final. Modelo usado para o piso: tom `--canvas` do tema com opacidade _p_ sobre papel de parede preto e branco. Menor _p_ com 4,5:1 no pior caso (conferido em `tests/shell-macos.test.ts`):

| Tinta | claro | escuro |
| --- | --- | --- |
| `ink` (a única usada direto no fundo) | **52%** | **60%** |
| `ink-muted` | 88% | 78% |
| `ink-subtle` | 90% | 83% |

Piso que o app precisa garantir neste modelo: **52% no claro e 60% no escuro** (4,52:1 e 4,51:1). A 60%, o claro dá 5,89:1. Outro tom, outro material ou desfoque mudam a conta: o app deve recalcular contra `--ink`. Foco usa a tinta atual e passa de 3:1 nesses pisos.

## Conflitos registrados (D-080 / doc18)

Prevaleceu a opção acessível ou exigida pelo contrato; só no Modo Mac.

1. Faixa (52 px) + barra superior (56 px) = 108 px, contra 76 px do protótipo.
2. Trilho recolhido de 96 px, contra 76 px: o conteúdo perde 20 px.
3. Com Vidro, texto secundário direto no fundo perde a hierarquia de tom e usa `--ink`.
4. Menu lateral transparente com Vidro, no lugar de `--surface-muted`.
5. Menu compactado em janelas até 900 px de altura.

## Limites conhecidos

- A simulação usa Chromium e WebKit do Playwright. Material, botões de janela, zoom e arraste só podem ser aceitos no app (T04/T05).
- Quando o React monta um novo `<html>` (limite global de erro), todos os atributos do elemento são apagados, inclusive as marcas. O conteúdo desse limite começa a 12% da altura, abaixo dos botões em janelas de 600 px ou mais. O app pode reafirmar as marcas ao fim da navegação.
- `--shell-titlebar-height` e os 80 px são px de CSS. Com zoom de página no app, informar `52 / zoom`; abaixo de 100% de zoom o trilho de 96 px encolhe em pontos.
- O estouro "Mais áreas" da dock não aparece na demonstração e não foi exercitado.
- `/onboarding` em modo demo responde 500 e mostra o limite global (comportamento anterior). As nove telas foram verificadas pela fixture sintética existente, nas duas primeiras etapas.

A branch entra em `git.deploymentEnabled` do `vercel.json` como `false`, para o push não gerar Preview. Merge e deploy ficam fora deste trabalho.

## Validação local (macOS, Node 24, modo demo, sem `.env`)

Comparação sempre com `d2c94ea4` intocado, na mesma máquina. Não é CI nem aceite no app.

| Verificação | Resultado |
| --- | --- |
| typecheck, lint, camadas, design system, SQL Editor, SQL descartável, segredos, build, Auth no bundle | aprovados |
| Vitest | 301 arquivos, 4151 testes aprovados |
| `test:scripts` | 130 falhas **idênticas** às do código intocado; nenhuma nova. A amostra mostra travas de plataforma (`INSPECTION_PATH_REFUSED`, exigência de runner Linux) |
| Suíte nova | 22/22 em Chromium e 22/22 em WebKit |
| E2E completo (Chromium) | 624 aprovados, 28 falhas, 42 não executados; os 15 arquivos com falha também dão 28/42 no código intocado (vários exigem Linux CI). O caso E4 do editor alterna entre variantes e falhou nas quatro, nas duas árvores, quando repetido em série |
| Sem as marcas | 132 estados (22 rotas, 3 tamanhos, 2 temas): estilos computados e PNG idênticos |

`npm run check` encadeado para em `test:scripts` neste Mac por causa das falhas anteriores; os portões seguintes foram rodados um a um. `check:impeccable` (só no CI) não foi rodado: o engine fixado 0.1.18 exigiria download.

## Validar

```bash
npx vitest run tests/shell-macos.test.ts
```

```bash
npm run build && npx playwright test tests/e2e/shell-macos.spec.ts
```

O E2E injeta as marcas por `addInitScript` e salva capturas com e sem elas em `test-results/` (fora do Git).
