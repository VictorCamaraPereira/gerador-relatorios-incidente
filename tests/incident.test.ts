import { describe, expect, it } from "vitest";
import {
  completeness, emptyReport, exampleReport, fileBaseName, formatDuration,
  metrics, parseImportedJson, slugify, sortedTimeline, splitList, toExportJson, validate,
} from "../lib/incident";

describe("exemplo fictício", () => {
  it("é completo e não gera avisos de validação", () => {
    const r = exampleReport();
    expect(validate(r)).toEqual([]);
    expect(completeness(r)).toBe(100);
    expect(r.title.toLowerCase()).toContain("fictício");
  });
  it("calcula tempos de detecção, resolução e total", () => {
    const m = metrics(exampleReport());
    expect(m.detectionMinutes).toBe(15);
    expect(m.resolutionMinutes).toBe(193);
    expect(m.totalMinutes).toBe(208);
    expect(formatDuration(m.totalMinutes)).toBe("3h28");
    expect(m.checklistDone).toBe(7);
    expect(m.actionsDone).toBe(1);
    expect(m.actionsTotal).toBe(3);
  });
});

describe("validação", () => {
  it("relatório vazio pede título, detecção e evento", () => {
    const w = validate(emptyReport());
    expect(w.some((x) => x.includes("título"))).toBe(true);
    expect(w.some((x) => x.includes("detecção"))).toBe(true);
    expect(w.some((x) => x.includes("linha do tempo"))).toBe(true);
  });
  it("resolvido sem data de resolução é sinalizado", () => {
    const r = { ...exampleReport(), resolvedAt: "" };
    expect(validate(r).some((x) => x.includes("resolução"))).toBe(true);
  });
  it("datas fora de ordem são sinalizadas", () => {
    const r = { ...exampleReport(), detectedAt: "2026-12-10T07:00" };
    expect(validate(r).some((x) => x.includes("anterior ao início"))).toBe(true);
    const r2 = { ...exampleReport(), resolvedAt: "2026-12-10T08:00" };
    expect(validate(r2).some((x) => x.includes("anterior à detecção"))).toBe(true);
  });
  it("ação sem responsável ou prazo é sinalizada", () => {
    const r = exampleReport();
    r.actions = [{ id: "x", title: "Revisar acessos", owner: "", due: "", status: "Pendente" }];
    const w = validate(r);
    expect(w.some((x) => x.includes("sem responsável"))).toBe(true);
    expect(w.some((x) => x.includes("sem prazo"))).toBe(true);
  });
});

describe("utilidades", () => {
  it("ordena a linha do tempo e joga eventos sem data para o fim", () => {
    const sorted = sortedTimeline([
      { id: "b", at: "2026-01-01T10:00", title: "B", detail: "" },
      { id: "s", at: "", title: "sem data", detail: "" },
      { id: "a", at: "2026-01-01T09:00", title: "A", detail: "" },
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["a", "b", "s"]);
  });
  it("separa listas por vírgula, ponto e vírgula e quebra de linha", () => {
    expect(splitList("portal, banco; rede\nVPN")).toEqual(["portal", "banco", "rede", "VPN"]);
    expect(splitList("  ")).toEqual([]);
  });
  it("slug remove acentos e gera nome de arquivo seguro", () => {
    expect(slugify("Indisponibilidade do Portal — Ação!")).toBe("indisponibilidade-do-portal-acao");
    expect(fileBaseName(exampleReport())).toMatch(/^inc-ficticio-001-/);
    expect(slugify("")).toBe("relatorio-incidente");
  });
  it("formata durações", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2h");
    expect(formatDuration(-5)).toBe("inválida");
  });
  it("completude de relatório vazio é baixa", () => {
    expect(completeness(emptyReport())).toBeLessThan(20);
  });
});

describe("exportar / importar JSON", () => {
  it("faz round-trip do exemplo", () => {
    const original = exampleReport();
    const back = parseImportedJson(toExportJson(original));
    expect(back.title).toBe(original.title);
    expect(back.timeline).toHaveLength(original.timeline.length);
    expect(back.actions[0].owner).toBe(original.actions[0].owner);
    expect(validate(back)).toEqual([]);
  });
  it("aceita o relatório puro, sem envelope", () => {
    const back = parseImportedJson(JSON.stringify(exampleReport()));
    expect(back.id).toBe("INC-FICTICIO-001");
  });
  it("saneia valores inválidos em vez de quebrar", () => {
    const back = parseImportedJson(JSON.stringify({ title: 42, severity: "Gravíssima", timeline: "não", actions: [{ title: "X", status: "???" }] }));
    expect(back.title).toBe("");
    expect(back.severity).toBe("Alta");
    expect(back.timeline.length).toBeGreaterThan(0);
    expect(back.actions[0].status).toBe("Pendente");
  });
  it("rejeita JSON quebrado", () => {
    expect(() => parseImportedJson("{oops")).toThrow(/inválido/);
    expect(() => parseImportedJson("42")).toThrow();
  });
});

describe("importação hostil", () => {
  it("ids duplicados são regenerados e listas têm teto", () => {
    const back = parseImportedJson(JSON.stringify({
      title: "X",
      timeline: Array.from({ length: 600 }, () => ({ id: "mesmo", at: "", title: "ev", detail: "" })),
      checklist: [{ id: "c", label: "a", done: false }, { id: "c", label: "b", done: true }],
      actions: [{ id: "a", title: "1" }, { id: "a", title: "2" }],
    }));
    expect(back.timeline).toHaveLength(500);
    expect(new Set(back.timeline.map((e) => e.id)).size).toBe(500);
    expect(new Set(back.checklist.map((c) => c.id)).size).toBe(2);
    expect(new Set(back.actions.map((a) => a.id)).size).toBe(2);
  });
});
