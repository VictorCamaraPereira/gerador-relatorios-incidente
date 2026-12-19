# Gerador de Relatórios de Incidente

Projeto de portfólio em **Next.js + TypeScript** que organiza as informações de um incidente e monta um relatório profissional, consistente e exportável. O visual segue o tema de **prontuário de emergência**: branco clínico, verde-azulado, vermelho de triagem e grafite, com ficha pautada, pulseira de classificação e carimbo de severidade.

> O exemplo que abre na tela é **100% fictício** (empresa, pessoas e incidente inventados). Nenhum dado real de cliente ou incidente está neste projeto. Os relatórios **arquivados** ficam na sua conta no servidor, em banco privado e sincronizando entre aparelhos; o **rascunho** fica em `localStorage`, e o PDF e o JSON são gerados localmente.

## O que faz

- **Formulário guiado em 5 etapas**: identificação/triagem (código, título, severidade, status, datas de início, detecção e resolução, resumo, impacto, sistemas afetados e responsáveis), linha do tempo, diagnóstico e tratamento, checklist e ações de acompanhamento
- **Linha do tempo editável**, com adicionar e remover eventos, ordenada por data na prévia e no PDF
- **Causa raiz, evidências, contenção, erradicação, recuperação e lições aprendidas**, seguindo o ciclo clássico de resposta a incidentes, campo a campo
- **Checklist de resposta** com 8 itens padrão, mais itens próprios da equipe
- **Ações com responsável, prazo e status** (pendente, em andamento, concluída ou atrasada)
- **Prévia do documento em tempo real**, no formato de ficha/prontuário pautado, com carimbo de severidade e métricas automáticas: tempo até detectar, tempo de resolução e duração total
- **Pulseira de classificação** no topo, com triagem, status, progresso do checklist e das ações e percentual de preenchimento da ficha
- **Validação com avisos claros**: título ou detecção faltando, incidente resolvido sem data de resolução, datas fora de ordem, ação sem responsável ou sem prazo
- **Exemplo fictício completo**, **salvar e carregar rascunho local** e **limpar** o formulário
- **Exportação em PDF real** (A4, várias páginas, gerado sem dependências em `lib/pdf.ts`, com acentos do português) e em **JSON**, que pode ser **importado de volta** depois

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
  globals.css    # visual “prontuário de emergência”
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

- **Lógica pura separada da interface** (`lib/`): validação, métricas, ordenação, serialização e geração do PDF são testáveis sem navegador.
- **PDF sem biblioteca**: o gerador monta objetos, streams de conteúdo, tabela `xref` e paginação na mão. Isso mantém o projeto leve e mostra domínio do formato; os testes conferem inclusive se os offsets do `xref` apontam pros objetos certos.
- **Importação defensiva**: o JSON importado é saneado campo a campo. Severidade ou status inválidos caem pros padrões, e listas quebradas não derrubam a tela.
- **Conta e login no servidor** (`lib/auth.ts` + `lib/banco.ts`): senha só como hash scrypt com salt e sessão de 7 dias em cookie HttpOnly (no banco fica só o hash do token). Os **relatórios arquivados** ("Meus relatórios") ficam na conta, isolados e sincronizados; o **rascunho** continua local neste navegador, e relatórios legados migram na primeira entrada com o mesmo e-mail.
- **Privacidade**: sem analytics. O PDF e o JSON são gerados no navegador, e só o relatório arquivado vai pro banco da sua conta.

## Limites

- Não é uma ferramenta oficial de ITSM/SIEM: é um gerador de documento pós-incidente.
- O rascunho fica em um único navegador (`localStorage`, isolado por usuário); os relatórios arquivados sincronizam pela conta. Pra compartilhar com outra pessoa, exporte o JSON ou o PDF.
- O PDF usa a fonte padrão Helvetica, sem fonte customizada embutida.

## Banco de dados e sincronização

Conta, sessão e dados de cada conta ficam no servidor, num documento JSON em **Vercel Blob privado** (mesmo padrão do mini-SIEM, do encurtador e do uptime): senha só como hash scrypt com salt, sessão em cookie HttpOnly (no banco fica só o hash do token, por 7 dias) e escrita condicional por ETag, com nova tentativa em caso de conflito. É isso que sincroniza entre celular e PC. O `localStorage` guarda só preferência e rascunho, e na primeira entrada com o mesmo e-mail os dados legados deste aparelho migram pro banco, com as chaves antigas apagadas. Sem `BLOB_READ_WRITE_TOKEN` (dev local), o banco cai pra arquivo em `/tmp`, e o `GET /api/saude` avisa a situação (`armazenamento`/`persistente`).

Limite: Blob não é Postgres. É um documento por projeto, o que funciona bem na escala de portfólio. Não tem recuperação de senha por e-mail.
