"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ACTION_STATUSES, ActionStatus, IncidentReport, SEVERITIES, STATUSES, Severity, IncidentStatus,
  completeness, emptyReport, exampleReport, fileBaseName, formatDate, formatDateTime,
  formatDuration, metrics, parseImportedJson, sortedTimeline, splitList, toExportJson, uid, validate,
} from "../lib/incident";
import { generatePdf } from "../lib/pdf";
import {
  AuthError, buscarDados, coletarRelatoriosLegados, currentUser, dataKey,
  login, logout, migrateLegacy, register, salvarDadosRemotos,
  type PublicUser,
} from "../lib/auth";

const LEGACY_DRAFT_KEY = "gerador-relatorios-incidente:rascunho:v1"; // rascunho pré-login

interface SavedReport { id: string; savedAt: string; report: IncidentReport }

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function Page() {
  const [report, setReport] = useState<IncidentReport>(() => exampleReport());
  const [notice, setNotice] = useState("Exemplo fictício carregado — edite à vontade ou limpe para começar do zero.");
  const [hasDraft, setHasDraft] = useState(false);
  const [saved, setSaved] = useState<SavedReport[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // --- Conta + login (servidor, relatórios sincronizados por conta) ---
  const [usuario, setUsuario] = useState<PublicUser | null>(null);
  const [carregandoAuth, setCarregandoAuth] = useState(true);
  const [modoAuth, setModoAuth] = useState<"entrar" | "criar">("entrar");
  const [authForm, setAuthForm] = useState({ nome: "", email: "", senha: "" });
  const [authErro, setAuthErro] = useState("");
  const [enviandoAuth, setEnviandoAuth] = useState(false);

  const abrirConta = async (user: PublicUser) => {
    migrateLegacy(localStorage, LEGACY_DRAFT_KEY, user.id, "rascunho");
    // Relatórios legados deste aparelho sobem pro banco na 1ª entrada;
    // o rascunho continua local (é rascunho).
    const legado = coletarRelatoriosLegados(localStorage, user.email, user.id);
    setUsuario(user);
    setReport(exampleReport());
    setHasDraft(Boolean(localStorage.getItem(dataKey(user.id, "rascunho"))));
    let lista: SavedReport[] = [];
    try {
      const remoto = await buscarDados<{ relatorios?: unknown }>();
      if (Array.isArray(remoto?.relatorios)) lista = remoto.relatorios as SavedReport[];
      else if (Array.isArray(legado)) {
        lista = legado as SavedReport[];
        await salvarDadosRemotos({ relatorios: lista });
      }
    } catch {
      if (Array.isArray(legado)) lista = legado as SavedReport[];
    }
    setSaved(lista);
    setNotice(`Prontuário de ${user.name} aberto — só a tua conta vê esses relatórios, em qualquer aparelho, mano.`);
  };

  useEffect(() => {
    currentUser()
      .then(async (user) => { if (user) await abrirConta(user); })
      .finally(() => setCarregandoAuth(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enviarAuth = async () => {
    setAuthErro(""); setEnviandoAuth(true);
    try {
      const user = modoAuth === "criar"
        ? await register(authForm.nome, authForm.email, authForm.senha)
        : await login(authForm.email, authForm.senha);
      setAuthForm({ nome: "", email: "", senha: "" });
      await abrirConta(user);
    } catch (e) {
      setAuthErro(e instanceof AuthError ? e.message : "Deu ruim aqui, tenta de novo.");
    } finally { setEnviandoAuth(false); }
  };

  const sair = async () => {
    await logout();
    setUsuario(null); setSaved([]); setHasDraft(false);
    setReport(exampleReport());
    setNotice("Sessão encerrada. Teus relatórios continuam guardados na tua conta.");
  };

  const warnings = useMemo(() => validate(report), [report]);
  const m = useMemo(() => metrics(report), [report]);
  const pct = useMemo(() => completeness(report), [report]);

  const set = <K extends keyof IncidentReport>(key: K, value: IncidentReport[K]) =>
    setReport((r) => ({ ...r, [key]: value }));

  const saveDraft = () => {
    if (!usuario) return;
    localStorage.setItem(dataKey(usuario.id, "rascunho"), toExportJson(report));
    setHasDraft(true);
    setNotice("Rascunho salvo neste navegador (rascunho é local; relatório arquivado sincroniza na tua conta).");
  };
  const loadDraft = () => {
    if (!usuario) return;
    const raw = localStorage.getItem(dataKey(usuario.id, "rascunho"));
    if (!raw) return;
    try { setReport(parseImportedJson(raw)); setNotice("Rascunho local carregado."); }
    catch { setNotice("Rascunho local estava corrompido e foi ignorado."); }
  };
  const clearAll = () => { setReport(emptyReport()); setNotice("Formulário limpo. Preencha a ficha do incidente."); };

  const persistSaved = (lista: SavedReport[]) => {
    if (!usuario) return;
    setSaved(lista);
    // Arquivado = dado da conta: vai pro banco e sincroniza.
    void salvarDadosRemotos({ relatorios: lista }).catch(() => {
      setNotice("Não consegui sincronizar com o servidor agora — confere a internet e arquiva de novo, mano.");
    });
  };
  const saveToMine = () => {
    if (!usuario) return;
    const entry: SavedReport = { id: report.id.trim() || uid("rel"), savedAt: new Date().toISOString(), report };
    const lista = [entry, ...saved.filter((x) => x.id !== entry.id)];
    persistSaved(lista);
    setNotice(`Relatório “${report.title.trim() || entry.id}” arquivado nos teus relatórios (${lista.length}).`);
  };
  const openSaved = (entry: SavedReport) => {
    setReport(parseImportedJson(JSON.stringify(entry.report)));
    setNotice(`Relatório “${entry.report.title || entry.id}” aberto da tua conta.`);
  };
  const deleteSaved = (entry: SavedReport) => {
    persistSaved(saved.filter((x) => x.id !== entry.id));
    setNotice(`Relatório “${entry.report.title || entry.id}” removido da tua conta.`);
  };
  const loadExample = () => { setReport(exampleReport()); setNotice("Exemplo fictício completo carregado (nenhum dado real)."); };

  const exportPdf = () => {
    const pdf = generatePdf(report);
    download(`${fileBaseName(report)}.pdf`, pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer, "application/pdf");
    setNotice("PDF gerado e baixado — confira a pasta de downloads.");
  };
  const exportJson = () => {
    download(`${fileBaseName(report)}.json`, toExportJson(report), "application/json");
    setNotice("JSON exportado — dá para importar de volta aqui depois.");
  };
  const importJson = async (file: File) => {
    try {
      setReport(parseImportedJson(await file.text()));
      setNotice(`Relatório importado de “${file.name}”.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Não consegui importar esse arquivo.");
    }
  };

  const sevClass = report.severity === "Crítica" ? "sev-critica" : report.severity === "Alta" ? "sev-alta" : report.severity === "Média" ? "sev-media" : "sev-baixa";
  const stampClass = report.severity === "Baixa" ? "baixa" : report.severity === "Média" ? "media" : "";

  return (
    <>
      <header className="topo">
        <div className="topo-inner">
          <div className="marca">
            <div className="cruz" aria-hidden>+</div>
            <div>
              <h1>Gerador de Relatórios de Incidente</h1>
              <p>Prontuário de emergência do incidente: preencha a ficha, veja o documento nascer ao lado e exporte em PDF ou JSON. Tudo fica no seu navegador.</p>
            </div>
          </div>
          {usuario && (
          <div className="acoes-topo">
            <span className="usuario-chip" title={usuario.email}>👤 {usuario.name}</span>
            <button className="btn" onClick={loadExample}>Exemplo fictício</button>
            <button className="btn" onClick={saveToMine}>Arquivar nos meus relatórios</button>
            <button className="btn" onClick={saveDraft}>Salvar rascunho</button>
            {hasDraft && <button className="btn" onClick={loadDraft}>Carregar rascunho</button>}
            <button className="btn perigo" onClick={clearAll}>Limpar</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>Importar JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
            <button className="btn" onClick={exportJson}>Exportar JSON</button>
            <button className="btn primario" onClick={exportPdf}>Exportar PDF</button>
            <button className="btn perigo" onClick={() => void sair()}>Sair</button>
          </div>
          )}
        </div>
      </header>

      {carregandoAuth ? (
        <main className="auth-wrap"><section className="auth-ficha" aria-label="Carregando">
          <div className="rotulo-auth">Triagem</div><h2>Conferindo a pulseira…</h2>
          <p>Vendo se já tem sessão aberta na tua conta.</p>
        </section></main>
      ) : !usuario ? (
        <main className="auth-wrap">
          <section className="auth-ficha" aria-label="Entrar ou criar conta">
            <div className="carimbo-auth">{modoAuth === "criar" ? "Novo prontuário" : "Triagem"}</div>
            <div className="rotulo-auth">Identificação do plantonista</div>
            <h2>{modoAuth === "criar" ? "Criar conta" : "Entrar nos teus relatórios"}</h2>
            <p>
              Cada conta tem os <strong>próprios relatórios isolados</strong>, sincronizados
              entre celular e PC — ninguém vê o prontuário do outro. Senha guardada só
              como hash com salt no servidor, nunca em texto puro.
            </p>
            <form className="auth-form" onSubmit={(e) => { e.preventDefault(); void enviarAuth(); }}>
              {modoAuth === "criar" && (
                <label className="campo"><span>Nome</span>
                  <input value={authForm.nome} required autoComplete="name" placeholder="Ex.: Victor"
                    onChange={(e) => setAuthForm({ ...authForm, nome: e.target.value })} /></label>
              )}
              <label className="campo"><span>E-mail</span>
                <input value={authForm.email} required type="email" autoComplete="email" placeholder="voce@exemplo.com"
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} /></label>
              <label className="campo"><span>Senha</span>
                <input value={authForm.senha} required type="password" minLength={8}
                  autoComplete={modoAuth === "criar" ? "new-password" : "current-password"}
                  placeholder="mínimo 8 caracteres"
                  onChange={(e) => setAuthForm({ ...authForm, senha: e.target.value })} /></label>
              {authErro && <p className="auth-erro" role="alert">{authErro}</p>}
              <button className="btn primario auth-botao" type="submit" disabled={enviandoAuth}>
                {enviandoAuth ? "Carimbando…" : modoAuth === "criar" ? "Criar conta e abrir meu prontuário" : "Entrar"}
              </button>
            </form>
            <button className="auth-troca" onClick={() => { setModoAuth(modoAuth === "criar" ? "entrar" : "criar"); setAuthErro(""); }}>
              {modoAuth === "criar" ? "Já tenho conta — entrar" : "Ainda não tenho conta — criar"}
            </button>
          </section>
        </main>
      ) : (
      <>
      <div className="pulseira" aria-label="Pulseira de classificação do incidente">
        <div className="pulseira-faixa">
          <div className={sevClass}><b>Triagem</b>{report.severity}</div>
          <div><b>Prontuário</b>{report.id || "—"}</div>
          <div><b>Status</b>{report.status}</div>
          <div><b>Checklist</b>{m.checklistDone}/{m.checklistTotal} itens</div>
          <div><b>Ações</b>{m.actionsDone}/{m.actionsTotal} concluídas</div>
          <div><b>Ficha preenchida: {pct}%</b><div className="barra"><i style={{ width: `${pct}%` }} /></div></div>
        </div>
      </div>

      <main className="grade">
        <div>
          <p className="recado" role="status">{notice}</p>
          {warnings.length > 0 ? (
            <div className="avisos"><b>Antes de exportar, confira:</b>
              <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          ) : (
            <div className="ok"><b>Ficha completa.</b> Nenhum aviso de validação — pode exportar o PDF.</div>
          )}

          <section className="cartao">
            <h2><span className="num">★</span> Meus relatórios ({saved.length})</h2>
            <p className="ajuda">Arquivados só na tua conta ({usuario.email}). Usa “Arquivar nos meus relatórios” lá em cima pra guardar a ficha atual.</p>
            {saved.length === 0
              ? <p className="ajuda">Nenhum relatório arquivado ainda, mano.</p>
              : <ul className="meus-relatorios">
                  {saved.map((entry) => (
                    <li key={entry.id}>
                      <div>
                        <b>{entry.report.title.trim() || "(sem título)"}</b>
                        <small>{entry.id} · {entry.report.severity} · arquivado em {new Date(entry.savedAt).toLocaleString("pt-BR")}</small>
                      </div>
                      <button className="btn pequeno" onClick={() => openSaved(entry)}>Abrir</button>
                      <button className="remover" onClick={() => deleteSaved(entry)}>apagar</button>
                    </li>
                  ))}
                </ul>}
          </section>

          <section className="cartao">
            <h2><span className="num">1</span> Identificação e triagem</h2>
            <p className="ajuda">Quem é o “paciente”: título claro, severidade honesta e as datas que contam a história.</p>
            <div className="duas">
              <label className="campo"><span>Código do incidente</span>
                <input value={report.id} onChange={(e) => set("id", e.target.value)} placeholder="INC-2026-001" /></label>
              <label className="campo"><span>Status</span>
                <select value={report.status} onChange={(e) => set("status", e.target.value as IncidentStatus)}>
                  {STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select></label>
            </div>
            <label className="campo"><span>Título</span>
              <input value={report.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Indisponibilidade do portal interno" /></label>
            <div className="duas">
              <label className="campo"><span>Severidade (triagem)</span>
                <select value={report.severity} onChange={(e) => set("severity", e.target.value as Severity)}>
                  {SEVERITIES.map((s) => <option key={s}>{s}</option>)}
                </select></label>
              <label className="campo"><span>Responsáveis</span>
                <input value={report.owners} onChange={(e) => set("owners", e.target.value)} placeholder="Coordenação, plantão, suporte…" /></label>
            </div>
            <div className="tres">
              <label className="campo"><span>Início</span>
                <input type="datetime-local" value={report.startedAt} onChange={(e) => set("startedAt", e.target.value)} /></label>
              <label className="campo"><span>Detecção</span>
                <input type="datetime-local" value={report.detectedAt} onChange={(e) => set("detectedAt", e.target.value)} /></label>
              <label className="campo"><span>Resolução</span>
                <input type="datetime-local" value={report.resolvedAt} onChange={(e) => set("resolvedAt", e.target.value)} /></label>
            </div>
            <label className="campo"><span>Resumo</span>
              <textarea value={report.summary} onChange={(e) => set("summary", e.target.value)} placeholder="O que aconteceu, em 3–5 linhas, para quem não acompanhou." /></label>
            <label className="campo"><span>Impacto</span>
              <textarea value={report.impact} onChange={(e) => set("impact", e.target.value)} placeholder="Quem foi afetado, por quanto tempo, houve perda ou vazamento de dados?" /></label>
            <label className="campo"><span>Sistemas afetados (separe por vírgula)</span>
              <input value={report.systems} onChange={(e) => set("systems", e.target.value)} placeholder="Portal, banco de dados, VPN" /></label>
          </section>

          <section className="cartao">
            <h2><span className="num">2</span> Linha do tempo</h2>
            <p className="ajuda">Eventos em ordem cronológica — a prévia e o PDF ordenam por data automaticamente.</p>
            {report.timeline.map((ev, i) => (
              <div className="item-lista" key={ev.id}>
                <div className="cab"><b>Evento {i + 1}</b>
                  <button className="remover" onClick={() => set("timeline", report.timeline.filter((x) => x.id !== ev.id))}>remover</button></div>
                <div className="duas">
                  <label className="campo"><span>Quando</span>
                    <input type="datetime-local" value={ev.at} onChange={(e) => set("timeline", report.timeline.map((x) => x.id === ev.id ? { ...x, at: e.target.value } : x))} /></label>
                  <label className="campo"><span>O que aconteceu</span>
                    <input value={ev.title} onChange={(e) => set("timeline", report.timeline.map((x) => x.id === ev.id ? { ...x, title: e.target.value } : x))} placeholder="Ex.: Detecção pelo monitoramento" /></label>
                </div>
                <label className="campo"><span>Detalhe</span>
                  <input value={ev.detail} onChange={(e) => set("timeline", report.timeline.map((x) => x.id === ev.id ? { ...x, detail: e.target.value } : x))} placeholder="Contexto curto do evento" /></label>
              </div>
            ))}
            <button className="btn pequeno" onClick={() => set("timeline", [...report.timeline, { id: uid("ev"), at: "", title: "", detail: "" }])}>+ Adicionar evento</button>
          </section>

          <section className="cartao">
            <h2><span className="num">3</span> Diagnóstico e tratamento</h2>
            <p className="ajuda">Causa raiz sem caça às bruxas: o que falhou no sistema/processo e como foi tratado.</p>
            {([
              ["rootCause", "Causa raiz", "Por que aconteceu de verdade (não só o sintoma)?"],
              ["evidence", "Evidências", "Logs, prints, hashes, registros de mudança — onde estão guardados?"],
              ["containment", "Contenção", "O que foi feito para parar o sangramento?"],
              ["eradication", "Erradicação", "Como a causa foi removida de vez?"],
              ["recovery", "Recuperação", "Como o serviço voltou e foi validado?"],
              ["lessons", "Lições aprendidas", "O que muda para não repetir?"],
            ] as const).map(([key, label, ph]) => (
              <label className="campo" key={key}><span>{label}</span>
                <textarea value={report[key]} onChange={(e) => set(key, e.target.value)} placeholder={ph} /></label>
            ))}
          </section>

          <section className="cartao">
            <h2><span className="num">4</span> Checklist de resposta</h2>
            <p className="ajuda">Marque o que já foi feito. Dá para acrescentar itens próprios da sua equipe.</p>
            {report.checklist.map((item) => (
              <label className={`check ${item.done ? "feito" : ""}`} key={item.id}>
                <input type="checkbox" checked={item.done}
                  onChange={(e) => set("checklist", report.checklist.map((x) => x.id === item.id ? { ...x, done: e.target.checked } : x))} />
                <span>{item.label}</span>
              </label>
            ))}
            <AddChecklist onAdd={(label) => set("checklist", [...report.checklist, { id: uid("chk"), label, done: false }])} />
          </section>

          <section className="cartao">
            <h2><span className="num">5</span> Ações de acompanhamento</h2>
            <p className="ajuda">Toda lição vira ação com dono e prazo — senão, é só boa intenção.</p>
            {report.actions.map((a, i) => (
              <div className="item-lista" key={a.id}>
                <div className="cab"><b>Ação {i + 1}</b>
                  <button className="remover" onClick={() => set("actions", report.actions.filter((x) => x.id !== a.id))}>remover</button></div>
                <label className="campo"><span>O que fazer</span>
                  <input value={a.title} onChange={(e) => set("actions", report.actions.map((x) => x.id === a.id ? { ...x, title: e.target.value } : x))} placeholder="Ex.: Exigir revisão por pares em mudanças" /></label>
                <div className="tres">
                  <label className="campo"><span>Responsável</span>
                    <input value={a.owner} onChange={(e) => set("actions", report.actions.map((x) => x.id === a.id ? { ...x, owner: e.target.value } : x))} /></label>
                  <label className="campo"><span>Prazo</span>
                    <input type="date" value={a.due} onChange={(e) => set("actions", report.actions.map((x) => x.id === a.id ? { ...x, due: e.target.value } : x))} /></label>
                  <label className="campo"><span>Status</span>
                    <select value={a.status} onChange={(e) => set("actions", report.actions.map((x) => x.id === a.id ? { ...x, status: e.target.value as ActionStatus } : x))}>
                      {ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select></label>
                </div>
              </div>
            ))}
            <button className="btn pequeno" onClick={() => set("actions", [...report.actions, { id: uid("acao"), title: "", owner: "", due: "", status: "Pendente" }])}>+ Adicionar ação</button>
          </section>
        </div>

        <div className="previa-wrap">
          <div className="previa-titulo">
            <h2>Prévia do prontuário</h2>
            <span className="meta" style={{ color: "var(--cinza)", fontSize: 13 }}>atualiza enquanto você digita</span>
          </div>
          <article className="ficha" aria-label="Prévia do relatório">
            <div className={`carimbo ${stampClass}`}>{report.severity}</div>
            <div className="rotulo">Relatório de incidente • {report.id || "sem código"}</div>
            <h3>{report.title.trim() || "(sem título)"}</h3>
            <div className="meta">
              Status: <b>{report.status}</b> • Início: {formatDateTime(report.startedAt)}<br />
              Detecção: {formatDateTime(report.detectedAt)} • Resolução: {formatDateTime(report.resolvedAt)}
            </div>
            <div className="metricas">
              <div className="metrica"><b>{formatDuration(m.detectionMinutes)}</b><span>até detectar</span></div>
              <div className="metrica"><b>{formatDuration(m.resolutionMinutes)}</b><span>resolução</span></div>
              <div className="metrica"><b>{formatDuration(m.totalMinutes)}</b><span>duração total</span></div>
            </div>

            <h4>Resumo</h4><PreviewText text={report.summary} />
            <h4>Impacto</h4><PreviewText text={report.impact} />
            <h4>Sistemas afetados</h4>
            {splitList(report.systems).length
              ? <ul>{splitList(report.systems).map((s) => <li key={s}>{s}</li>)}</ul>
              : <p className="vazio">— não preenchido</p>}
            <h4>Responsáveis</h4><PreviewText text={report.owners} />

            <h4>Linha do tempo</h4>
            <ol className="tl">
              {sortedTimeline(report.timeline).filter((e) => e.title.trim() || e.at).map((e) => (
                <li key={e.id}>
                  <div className="quando">{formatDateTime(e.at)}</div>
                  <div className="oque">{e.title.trim() || "(evento sem título)"}</div>
                  {e.detail.trim() && <div className="detalhe">{e.detail}</div>}
                </li>
              ))}
            </ol>

            <h4>Causa raiz</h4><PreviewText text={report.rootCause} />
            <h4>Evidências</h4><PreviewText text={report.evidence} />
            <h4>Contenção</h4><PreviewText text={report.containment} />
            <h4>Erradicação</h4><PreviewText text={report.eradication} />
            <h4>Recuperação</h4><PreviewText text={report.recovery} />
            <h4>Lições aprendidas</h4><PreviewText text={report.lessons} />

            <h4>Checklist de resposta ({m.checklistDone}/{m.checklistTotal})</h4>
            <ul>{report.checklist.map((c) => <li key={c.id}>{c.done ? "☑" : "☐"} {c.label}</li>)}</ul>

            <h4>Ações de acompanhamento</h4>
            {report.actions.some((a) => a.title.trim())
              ? <ul>{report.actions.filter((a) => a.title.trim()).map((a) => (
                  <li key={a.id}><b>{a.title}</b> — {a.owner.trim() || "sem responsável"}, prazo {formatDate(a.due)}, {a.status.toLowerCase()}</li>
                ))}</ul>
              : <p className="vazio">— nenhuma ação registrada</p>}
          </article>
        </div>
      </main>

      <footer className="rodape">
        Projeto de portfólio (Next.js + TypeScript). Conta no servidor com senha só como hash com salt;
        relatórios arquivados ficam na tua conta (banco privado) e sincronizam entre aparelhos,
        o rascunho fica neste navegador e o PDF/JSON são gerados localmente.
      </footer>
      </>
      )}
    </>
  );
}

function PreviewText({ text }: { text: string }) {
  return text.trim() ? <p>{text}</p> : <p className="vazio">— não preenchido</p>;
}

function AddChecklist({ onAdd }: { onAdd: (label: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
      <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Novo item do checklist…"
        style={{ flex: 1, border: "1.5px solid var(--linha)", borderRadius: 8, padding: "8px 11px" }}
        onKeyDown={(e) => { if (e.key === "Enter" && value.trim()) { onAdd(value.trim()); setValue(""); } }} />
      <button className="btn pequeno" onClick={() => { if (value.trim()) { onAdd(value.trim()); setValue(""); } }}>Adicionar</button>
    </div>
  );
}
