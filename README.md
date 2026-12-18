# Gerador de Relatórios de Incidente

Projeto de portfólio em **Next.js + TypeScript** que transforma informações bagunçadas de um
incidente em um relatório profissional, consistente e exportável — com identidade visual de
**“prontuário de emergência”**: branco clínico, verde-azulado, vermelho de triagem e grafite,
ficha pautada, pulseira de classificação e carimbo de severidade. Nada de neon futurista.

> O exemplo que abre na tela é **100% fictício** (empresa, pessoas e incidente inventados).
> Nenhum dado real de cliente ou incidente está neste projeto, e **nada sai do navegador**:
> rascunho em `localStorage`, PDF e JSON gerados localmente.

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
  auth.ts        # conta/login local (PBKDF2 + salt, sessão, isolamento)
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
- **Conta + login locais** (`lib/auth.ts`): senha só com hash PBKDF2-HMAC-SHA256
  (120 mil iterações) + salt por conta, sessão de 7 dias com token em hash.
  Rascunho e **relatórios arquivados** ("Meus relatórios") ficam isolados por
  usuário no localStorage; o rascunho antigo (pré-login) migra só pra primeira conta.
- **Privacidade por padrão**: sem backend, sem analytics, sem chamadas de rede com os dados
  do relatório.

## Limites (de propósito)

- Não é uma ferramenta oficial de ITSM/SIEM: é um gerador de documento pós-incidente.
- Conta, rascunho e relatórios arquivados ficam em um único navegador
  (`localStorage`, isolados por usuário); para compartilhar, exporte o JSON/PDF.
  Quem tem acesso físico ao aparelho/devtools vê o localStorage — protege o uso
  normal entre contas, não é cofre.
- O PDF usa fontes padrão Helvetica (sem fonte embutida customizada).
