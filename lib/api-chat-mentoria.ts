// lib/api-chat-mentoria.ts — Chat privado entre equipe e mentor (BE-S6-05).
//
// Contrato: docs/chat-mentoria.md do backend.
// - Mensagens são imutáveis; o autor vem do JWT.
// - O envio aceita Idempotency-Key: repetir a mesma chave e conteúdo devolve a mensagem já criada.
// - A paginação usa cursor por `seq`:
//   - `antesde`: mensagens anteriores.
//   - `depoisde`: polling de mensagens novas.
// - A leitura avança o ponteiro até `ate_seq`.

import { request } from "./api";

export const LIMITE_TEXTO_MENSAGEM = 2000;

export interface MensagemChat {
  id: string;
  seq: number;
  equipe_id: string;
  autor_id: string;
  autor_nome: string | null;
  texto: string;
  criado_em: string;
}

export interface PaginaMensagens {
  mensagens: MensagemChat[];
  /** Último `seq` retornado; use em `depoisde` para polling. */
  ultimo_seq?: number | null;
}

export interface NaoLidasChat {
  nao_lidas: number;
  ultimo_seq?: number | null;
}

export interface ResumoChatEquipe {
  equipe_id: string;
  equipe_nome: string | null;
  nao_lidas: number;
  ultima_mensagem_em: string | null;
  ultimo_seq?: number | null;
}

export interface ResumoChat {
  total: number;
  equipes: ResumoChatEquipe[];
}

const base = (equipeId: string) => `/equipes/${equipeId}/mentoria/chat`;

export const chatMentoria = {
  listar: (
    equipeId: string,
    q: { limite?: number; antesde?: number; depoisde?: number } = {}
  ) =>
    request<PaginaMensagens>(`${base(equipeId)}/mensagens`, {
      query: {
        limite: q.limite ?? 50,
        antesde: q.antesde,
        depoisde: q.depoisde,
      },
    }),

  enviar: (equipeId: string, texto: string, chave: string) =>
    request<MensagemChat>(`${base(equipeId)}/mensagens`, {
      method: "POST",
      body: { texto: texto.trim() },
      headers: { "Idempotency-Key": chave },
    }),

  marcarLido: (equipeId: string, ateSeq?: number) =>
    request<void>(`${base(equipeId)}/leitura`, {
      method: "POST",
      body: ateSeq ? { ate_seq: ateSeq } : {},
    }),

  naoLidas: (equipeId: string) =>
    request<NaoLidasChat>(`${base(equipeId)}/nao-lidas`),

  resumo: () => request<ResumoChat>("/me/mentoria/chat/resumo"),
};

/** Erro de validação do texto, ou null se válido. */
export function erroTextoMensagem(texto: string): string | null {
  const t = texto.trim();
  if (!t) return "Escreva uma mensagem.";
  if (t.length > LIMITE_TEXTO_MENSAGEM) {
    return `A mensagem pode ter até ${LIMITE_TEXTO_MENSAGEM.toLocaleString(
      "pt-BR"
    )} caracteres.`;
  }
  return null;
}

/** Gera uma chave de idempotência simples para o envio. */
export function novaChaveMensagem(): string {
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}