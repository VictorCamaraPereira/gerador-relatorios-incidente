export type Severity = "Baixa" | "Média" | "Alta" | "Crítica";
export type IncidentStatus = "Em investigação" | "Contido" | "Em recuperação" | "Resolvido" | "Encerrado";
export type ActionStatus = "Pendente" | "Em andamento" | "Concluída" | "Atrasada";

export interface TimelineEvent { id: string; at: string; title: string; detail: string; }
export interface ChecklistItem { id: string; label: string; done: boolean; }
export interface FollowUpAction { id: string; title: string; owner: string; due: string; status: ActionStatus; }

export interface IncidentReport {
  id: string; title: string; severity: Severity; status: IncidentStatus;
  startedAt: string; detectedAt: string; resolvedAt: string;
  summary: string; impact: string; systems: string; owners: string;
  timeline: TimelineEvent[];
  rootCause: string; evidence: string; containment: string;
  eradication: string; recovery: string; lessons: string;
  checklist: ChecklistItem[]; actions: FollowUpAction[];
}

export const SEVERITIES: Severity[] = ["Baixa", "Média", "Alta", "Crítica"];
export const STATUSES: IncidentStatus[] = ["Em investigação", "Contido", "Em recuperação", "Resolvido", "Encerrado"];
export const ACTION_STATUSES: ActionStatus[] = ["Pendente", "Em andamento", "Concluída", "Atrasada"];

export const DEFAULT_CHECKLIST = [
  "Confirmar e classificar o incidente",
  "Preservar evidências (logs, prints, hashes)",
  "Conter o impacto / isolar sistemas afetados",
  "Comunicar responsáveis e partes interessadas",
  "Erradicar a causa (patch, revogar credenciais, remover artefato)",
  "Recuperar serviços e validar funcionamento",
  "Monitorar recorrência por período definido",
  "Registrar lições aprendidas e ações de melhoria",
];

let seq = 0;
export function uid(prefix = "item"): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function emptyReport(): IncidentReport {
  return {
    id: "INC-2026-000", title: "", severity: "Alta", status: "Em investigação",
    startedAt: "", detectedAt: "", resolvedAt: "",
    summary: "", impact: "", systems: "", owners: "",
    timeline: [{ id: uid("ev"), at: "", title: "", detail: "" }],
    rootCause: "", evidence: "", containment: "", eradication: "", recovery: "", lessons: "",
    checklist: DEFAULT_CHECKLIST.map((label) => ({ id: uid("chk"), label, done: false })),
    actions: [{ id: uid("acao"), title: "", owner: "", due: "", status: "Pendente" }],
  };
}

