import { describe, expect, it } from "vitest";
import { emptyReport, exampleReport } from "../lib/incident";
import { buildLines, generatePdf, wrapText } from "../lib/pdf";

function asLatin1(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
}

describe("wrapText", () => {
  it("quebra linhas longas respeitando a largura", () => {
    const lines = wrapText("palavra ".repeat(60).trim(), 10.5);
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(92);
  });
  it("preserva parágrafos e corta palavras gigantes", () => {
    expect(wrapText("um\ndois", 10)).toEqual(["um", "dois"]);
    const lines = wrapText("x".repeat(300), 10);
    expect(lines.join("")).toBe("x".repeat(300));
  });
});

describe("conteúdo do PDF", () => {
  it("inclui todas as seções da spec", () => {
    const text = buildLines(exampleReport()).map((l) => l.text).join("\n");
    for (const s of ["RELATÓRIO DE INCIDENTE", "RESUMO", "IMPACTO", "SISTEMAS AFETADOS", "RESPONSÁVEIS",
      "LINHA DO TEMPO", "CAUSA RAIZ", "EVIDÊNCIAS", "CONTENÇÃO", "ERRADICAÇÃO", "RECUPERAÇÃO",
      "LIÇÕES APRENDIDAS", "CHECKLIST DE RESPOSTA", "AÇÕES DE ACOMPANHAMENTO"]) {
      expect(text).toContain(s);
    }
    expect(text).toContain("Severidade: Alta");
    expect(text).toContain("[x]");
    expect(text).toContain("3h28");
  });
  it("relatório vazio não quebra e marca campos não preenchidos", () => {
    const text = buildLines(emptyReport()).map((l) => l.text).join("\n");
    expect(text).toContain("(sem título)");
    expect(text).toContain("não preenchido");
  });
});

describe("generatePdf", () => {
  it("gera PDF válido com cabeçalho, xref e EOF", () => {
    const pdf = generatePdf(exampleReport());
    const text = asLatin1(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Type /Catalog");
    expect(text).toContain("xref");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf.length).toBeGreaterThan(3000);
  });
  it("offsets do xref apontam para os objetos", () => {
    const text = asLatin1(generatePdf(exampleReport()));
    const xrefAt = Number(text.match(/startxref\n(\d+)/)?.[1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const entries = [...text.slice(xrefAt).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(entries.length).toBeGreaterThan(5);
    entries.forEach((off, i) => {
      expect(text.slice(off, off + 12)).toContain(`${i + 1} 0 obj`);
    });
  });
  it("pagina relatórios longos em várias páginas", () => {
    const r = exampleReport();
    r.lessons = "Lição aprendida detalhada sobre o incidente fictício. ".repeat(120);
    const text = asLatin1(generatePdf(r));
    const count = Number(text.match(/\/Count (\d+)/)?.[1]);
    expect(count).toBeGreaterThan(1);
    expect(text).toContain(`página 1 de ${count}`.replace("á", "\xe1"));
  });
  it("escapa parênteses e barras do texto do usuário", () => {
    const r = { ...exampleReport(), title: "Falha (crítica) \\ teste" };
    const text = asLatin1(generatePdf(r));
    expect(text).toContain("Falha \\(cr");
    expect(text).toContain("\\\\ teste");
  });
});
