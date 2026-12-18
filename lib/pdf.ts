import {
  IncidentReport, formatDate, formatDateTime, formatDuration, metrics, sortedTimeline, splitList,
} from "./incident";

/**
 * Gerador de PDF real, sem dependências: monta um PDF 1.4 válido (A4,
 * múltiplas páginas, fontes Helvetica embutidas por referência, WinAnsi
 * para acentos do português) a partir do relatório.
 */

const PAGE_W = 595; // A4 pt
const PAGE_H = 842;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

type Color = [number, number, number];
const TEAL: Color = [0.05, 0.44, 0.45];
const RED: Color = [0.76, 0.13, 0.16];
const GRAPHITE: Color = [0.16, 0.18, 0.2];
const GRAY: Color = [0.42, 0.45, 0.48];
const LIGHT: Color = [0.93, 0.96, 0.96];

interface Line { text: string; size: number; bold: boolean; color: Color; gapBefore: number; rule?: boolean; band?: Color; }

/** Quebra texto em linhas que cabem na largura (aprox. Helvetica). */
export function wrapText(text: string, size: number, bold = false, width = CONTENT_W): string[] {
  const charW = size * (bold ? 0.56 : 0.52);
  const maxChars = Math.max(10, Math.floor(width / charW));
  const out: string[] = [];
  for (const paragraph of text.split(/\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const word of words) {
      if (word.length > maxChars) {
        if (line) { out.push(line); line = ""; }
        for (let i = 0; i < word.length; i += maxChars) out.push(word.slice(i, i + maxChars));
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxChars) { out.push(line); line = word; } else line = next;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}

function severityColor(r: IncidentReport): Color {
  return r.severity === "Crítica" || r.severity === "Alta" ? RED : TEAL;
}

export function buildLines(r: IncidentReport): Line[] {
  const m = metrics(r);
  const lines: Line[] = [];
  const push = (text: string, size: number, bold: boolean, color: Color, gapBefore = 0, extra: Partial<Line> = {}) => {
    for (const t of wrapText(text, size, bold)) lines.push({ text: t, size, bold, color, gapBefore, ...extra });
  };
  const section = (title: string) => push(title.toUpperCase(), 11, true, TEAL, 16, { rule: true });
  const body = (text: string) => push(text.trim() || "— (não preenchido)", 10.5, false, GRAPHITE, 3);

  push("RELATÓRIO DE INCIDENTE", 10, true, TEAL, 0);
  push(r.title.trim() || "(sem título)", 19, true, GRAPHITE, 4);
  push(`${r.id}  •  Severidade: ${r.severity}  •  Status: ${r.status}`, 11, true, severityColor(r), 6, { band: LIGHT });
  push(`Início: ${formatDateTime(r.startedAt)}   Detecção: ${formatDateTime(r.detectedAt)}   Resolução: ${formatDateTime(r.resolvedAt)}`, 10, false, GRAY, 6);
  push(`Tempo até detectar: ${formatDuration(m.detectionMinutes)}   Tempo de resolução: ${formatDuration(m.resolutionMinutes)}   Duração total: ${formatDuration(m.totalMinutes)}`, 10, false, GRAY, 2);
  push(`Checklist de resposta: ${m.checklistDone}/${m.checklistTotal}   Ações concluídas: ${m.actionsDone}/${m.actionsTotal}`, 10, false, GRAY, 2);

  section("Resumo");
  body(r.summary);
  section("Impacto");
  body(r.impact);
  section("Sistemas afetados");
  const systems = splitList(r.systems);
  if (systems.length) systems.forEach((s) => push(`•  ${s}`, 10.5, false, GRAPHITE, 2)); else body("");
  section("Responsáveis");
  body(r.owners);

  section("Linha do tempo");
  const events = sortedTimeline(r.timeline).filter((e) => e.title.trim() || e.at);
  if (!events.length) body("");
  for (const e of events) {
    push(`${formatDateTime(e.at)} — ${e.title.trim() || "(evento sem título)"}`, 10.5, true, GRAPHITE, 7);
    if (e.detail.trim()) push(e.detail.trim(), 10.5, false, GRAY, 1);
  }

  section("Causa raiz"); body(r.rootCause);
  section("Evidências"); body(r.evidence);
  section("Contenção"); body(r.containment);
  section("Erradicação"); body(r.eradication);
  section("Recuperação"); body(r.recovery);
  section("Lições aprendidas"); body(r.lessons);

  section("Checklist de resposta");
  for (const c of r.checklist) push(`${c.done ? "[x]" : "[ ]"}  ${c.label}`, 10.5, false, c.done ? GRAPHITE : GRAY, 3);

  section("Ações de acompanhamento");
  const actions = r.actions.filter((a) => a.title.trim());
  if (!actions.length) body("");
  for (const a of actions) {
    push(`•  ${a.title.trim()}`, 10.5, true, GRAPHITE, 7);
    push(`Responsável: ${a.owner.trim() || "—"}   Prazo: ${formatDate(a.due)}   Status: ${a.status}`, 10, false, GRAY, 1);
  }

  push("Documento gerado localmente pelo Gerador de Relatórios de Incidente. Nenhum dado saiu do navegador.", 8.5, false, GRAY, 22, { rule: true });
  return lines;
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Converte string para bytes WinAnsi (latin-1 cobre os acentos do PT-BR). */
function toWinAnsiBytes(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 63;
    if (code < 256) bytes.push(code);
    else if (ch === "•") bytes.push(0x95);
    else if (ch === "—" || ch === "–") bytes.push(0x97);
    else if (ch === "“" || ch === "”") bytes.push(0x93);
    else bytes.push(63); // ?
  }
  return new Uint8Array(bytes);
}

function paginate(lines: Line[]): Line[][] {
  const pages: Line[][] = [[]];
  let y = PAGE_H - MARGIN;
  for (const line of lines) {
    const height = line.size * 1.45 + line.gapBefore;
    if (y - height < MARGIN + 18 && pages[pages.length - 1].length) {
      pages.push([]); y = PAGE_H - MARGIN;
    }
    pages[pages.length - 1].push(line);
    y -= height;
  }
  return pages;
}

function pageStream(lines: Line[], pageNum: number, total: number, r: IncidentReport): string {
  const ops: string[] = [];
  // Faixa superior verde-azulada + filete vermelho de triagem
  ops.push(`${TEAL.join(" ")} rg 0 ${PAGE_H - 14} ${PAGE_W} 14 re f`);
  ops.push(`${RED.join(" ")} rg 0 ${PAGE_H - 18} ${PAGE_W} 4 re f`);
  let y = PAGE_H - MARGIN;
  for (const line of lines) {
    y -= line.gapBefore;
    if (line.band) {
      ops.push(`${line.band.join(" ")} rg ${MARGIN - 6} ${y - line.size * 1.25} ${CONTENT_W + 12} ${line.size * 1.7} re f`);
    }
    if (line.rule) {
      ops.push(`${TEAL.join(" ")} RG 0.7 w ${MARGIN} ${y + line.size * 0.55} m ${PAGE_W - MARGIN} ${y + line.size * 0.55} l S`);
    }
    y -= line.size * 1.45;
    if (line.text) {
      ops.push(`BT /${line.bold ? "F2" : "F1"} ${line.size} Tf ${line.color.join(" ")} rg ${MARGIN} ${y.toFixed(1)} Td (${escapePdfText(line.text)}) Tj ET`);
    }
  }
  ops.push(`BT /F1 8.5 Tf ${GRAY.join(" ")} rg ${MARGIN} ${MARGIN - 16} Td (${escapePdfText(`${r.id} — página ${pageNum} de ${total}`)}) Tj ET`);
  return ops.join("\n");
}

/** Gera os bytes de um PDF válido e exportável. */
export function generatePdf(r: IncidentReport): Uint8Array {
  const pages = paginate(buildLines(r));
  const objects: Uint8Array[] = [];
  const add = (content: string | Uint8Array) => {
    objects.push(typeof content === "string" ? toWinAnsiBytes(content) : content);
    return objects.length; // número do objeto (1-based)
  };
  // 1 catálogo, 2 páginas, 3/4 fontes — páginas e conteúdos depois
  const pageObjNums = pages.map((_, i) => 5 + i * 2);
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);
  pages.forEach((lines, i) => {
    const contentNum = pageObjNums[i] + 1;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>`);
    const stream = toWinAnsiBytes(pageStream(lines, i + 1, pages.length, r));
    const header = toWinAnsiBytes(`<< /Length ${stream.length} >>\nstream\n`);
    const footer = toWinAnsiBytes(`\nendstream`);
    const obj = new Uint8Array(header.length + stream.length + footer.length);
    obj.set(header, 0); obj.set(stream, header.length); obj.set(footer, header.length + stream.length);
    add(obj);
  });

  const chunks: Uint8Array[] = [];
  let offset = 0;
  const pushChunk = (b: Uint8Array) => { chunks.push(b); offset += b.length; };
  pushChunk(toWinAnsiBytes("%PDF-1.4\n"));
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(offset);
    pushChunk(toWinAnsiBytes(`${i + 1} 0 obj\n`));
    pushChunk(obj);
    pushChunk(toWinAnsiBytes("\nendobj\n"));
  });
  const xrefAt = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) xref += `${String(off).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  pushChunk(toWinAnsiBytes(xref));

  const pdf = new Uint8Array(offset);
  let pos = 0;
  for (const c of chunks) { pdf.set(c, pos); pos += c.length; }
  return pdf;
}