/** Exemplo 100% fictício — nenhuma empresa, pessoa ou incidente real. */
export function exampleReport(): IncidentReport {
  return {
    id: "INC-FICTICIO-001",
    title: "Indisponibilidade do portal interno de pedidos (exemplo fictício)",
    severity: "Alta", status: "Resolvido",
    startedAt: "2026-12-10T08:12", detectedAt: "2026-12-10T08:27", resolvedAt: "2026-12-10T11:40",
    summary: "O portal interno de pedidos da empresa fictícia ExemploLog ficou indisponível após uma atualização de configuração. Usuários viam erro 502 ao acessar a tela de pedidos. Nenhum dado foi perdido e nenhum dado real está neste exemplo.",
    impact: "Cerca de 40 usuários internos fictícios sem acesso ao portal por 3h28. Pedidos foram registrados manualmente em planilha temporária e depois conciliados. Sem impacto em clientes externos e sem vazamento de dados.",
    systems: "Portal interno de pedidos, balanceador de carga, banco de dados de pedidos (somente leitura durante o incidente)",
    owners: "Equipe de plantão fictícia — coordenação: A. Exemplo; infraestrutura: B. Exemplo; suporte: C. Exemplo",
    timeline: [
      { id: "ev1", at: "2026-12-10T08:12", title: "Atualização de configuração aplicada", detail: "Nova regra de roteamento publicada no balanceador (ambiente fictício)." },
      { id: "ev2", at: "2026-12-10T08:27", title: "Detecção", detail: "Alerta de monitoramento: taxa de erros 502 acima do limite." },
      { id: "ev3", at: "2026-12-10T08:45", title: "Contenção", detail: "Tráfego redirecionado para a instância reserva; página de manutenção exibida." },
      { id: "ev4", at: "2026-12-10T09:30", title: "Causa identificada", detail: "Regra nova apontava para porta incorreta do serviço de pedidos." },
      { id: "ev5", at: "2026-12-10T10:15", title: "Correção aplicada", detail: "Configuração revertida e validada em homologação fictícia." },
      { id: "ev6", at: "2026-12-10T11:40", title: "Serviço restabelecido", detail: "Portal normalizado; conciliação dos pedidos manuais concluída." },
    ],
    rootCause: "Erro humano em mudança de configuração: a regra de roteamento foi publicada sem revisão por pares e sem teste em homologação, apontando para uma porta onde o serviço não escutava.",
    evidence: "Logs do balanceador (08:12–11:40), gráfico de erros 502, registro da mudança CHG-FICTICIA-42 e capturas de tela do erro. Evidências fictícias, guardadas apenas como exemplo de preenchimento.",
    containment: "Redirecionamento para instância reserva, página de manutenção, congelamento de novas mudanças e comunicação aos usuários internos a cada 30 minutos.",
    eradication: "Reversão da regra incorreta, revisão completa das regras de roteamento e remoção da permissão de publicação direta em produção sem aprovação.",
    recovery: "Restauração gradual do tráfego (10% → 50% → 100%), validação dos pedidos registrados manualmente e monitoramento reforçado por 24 horas.",
    lessons: "Mudanças de configuração precisam de revisão por pares e teste prévio. O alerta funcionou, mas demorou 15 minutos; reduzir o limiar. Manter runbook de reversão testado e acessível ao plantão.",
    checklist: DEFAULT_CHECKLIST.map((label, i) => ({ id: `chk${i + 1}`, label, done: i < 7 })),
    actions: [
      { id: "a1", title: "Exigir revisão por pares em mudanças de produção", owner: "A. Exemplo", due: "2026-12-20", status: "Em andamento" },
      { id: "a2", title: "Reduzir limiar do alerta de erros 502", owner: "B. Exemplo", due: "2026-12-17", status: "Concluída" },
      { id: "a3", title: "Testar runbook de reversão com o plantão", owner: "C. Exemplo", due: "2027-01-10", status: "Pendente" },
    ],
  };
}

export function splitList(text: string): string[] {
  return text.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
}

export function sortedTimeline(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => {
    if (!a.at && !b.at) return 0;
    if (!a.at) return 1;
    if (!b.at) return -1;
    return a.at.localeCompare(b.at);
  });
}

function minutesBetween(a: string, b: string): number | null {
  if (!a || !b) return null;
  const d = new Date(b).getTime() - new Date(a).getTime();
  if (Number.isNaN(d)) return null;
  return Math.round(d / 60000);
}

export function formatDuration(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 0) return "inválida";
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export interface Metrics { detectionMinutes: number | null; resolutionMinutes: number | null; totalMinutes: number | null; checklistDone: number; checklistTotal: number; actionsDone: number; actionsTotal: number; }

export function metrics(r: IncidentReport): Metrics {
  return {
    detectionMinutes: minutesBetween(r.startedAt, r.detectedAt),
    resolutionMinutes: minutesBetween(r.detectedAt, r.resolvedAt),
    totalMinutes: minutesBetween(r.startedAt, r.resolvedAt),
    checklistDone: r.checklist.filter((c) => c.done).length,
    checklistTotal: r.checklist.length,
    actionsDone: r.actions.filter((a) => a.status === "Concluída").length,
    actionsTotal: r.actions.filter((a) => a.title.trim()).length,
  };
}

