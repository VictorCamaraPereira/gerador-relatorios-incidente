import { describe, expect, it } from "vitest";
import {
  AuthError, buscarDados, coletarRelatoriosLegados, currentUser, dataKey,
  login, logout, migrateLegacy, register, salvarDadosRemotos,
  type StorageLike,
} from "../lib/auth";

// API de mentirinha fiel: o fetch do cliente cai direto no núcleo do
// banco (mesmo código da Vercel) com backend em memória e jar de
// cookie — dá pra simular cold start e troca de aparelho.
import { CONFIG_BANCO, criarBanco, type BackendBanco, type EstadoBanco } from "../lib/banco";

class BackendMemoria implements BackendBanco {
  nome = "memoria";
  persistente = true;
  documento: string | null = null;
  seq = 0;
  async carregar() {
    return this.documento === null
      ? null
      : { estado: JSON.parse(this.documento) as EstadoBanco, etag: `etag-${this.seq}` };
  }
  async salvar(estado: EstadoBanco) {
    this.documento = JSON.stringify(estado);
    this.seq++;
  }
}

function instalarApi() {
  const backend = new BackendMemoria();
  const banco = criarBanco(CONFIG_BANCO, backend);
  let cookie = "";
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const resposta = await banco.processar({
      metodo: init?.method ?? "GET",
      rota: String(url).replace(/^\/api\//, ""),
      corpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      cookie: cookie || null,
    });
    if (resposta.setCookie) {
      cookie = resposta.setCookie.includes("Max-Age=0") ? "" : resposta.setCookie.split(";")[0];
    }
    return {
      ok: resposta.status >= 200 && resposta.status < 300,
      status: resposta.status,
      json: async () => resposta.corpo,
    } as Response;
  }) as typeof fetch;
  return { backend, trocarAparelho: () => { cookie = ""; } };
}

function memoryStorage(): StorageLike & { dump(): string; mapa: Map<string, string> } {
  const mapa = new Map<string, string>();
  return {
    mapa,
    getItem: (k) => mapa.get(k) ?? null,
    setItem: (k, v) => void mapa.set(k, v),
    removeItem: (k) => void mapa.delete(k),
    dump: () => [...mapa.values()].join("\n"),
  };
}

describe("auth no servidor (conta + login)", () => {
  it("cria conta, entra automaticamente e nunca guarda a senha em texto puro", async () => {
    const { backend } = instalarApi();
    const user = await register("Victor", "Victor@Exemplo.com", "senha-forte-123");
    expect(user.email).toBe("victor@exemplo.com");
    expect(user.name).toBe("Victor");
    expect(backend.documento).not.toContain("senha-forte-123");
    expect((await currentUser())?.id).toBe(user.id);
  });

  it("rejeita e-mail duplicado, e-mail inválido e senha curta", async () => {
    instalarApi();
    await register("Ana", "ana@exemplo.com", "senha-forte-123");
    await expect(register("Outra", "ANA@exemplo.com", "outra-senha-123")).rejects.toThrow(AuthError);
    await expect(register("Bia", "sem-arroba", "senha-forte-123")).rejects.toThrow(/E-mail inválido/);
    await expect(register("Bia", "bia@exemplo.com", "curta")).rejects.toThrow(/8 a 128/);
  });

  it("login com senha errada ou e-mail inexistente falha com erro genérico", async () => {
    instalarApi();
    await register("Ana", "ana@exemplo.com", "senha-forte-123");
    await logout();
    await expect(login("ana@exemplo.com", "senha-errada-123")).rejects.toThrow("E-mail ou senha não conferem.");
    await expect(login("ninguem@exemplo.com", "senha-errada-123")).rejects.toThrow("E-mail ou senha não conferem.");
    expect((await login("ana@exemplo.com", "senha-forte-123")).email).toBe("ana@exemplo.com");
  });

  it("relatórios arquivados sincronizam entre aparelhos e isolam por conta", async () => {
    const { trocarAparelho } = instalarApi();
    await register("Ana", "ana@exemplo.com", "senha-forte-123");
    await salvarDadosRemotos({ relatorios: [{ id: "r1", titulo: "segredo da Ana" }] });
    await logout();
    await register("Bia", "bia@exemplo.com", "senha-forte-456");
    expect(await buscarDados()).toBeNull();
    await logout();
    trocarAparelho();
    await login("ana@exemplo.com", "senha-forte-123");
    expect(await buscarDados()).toEqual({ relatorios: [{ id: "r1", titulo: "segredo da Ana" }] });
  });
});

describe("rascunho local e migração do legado", () => {
  it("rascunho fica em chave local isolada por usuário", () => {
    const s = memoryStorage();
    s.setItem(dataKey("ana", "rascunho"), "rascunho da Ana");
    expect(dataKey("bia", "rascunho")).not.toBe(dataKey("ana", "rascunho"));
    expect(s.getItem(dataKey("bia", "rascunho"))).toBeNull();
  });

  it("dado legado (pré-login) migra só pra primeira conta e some da chave antiga", () => {
    const s = memoryStorage();
    s.setItem("gerador-relatorios-incidente:rascunho:v1", JSON.stringify([{ titulo: "antigo" }]));
    expect(migrateLegacy(s, "gerador-relatorios-incidente:rascunho:v1", "ana", "rascunho")).toBe(true);
    expect(s.getItem("gerador-relatorios-incidente:rascunho:v1")).toBeNull();
    expect(s.getItem(dataKey("ana", "rascunho"))).toContain("antigo");
    expect(migrateLegacy(s, "gerador-relatorios-incidente:rascunho:v1", "bia", "rascunho")).toBe(false);
  });

  it("relatórios legados sobem pro banco e o rascunho vai pra chave nova", () => {
    const s = memoryStorage();
    s.setItem("gerador-relatorios-incidente:users:v1",
      JSON.stringify([{ id: "velho1", email: "ana@exemplo.com" }]));
    s.setItem(dataKey("velho1", "relatorios"), JSON.stringify([{ id: "r1" }]));
    s.setItem(dataKey("velho1", "rascunho"), "meu rascunho");
    const achados = coletarRelatoriosLegados(s, "ANA@exemplo.com", "novo1");
    expect(achados).toEqual([{ id: "r1" }]);
    expect(s.getItem(dataKey("novo1", "rascunho"))).toBe("meu rascunho");
    expect(s.getItem("gerador-relatorios-incidente:users:v1")).toBeNull();
    expect(s.getItem(dataKey("velho1", "relatorios"))).toBeNull();
  });
});
