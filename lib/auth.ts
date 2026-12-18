/**
 * Conta + login no servidor (banco em Blob privado): relatórios
 * arquivados sincronizam entre aparelhos, isolados por conta.
 * O rascunho continua local (é rascunho, mora neste navegador,
 * numa chave por usuário — ver dataKey).
 */
// Cliente da API do banco (Blob privado no servidor — ver api/banco.ts
// ou lib/banco.ts). Conta, sessão e dados por conta moram no servidor
// e sincronizam entre aparelhos; o navegador só guarda o cookie
// HttpOnly da sessão (nem o JS lê) e, no máximo, preferência/rascunho
// no localStorage.

export interface RespostaApi<T> {
  ok: boolean;
  status: number;
  corpo: T & { erros?: string[] };
}

export async function chamarApi<T>(
  rota: string,
  metodo: string,
  corpo?: unknown,
): Promise<RespostaApi<T>> {
  const resposta = await fetch(`/api/${rota}`, {
    method: metodo,
    credentials: "same-origin",
    headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  let dados: T & { erros?: string[] };
  try {
    dados = (await resposta.json()) as T & { erros?: string[] };
  } catch {
    dados = { erros: ["Resposta estranha do servidor. Tenta de novo, mano."] } as T & { erros?: string[] };
  }
  return { ok: resposta.ok, status: resposta.status, corpo: dados };
}

const ERRO_REDE = "Sem conexão com o servidor. Confere a internet e tenta de novo, mano.";

/** Dados da conta logada no banco (null = conta nova, ainda sem dados). */
export async function buscarDados<T>(): Promise<T | null> {
  const { ok, corpo } = await chamarApi<{ dados: T | null }>("dados", "GET");
  if (!ok) throw new Error(corpo.erros?.[0] ?? ERRO_REDE);
  return corpo.dados;
}

/** Grava os dados da conta logada no banco (sincroniza entre aparelhos). */
export async function salvarDadosRemotos(dados: unknown): Promise<void> {
  const { ok, corpo } = await chamarApi<{ ok: boolean }>("dados", "PUT", { dados });
  if (!ok) throw new Error(corpo.erros?.[0] ?? ERRO_REDE);
}

// Salvamento com debounce: digitar/mexer não vira uma gravação por
// tecla; flushSalvarDados() garante o envio antes de sair da conta.
let timerSalvar: ReturnType<typeof setTimeout> | null = null;
let dadosPendentes: unknown;
let temPendente = false;
let ultimoErroSalvar: Error | null = null;

export function agendarSalvarDados(dados: unknown): void {
  dadosPendentes = dados;
  temPendente = true;
  if (timerSalvar) clearTimeout(timerSalvar);
  timerSalvar = setTimeout(() => { void flushSalvarDados().catch(() => {}); }, 600);
}

export async function flushSalvarDados(): Promise<void> {
  if (timerSalvar) { clearTimeout(timerSalvar); timerSalvar = null; }
  if (!temPendente) {
    if (ultimoErroSalvar) { const e = ultimoErroSalvar; ultimoErroSalvar = null; throw e; }
    return;
  }
  const dados = dadosPendentes;
  temPendente = false;
  dadosPendentes = undefined;
  try {
    await salvarDadosRemotos(dados);
    ultimoErroSalvar = null;
  } catch (e) {
    ultimoErroSalvar = e instanceof Error ? e : new Error(ERRO_REDE);
    throw ultimoErroSalvar;
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export class AuthError extends Error {}

const NS = "gerador-relatorios-incidente";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateCredentials(name: string | null, email: string, password: string): void {
  if (name !== null && (name.trim().length < 2 || name.trim().length > 80)) throw new AuthError("Informe seu nome (de 2 a 80 letras).");
  if (normalizeEmail(email).length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email)))
    throw new AuthError("E-mail inválido. Confere aí, mano.");
  if (password.length < 8 || password.length > 128) throw new AuthError("Senha precisa ter de 8 a 128 caracteres.");
}

/** Chave local do rascunho, isolada por usuário: `...:u:<userId>:rascunho`. */
export function dataKey(userId: string, suffix: string): string {
  return `${NS}:u:${userId}:${suffix}`;
}

interface UsuarioApi { id: string; nome: string; email: string; criadoEm: string }
const paraPublico = (u: UsuarioApi): PublicUser => ({ id: u.id, name: u.nome, email: u.email, createdAt: u.criadoEm });

async function pedirConta(rota: string, corpo: unknown): Promise<PublicUser> {
  let resposta;
  try {
    resposta = await chamarApi<{ usuario: UsuarioApi }>(rota, "POST", corpo);
  } catch {
    throw new AuthError("Sem conexão com o servidor. Confere a internet e tenta de novo, mano.");
  }
  if (!resposta.ok) throw new AuthError(resposta.corpo.erros?.[0] ?? "Não deu pra entrar.");
  return paraPublico(resposta.corpo.usuario);
}

/** Cria a conta no servidor e já entra logado. */
export async function register(name: string, email: string, password: string): Promise<PublicUser> {
  validateCredentials(name, email, password);
  return pedirConta("auth/cadastro", { nome: name.trim(), email: normalizeEmail(email), senha: password });
}

/** Login no servidor. Erro genérico: não entrega se o e-mail existe. */
export async function login(email: string, password: string): Promise<PublicUser> {
  return pedirConta("auth/login", { email: normalizeEmail(email), senha: password });
}

/** Usuário da sessão vigente (cookie conferido no servidor), ou null. */
export async function currentUser(): Promise<PublicUser | null> {
  try {
    const { ok, corpo } = await chamarApi<{ usuario: UsuarioApi | null }>("auth/eu", "GET");
    return ok && corpo.usuario ? paraPublico(corpo.usuario) : null;
  } catch {
    return null;
  }
}

/** Encerra a sessão no servidor (relatórios continuam guardados na conta). */
export async function logout(): Promise<void> {
  try { await chamarApi("auth/sair", "POST", {}); } catch { /* sessão expira sozinha */ }
}

/** Move um dado local legado (pré-login) pra chave do usuário, uma vez só. */
export function migrateLegacy(
  storage: StorageLike,
  legacyKey: string,
  userId: string,
  suffix: string,
): boolean {
  const destino = dataKey(userId, suffix);
  if (storage.getItem(destino)) return false;
  const legado = storage.getItem(legacyKey);
  if (!legado) return false;
  storage.setItem(destino, legado);
  storage.removeItem(legacyKey);
  return true;
}

/**
 * Migração do aparelho: relatórios arquivados legados (localStorage,
 * pré-banco) da conta com este e-mail, pra subir pro banco na
 * primeira entrada; o rascunho legado vai pra chave local do novo id.
 * Apaga as chaves legadas de contas/sessões/relatórios.
 */
export function coletarRelatoriosLegados(
  storage: StorageLike,
  email: string,
  novoUsuarioId: string,
): unknown {
  try {
    const bruto = storage.getItem(`${NS}:users:v1`);
    const usuarios = bruto ? (JSON.parse(bruto) as unknown) : [];
    let achados: unknown = null;
    if (Array.isArray(usuarios)) {
      for (const u of usuarios as { id?: unknown; email?: unknown }[]) {
        if (typeof u?.id !== "string") continue;
        if (typeof u.email === "string" && normalizeEmail(u.email) === normalizeEmail(email)) {
          const relatorios = storage.getItem(dataKey(u.id, "relatorios"));
          if (relatorios) { try { achados = JSON.parse(relatorios); } catch { achados = null; } }
          const rascunho = storage.getItem(dataKey(u.id, "rascunho"));
          if (rascunho && !storage.getItem(dataKey(novoUsuarioId, "rascunho"))) {
            storage.setItem(dataKey(novoUsuarioId, "rascunho"), rascunho);
          }
          storage.removeItem(dataKey(u.id, "rascunho"));
        }
        storage.removeItem(dataKey(u.id, "relatorios"));
      }
    }
    storage.removeItem(`${NS}:users:v1`);
    storage.removeItem(`${NS}:sessions:v1`);
    storage.removeItem(`${NS}:session-token:v1`);
    return achados;
  } catch {
    return null;
  }
}
