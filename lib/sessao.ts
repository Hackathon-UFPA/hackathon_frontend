// lib/sessao.ts — regras de navegação da sessão, num lugar só (SES-01, SES-02).
//
// - Para onde cada perfil vai depois de entrar.
// - Como mandar para o login sem perder a página onde a pessoa estava (`?next=`).
// - Como validar o `next`, para ele não virar redirecionamento aberto.
// Os clientes HTTP (lib/api*.ts) usam `irParaLogin` quando a API responde 401.

import type { PapelUsuario } from "./api";

/** Tela inicial de cada perfil depois do login (e quando o perfil não pode ver uma página). */
export function rotaInicial(papel: PapelUsuario): string {
  if (papel === "ORGANIZADOR" || papel === "COMITE_CIENTIFICO" || papel === "DEV") return "/admin";
  if (papel === "PARTICIPANTE") return "/equipe";
  if (papel === "MENTOR") return "/mentor";
  if (papel === "COMITE_TECNICO") return "/comite-tecnico";
  return "/";
}

/** Só aceita caminhos internos ("/..."), nunca "//host" nem URL absoluta. */
export function destinoSeguro(next: string | null | undefined): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
}

/** Caminho atual com a query, para voltar a ele depois do login. */
export function caminhoAtual(): string {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
}

/** Motivos que o login sabe explicar. */
export type MotivoLogin = "sessao" | "entrar";

/** `/login?next=<onde estava>&motivo=...` */
export function urlDeLogin(motivo: MotivoLogin = "entrar", destino = caminhoAtual()): string {
  const params = new URLSearchParams();
  const next = destinoSeguro(destino);
  if (next && !next.startsWith("/login")) params.set("next", next);
  if (motivo === "sessao") params.set("motivo", "sessao");
  const qs = params.toString();
  return `/login${qs ? `?${qs}` : ""}`;
}

/**
 * Sessão vencida ou recusada (401) fora de um componente: recarrega no login, guardando a
 * página atual. Os rascunhos salvos no navegador (lib/rascunhoLocal.ts) continuam lá.
 */
export function irParaLogin(motivo: MotivoLogin = "sessao"): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/login")) return;
  // Fora de componente não há router: navegação completa, como antes.
  window.location.href = urlDeLogin(motivo);
}

/** Avisado quando a sessão deste navegador muda (entrar, sair, vencer). */
export const EVENTO_SESSAO = "hk:sessao-alterada";
