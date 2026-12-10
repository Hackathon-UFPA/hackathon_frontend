// lib/rascunhoLocal.ts — cópia do que a pessoa está digitando, no navegador (SES-03).
//
// O token não é renovado (RF09): se a sessão vence no meio de um formulário, a API responde
// 401 e o app volta ao login. Esta cópia sobrevive a isso, porque `clearSession()` só apaga a
// sessão. Ao voltar, a tela compara a cópia com o que está no servidor e oferece a mais nova.

const PREFIXO = "hk_rascunho:";

export interface RascunhoLocal<T> {
  dados: T;
  /** ISO, horário do navegador em que a cópia foi feita. */
  salvo_em: string;
}

function chave(nome: string) {
  return `${PREFIXO}${nome}`;
}

export function salvarRascunhoLocal<T>(nome: string, dados: T): void {
  try {
    const valor: RascunhoLocal<T> = { dados, salvo_em: new Date().toISOString() };
    localStorage.setItem(chave(nome), JSON.stringify(valor));
  } catch {
    /* armazenamento cheio ou bloqueado: segue sem cópia */
  }
}

export function lerRascunhoLocal<T>(nome: string): RascunhoLocal<T> | null {
  try {
    const bruto = localStorage.getItem(chave(nome));
    if (!bruto) return null;
    const lido = JSON.parse(bruto) as RascunhoLocal<T>;
    return lido && typeof lido === "object" && "dados" in lido ? lido : null;
  } catch {
    return null;
  }
}

export function apagarRascunhoLocal(nome: string): void {
  try {
    localStorage.removeItem(chave(nome));
  } catch {
    /* nada a apagar */
  }
}

/** A cópia local vale mais que a do servidor quando foi feita depois dela (ou o servidor não tem data). */
export function copiaLocalMaisNova(salvoEm: string, servidorEm?: string | null): boolean {
  if (!servidorEm) return true;
  const servidor = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(servidorEm) ? servidorEm : `${servidorEm}Z`).getTime();
  const local = new Date(salvoEm).getTime();
  return Number.isNaN(servidor) || local > servidor;
}

/** Compara só os campos do formulário (ignora datas e ids). */
export function mesmoConteudo(a: Record<string, unknown>, b: Record<string, unknown>, campos: string[]): boolean {
  const normal = (v: unknown) => (v === null || v === undefined ? "" : Array.isArray(v) ? JSON.stringify([...v].sort()) : String(v));
  return campos.every((c) => normal(a[c]) === normal(b[c]));
}
