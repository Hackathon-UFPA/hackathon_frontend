// lib/api-convites.ts — Reenvio e correção de convite pendente (BE-S5-06).
//
// Contrato: docs/cadastro-equipe-integrantes.md do backend ("Reenvio e correção de convite
// pendente"). Só o líder técnico usa, com a equipe EM_FORMACAO e as inscrições abertas.

import { request, type Convite } from "./api";

/** `ConviteResponse` com os campos que a BE-S5-06 acrescentou. */
export type ConviteComReenvio = Convite & {
  /** Quantas vezes o aviso foi renovado (reenvio ou troca de e-mail). */
  reenvios?: number;
  /**
   * Quando o reenvio simples volta a valer (só o intervalo mínimo). Data passada = já pode.
   * `null` = limite de renovações esgotado, ou convite que não está mais pendente.
   */
  proximo_reenvio_em?: string | null;
};

export type CorrecaoConvite = { nome?: string; email?: string };

export const convitesLider = {
  listar: (equipeId: string) => request<ConviteComReenvio[]>(`/equipes/${equipeId}/convites`),
  /** 429 com Retry-After se pedido antes do intervalo; 409 se o limite acabou. */
  reenviar: (conviteId: string) =>
    request<ConviteComReenvio>(`/convites/${conviteId}/reenviar`, { method: "POST" }),
  /** Só nome: não envia nada. Trocar o e-mail invalida o link antigo e envia um novo. */
  corrigir: (conviteId: string, dados: CorrecaoConvite) =>
    request<ConviteComReenvio>(`/convites/${conviteId}`, { method: "PATCH", body: dados }),
};

/* ───────────────────────────── Regras puras (testadas) ───────────────────────────── */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Data com ou sem fuso (sem fuso = UTC, como o backend). */
function instante(iso: string): number {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).getTime();
}

export type EstadoReenvio =
  | { tipo: "desconhecido" } // ainda sem os dados do convite
  | { tipo: "liberado" }
  | { tipo: "aguardando"; faltaMs: number }
  | { tipo: "esgotado" };

/** O que o botão "Reenviar" deve mostrar agora. */
export function estadoReenvio(convite: ConviteComReenvio | undefined, agora: number): EstadoReenvio {
  if (!convite || convite.proximo_reenvio_em === undefined) return { tipo: "desconhecido" };
  if (convite.proximo_reenvio_em === null) return { tipo: "esgotado" };
  const falta = instante(convite.proximo_reenvio_em) - agora;
  return falta > 0 ? { tipo: "aguardando", faltaMs: falta } : { tipo: "liberado" };
}

/** "4 min", "45 s" — arredonda para cima, para nunca liberar antes do servidor. */
export function formatarEspera(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.ceil(s / 60)} min`;
}

/**
 * Monta o corpo do PATCH só com o que mudou. Devolve `erro` para mostrar no formulário,
 * ou `corpo = null` quando nada mudou (não chama a API).
 */
export function montarCorrecao(
  original: { nome: string; email: string },
  nome: string,
  email: string
): { corpo: CorrecaoConvite | null; erro: string | null; trocaEmail: boolean } {
  const n = nome.trim();
  const e = email.trim().toLowerCase();
  if (!n) return { corpo: null, erro: "Informe o nome.", trocaEmail: false };
  if (n.length > 255) return { corpo: null, erro: "O nome pode ter até 255 caracteres.", trocaEmail: false };
  if (!EMAIL.test(e)) return { corpo: null, erro: "Informe um e-mail válido.", trocaEmail: false };
  const corpo: CorrecaoConvite = {};
  if (n !== original.nome.trim()) corpo.nome = n;
  const trocaEmail = e !== original.email.trim().toLowerCase();
  if (trocaEmail) corpo.email = e;
  return { corpo: Object.keys(corpo).length ? corpo : null, erro: null, trocaEmail };
}