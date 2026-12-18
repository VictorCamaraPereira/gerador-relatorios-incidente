// API do banco: conta/login/dados por conta no Blob privado (lib/banco.ts).
import { CONFIG_BANCO, criarBanco } from "@/lib/banco";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const banco = criarBanco(CONFIG_BANCO);

async function atender(req: Request, ctx: { params: Promise<{ rota: string[] }> }) {
  const { rota } = await ctx.params;
  let corpo: unknown;
  if (req.method !== "GET") {
    try { corpo = await req.json(); } catch { corpo = undefined; }
  }
  const resposta = await banco.processar({
    metodo: req.method,
    rota: rota.join("/"),
    corpo,
    cookie: req.headers.get("cookie"),
    seguro: new URL(req.url).protocol === "https:",
  });
  return Response.json(resposta.corpo, {
    status: resposta.status,
    headers: resposta.setCookie ? { "Set-Cookie": resposta.setCookie } : undefined,
  });
}

export const GET = atender;
export const POST = atender;
export const PUT = atender;
