// Regras de texto dos formulários, iguais às do backend (app/validations/texto.py).
//
// Nome de pessoa, organização, equipe ou hackathon precisa ter ao menos uma letra:
// "12345" é recusado, "Hackathon 2026" é aceito. A API recusa do mesmo jeito (422); aqui o
// navegador avisa antes de enviar.

import type React from "react";

export const LIMITE = {
  NOME: 255,
  TEXTO: 255,
  BUSCA: 100,
  EMAIL: 254,
  URL: 2048,
  MOTIVO: 1000,
  MENSAGEM: 2000,
  TEXTO_LONGO: 5000,
  DESCRICAO_PROPOSTA: 10000,
  BASES_DADOS: 2000,
} as const;

export const MENSAGEM_NOME_SEM_LETRA =
  "Use pelo menos uma letra: o nome não pode ter só números ou símbolos.";

export const temLetra = (valor: string) => /\p{L}/u.test(valor);

/**
 * Props para um <input> de nome: limite de tamanho e exigência de ao menos uma letra.
 * Uso: <input {...campoNome} value={...} onChange={...} />. Campo vazio continua a cargo
 * do `required` de cada formulário.
 */
export const campoNome = {
  maxLength: LIMITE.NOME,
  pattern: ".*\\p{L}.*",
  title: MENSAGEM_NOME_SEM_LETRA,
  onInvalid: (e: React.InvalidEvent<HTMLInputElement>) => {
    if (e.currentTarget.validity.patternMismatch) {
      e.currentTarget.setCustomValidity(MENSAGEM_NOME_SEM_LETRA);
    }
  },
  onInput: (e: React.FormEvent<HTMLInputElement>) => e.currentTarget.setCustomValidity(""),
};
