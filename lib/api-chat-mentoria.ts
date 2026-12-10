// lib/api-chat-mentoria.ts — Chat privado entre equipe e mentor (BE-S6-05).

import { request } from "./api";

export const LIMITE_TEXTO_MENSAGEM = 2000;

export interface MensagemChat {
  seq: number;
  autor_nome: string | null;
  minha: boolean;
  conteudo: string;
  criado_em: string;
}

export interface NaoLidasChat {
  nao_lidas: number;
  ultima_seq: number;
}

export interface MarcoChat {
  id: string;
  titulo: string;
  data_limite: string;
  tipo?: "PARCIAL" | "FINAL";
}

export interface ResumoChatEquipe {
  equipe_id: string;
  equipe_nome: string | null;
  nao_lidas: number;
  ultima_mensagem_em: string | null;
  ultima_seq: number;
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
    request<MensagemChat[]>(`${base(equipeId)}/mensagens`, {
      query: {
        limite: q.limite ?? 50,
        antesde: q.antesde,
        depoisde: q.depoisde,
      },
    }),

  enviar: (equipeId: string, texto: string) =>
    request<MensagemChat>(`${base(equipeId)}/mensagens`, {
      method: "POST",
      body: {
        conteudo: texto.trim(),
      },
    }),

  marcarLido: (equipeId: string, ateSeq?: number) =>
    request<void>(`${base(equipeId)}/leitura`, {
      method: "POST",
      body: ateSeq ? { ate_seq: ateSeq } : {},
    }),

  naoLidas: (equipeId: string) =>
    request<NaoLidasChat>(`${base(equipeId)}/nao-lidas`),

  resumo: () => request<ResumoChat>("/me/mentoria/chat/resumo"),

  marcos: (hackathonId: string) =>
    request<MarcoChat[]>(`/hackathons/${hackathonId}/mentoria/marcos`, {
      query: { limite: 100 },
    }),
};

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