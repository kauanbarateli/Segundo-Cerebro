# Auditoria de dependências — 03/12/2026

Estado: correção em branch própria. Merge e deploy não fazem parte desta entrega; o CI do SHA enviado ainda precisa confirmar os gates em Linux.

## Problema

O passo `npm audit` do job Fundação passou a falhar no commit `61a4f73d` por avisos publicados depois de 02/11, sem mudança de dependências no repositório. Em 03/12 a auditoria completa do lock anterior acusava 21 ocorrências (7 moderadas, 13 altas, 1 crítica), a maioria propagada pela cadeia de lint e de build.

## Delta

| Pacote | De | Para | Como é fixado | Avisos |
| --- | --- | --- | --- | --- |
| `next` (com `@next/env` e os oito SWCs) | 15.5.28 | 15.5.29 | versão exata | GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385 |
| `eslint-config-next` e `@next/eslint-plugin-next` | 15.5.28 | 15.5.29 | par exato do Next | — |
| `cross-spawn` | 7.0.6 | 7.1.2 | faixa do `eslint`; só o lock | GHSA-ghv9-86vm-4v8m |
| `glob` | 14.0.3 | 14.0.7 | overrides já existentes de Serwist e Sentry | GHSA-qxr8-q827-836c |
| `minimatch` (sob `glob` e como `minimatch-actual` no adaptador `compat/`) | 11.0.3 | 11.0.10 | faixa do `glob` e pin do adaptador | GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75 |
| `@isaacs/nonrecursive-glob-match` | 1.0.3 | 1.1.0 | exigido por `minimatch` 11.0.10 | — |

Não houve salto de versão maior, `--force`, exceção no gate, migration ou mudança em código da aplicação. `minimatch` 11.0.10 declara Node `20 || >=22`, compatível com `engines` do projeto.

O lock foi limitado às entradas da tabela. O `npm install` também propunha içar o alias `tinyglobby` e remover `concat-map`, sem relação com os avisos; essas mudanças não foram incorporadas.

## Pins acompanhantes

Coletores e testes que exigem versões exatas passaram a 15.5.29 e `minimatch` 11.0.10 (com `resolved` e `integrity` do registry). Dos arquivos do Next fixados em `next-stop-relay.mjs`, só `start-server.js` e `hot-reloader-webpack.js` mudaram; substituir o literal `15.5.29` por `15.5.28` nos arquivos instalados reproduz os dois SHA256 anteriores. Os locks históricos B/P da comparação visual continuam em 15.5.27.

A branch entra em `git.deploymentEnabled` do `vercel.json` como `false`, para o push não gerar Preview.

## Validação local (macOS, Node 24.23.0, 03/12)

- `npm ci` limpo e `npm audit` (completo e `--omit=dev`): zero vulnerabilidades.
- Typecheck, lint, 4.151 testes de unidade (também em UTC e São Paulo), camadas, design system, SQL Editor, SQL local, segredos, build e `check:client-auth`: aprovados.
- `test:scripts`: 2.459 aprovados, 130 falhas e 1 ignorado, com a mesma lista de nomes de falha obtida na `main` (`61a4f73d`) na mesma máquina. Por isso `npm run check` não passa de ponta a ponta neste Mac; os passos foram executados um a um.

## Pendências

A equivalência de lint e PWA registrada nas candidatas de [glob](dependencias-glob-candidata-20261101.md) e [minimatch](dependencias-minimatch-candidata-20261101.md) foi medida com as versões anteriores e não foi repetida. Esta entrega se apoia nos testes versionados, no lint e no build. Auth, Admin, Storage, Recovery, E2E e comparação visual dependem do CI.
