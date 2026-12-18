# Gerador de Relatórios de Incidente

Projeto de portfólio em **Next.js + TypeScript** que transforma informações bagunçadas de um
incidente em um relatório profissional, consistente e exportável — com identidade visual de
**“prontuário de emergência”**: branco clínico, verde-azulado, vermelho de triagem e grafite,
ficha pautada, pulseira de classificação e carimbo de severidade. Nada de neon futurista.

> O exemplo que abre na tela é **100% fictício** (empresa, pessoas e incidente inventados).
> Nenhum dado real de cliente ou incidente está neste projeto. Relatórios
> **arquivados** ficam na tua conta no servidor (banco privado, sincronizando
> entre aparelhos); o **rascunho** fica em `localStorage` e o PDF/JSON são
> gerados localmente.

## O que ele faz

- **Formulário guiado em 5 etapas**: identificação/triagem (código, título, severidade, status,
  datas de início/detecção/resolução, resumo, impacto, sistemas afetados e responsáveis);
  linha do tempo; diagnóstico e tratamento; checklist; ações de acompanhamento.
- **Linha do tempo editável** (adicionar/remover eventos), ordenada por data na prévia e no PDF.
- **Causa raiz, evidências, contenção, erradicação, recuperação e lições aprendidas** —
  o ciclo clássico de resposta a incidentes, campo a campo.
- **Checklist de resposta** com 8 itens padrão + itens próprios da equipe.
- **Ações com responsável, prazo e status** (pendente, em andamento, concluída, atrasada).
- **Prévia do documento em tempo real**, no formato de ficha/prontuário pautado, com carimbo
  de severidade e métricas automáticas: tempo até detectar, tempo de resolução e duração total.
- **Pulseira de classificação** no topo: triagem, status, progresso do checklist/ações e
  percentual de preenchimento da ficha.
- **Validação com avisos claros**: título/detecção faltando, resolvido sem data de resolução,
  datas fora de ordem, ação sem responsável ou sem prazo.
- **Exemplo fictício completo**, **salvar/carregar rascunho local** e **limpar** o formulário.
- **Exportação em PDF real** (A4, várias páginas, gerado sem dependências em `lib/pdf.ts`,
  com acentos do português) e **JSON** — que pode ser **importado de volta** depois.

## Como rodar

Pré-requisito: Node.js 20+ (recomendado 22/24) e npm.

```bash
npm install
npm run dev      # desenvolvimento em http://localhost:3000
npm test         # testes automatizados (Vitest)
npm run build    # build de produção
npm start        # serve o build de produção
```

## Estrutura

```
app/
  layout.tsx     # metadados e idioma pt-BR
  page.tsx       # formulário guiado + prévia do prontuário (client component)
  globals.css    # identidade “prontuário de emergência”
lib/
  auth.ts        # cliente da API: conta, sessão, sincronização, rascunho local
  banco.ts       # contas/sessões/dados no Blob privado (ETag+retry)
  incident.ts    # modelo, exemplo fictício, validação, métricas, JSON importar/exportar
  pdf.ts         # gerador de PDF 1.4 sem dependências (paginação, WinAnsi, xref)
tests/
  incident.test.ts  # validação, métricas, ordenação, round-trip JSON
  pdf.test.ts       # conteúdo, estrutura do PDF, offsets do xref, paginação, escape
```

## Decisões técnicas

- **Lógica pura separada da UI** (`lib/`): tudo que importa — validação, métricas, ordenação,
  serialização e geração do PDF — é testável sem navegador.
- **PDF sem biblioteca**: o gerador monta objetos, streams de conteúdo, tabela `xref` e
  paginação na mão. Isso mantém o projeto leve e mostra domínio do formato; os testes conferem
  inclusive se os offsets do `xref` apontam para os objetos certos.
- **Importação defensiva**: JSON importado é saneado campo a campo (severidade/status inválidos
  caem para padrões, listas quebradas não derrubam a tela).
- **Conta + login no servidor** (`lib/auth.ts` + `lib/banco.ts`): senha só
  como hash scrypt com salt, sessão de 7 dias em cookie HttpOnly (no banco
  só o hash do token). **Relatórios arquivados** ("Meus relatórios") ficam
  na conta, isolados e sincronizados; o **rascunho** continua local neste
  navegador, e relatórios legados migram na primeira entrada com o mesmo e-mail.
- **Privacidade por padrão**: sem analytics; o PDF/JSON são gerados no
  navegador e só o relatório arquivado vai pro banco da tua conta.

## Limites (de propósito)

- Não é uma ferramenta oficial de ITSM/SIEM: é um gerador de documento pós-incidente.
- O rascunho fica em um único navegador (`localStorage`, isolado por
  usuário); relatórios arquivados sincronizam pela conta. Para
  compartilhar com outra pessoa, exporte o JSON/PDF.
- O PDF usa fontes padrão Helvetica (sem fonte embutida customizada).

## Banco de dados (gratuito) e sincronização

Conta, sessão e dados por conta moram no servidor, num documento JSON
em **Vercel Blob privado** (mesmo padrão do mini-SIEM/encurtador/uptime):
senha só como hash scrypt com salt, sessão em cookie HttpOnly (no banco
fica só o hash do token, 7 dias), escrita condicional por ETag com
retry em conflito. É isso que sincroniza entre celular e PC — o
`localStorage` só guarda preferência/rascunho e, na primeira entrada
com o mesmo e-mail, os dados legados deste aparelho migram pro banco
(as chaves antigas são apagadas). Sem `BLOB_READ_WRITE_TOKEN` (dev
local), o banco cai pra arquivo em `/tmp` e o `GET /api/saude` avisa
(`armazenamento`/`persistente`). Limite honesto: Blob não é Postgres —
é um documento por projeto, ótimo pra escala de portfólio; sem
recuperação de senha por e-mail.