/** Percentual de preenchimento dos campos essenciais (0–100). */
export function completeness(r: IncidentReport): number {
  const checks = [
    r.title, r.summary, r.impact, r.systems, r.owners, r.detectedAt,
    r.rootCause, r.evidence, r.containment, r.eradication, r.recovery, r.lessons,
  ].map((v) => v.trim().length > 0);
  checks.push(r.timeline.some((e) => e.title.trim().length > 0));
  checks.push(r.actions.some((a) => a.title.trim().length > 0));
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export function validate(r: IncidentReport): string[] {
  const w: string[] = [];
  if (!r.title.trim()) w.push("Informe o título do incidente.");
  if (!r.detectedAt) w.push("Informe a data/hora de detecção.");
  if ((r.status === "Resolvido" || r.status === "Encerrado") && !r.resolvedAt)
    w.push("Status resolvido/encerrado exige data/hora de resolução.");
  const det = minutesBetween(r.startedAt, r.detectedAt);
  if (det !== null && det < 0) w.push("Detecção anterior ao início — confira as datas.");
  const res = minutesBetween(r.detectedAt, r.resolvedAt);
  if (res !== null && res < 0) w.push("Resolução anterior à detecção — confira as datas.");
  if (!r.timeline.some((e) => e.title.trim())) w.push("Adicione ao menos um evento à linha do tempo.");
  for (const a of r.actions) {
    if (a.title.trim() && !a.owner.trim()) w.push(`Ação "${a.title.trim()}" sem responsável.`);
    if (a.title.trim() && !a.due) w.push(`Ação "${a.title.trim()}" sem prazo.`);
  }
  return w;
}

export function slugify(text: string): string {
  const s = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return s || "relatorio-incidente";
}

export function fileBaseName(r: IncidentReport): string {
  return `${slugify(r.id)}-${slugify(r.title || "incidente")}`;
}

export function formatDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
export function formatDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR");
}

/** Serializa para JSON exportável (com metadados de formato). */
export function toExportJson(r: IncidentReport): string {
  return JSON.stringify({ formato: "gerador-relatorios-incidente", versao: 1, exportadoEm: new Date().toISOString(), relatorio: r }, null, 2);
}

function str(v: unknown, fallback = ""): string { return typeof v === "string" ? v.slice(0, 20000) : fallback; }

/** Ids importados podem vir duplicados — editar um item mexeria em todos
 *  com o mesmo id (e quebra as keys do React). Regenera os repetidos. */
function dedupeIds<T extends { id: string }>(items: T[], prefix: string): T[] {
  const seen = new Set<string>();
  return items.map((item, i) => {
    if (!item.id || seen.has(item.id)) return { ...item, id: `${prefix}-import-${i}-${uid(prefix)}` };
    seen.add(item.id);
    return item;
  });
}

/** Lê JSON exportado (ou o relatório puro) e saneia os campos. Lança Error se inválido. */
export function parseImportedJson(text: string): IncidentReport {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("Arquivo JSON inválido."); }
  const raw = (data as { relatorio?: unknown })?.relatorio ?? data;
  if (!raw || typeof raw !== "object") throw new Error("JSON sem relatório reconhecível.");
  const o = raw as Record<string, unknown>;
  const base = emptyReport();
  const severity = SEVERITIES.includes(o.severity as Severity) ? (o.severity as Severity) : base.severity;
  const status = STATUSES.includes(o.status as IncidentStatus) ? (o.status as IncidentStatus) : base.status;
  const timeline = Array.isArray(o.timeline) ? dedupeIds(o.timeline.slice(0, 500).map((e, i) => {
    const ev = (e ?? {}) as Record<string, unknown>;
    return { id: str(ev.id, `ev-import-${i}`), at: str(ev.at), title: str(ev.title), detail: str(ev.detail) };
  }), "ev") : base.timeline;
  const checklist = Array.isArray(o.checklist) ? dedupeIds(o.checklist.slice(0, 500).map((c, i) => {
    const it = (c ?? {}) as Record<string, unknown>;
    return { id: str(it.id, `chk-import-${i}`), label: str(it.label), done: it.done === true };
  }), "chk").filter((c) => c.label) : base.checklist;
  const actions = Array.isArray(o.actions) ? dedupeIds(o.actions.slice(0, 500).map((a, i) => {
    const ac = (a ?? {}) as Record<string, unknown>;
    return {
      id: str(ac.id, `acao-import-${i}`), title: str(ac.title), owner: str(ac.owner), due: str(ac.due),
      status: ACTION_STATUSES.includes(ac.status as ActionStatus) ? (ac.status as ActionStatus) : "Pendente" as ActionStatus,
    };
  }), "acao") : base.actions;
  return {
    id: str(o.id, base.id), title: str(o.title), severity, status,
    startedAt: str(o.startedAt), detectedAt: str(o.detectedAt), resolvedAt: str(o.resolvedAt),
    summary: str(o.summary), impact: str(o.impact), systems: str(o.systems), owners: str(o.owners),
    timeline: timeline.length ? timeline : base.timeline,
    rootCause: str(o.rootCause), evidence: str(o.evidence), containment: str(o.containment),
    eradication: str(o.eradication), recovery: str(o.recovery), lessons: str(o.lessons),
    checklist: checklist.length ? checklist : base.checklist,
    actions: actions.length ? actions : base.actions,
  };
}
