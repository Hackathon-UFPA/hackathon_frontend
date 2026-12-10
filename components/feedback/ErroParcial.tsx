"use client";

import { RotateCcw, WifiOff } from "lucide-react";
import { ApiError } from "@/lib/api";

/**
 * Erro de UMA seção da página (Módulo A: erros parciais). Diferente do ApiErrorAlert, não
 * domina a tela: diz o que não carregou e oferece tentar de novo, enquanto o resto da página
 * continua utilizável.
 */
export default function ErroParcial({
  oQue,
  erro,
  onTentarDeNovo,
  complemento,
}: {
  /** O que não carregou, no plural ou singular natural: "os temas", "a rubrica". */
  oQue: string;
  erro: unknown;
  onTentarDeNovo: () => void;
  /** Frase extra, ex.: o que a página mostra no lugar. */
  complemento?: string;
}) {
  const semConexao = erro instanceof ApiError && erro.status === 0;
  const servidor = erro instanceof ApiError && erro.status >= 500;
  const motivo = semConexao
    ? "Sem conexão com o servidor."
    : servidor
      ? "O servidor não respondeu como esperado."
      : erro instanceof Error && erro.message
        ? erro.message
        : "Algo falhou ao buscar os dados.";

  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/80 p-4 text-sm sm:flex-row sm:items-center">
      <WifiOff className="hidden h-5 w-5 shrink-0 text-amber-700 sm:block" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-gray-700">
        <span className="font-semibold text-gray-900">Não foi possível carregar {oQue}.</span> {motivo}
        {complemento ? ` ${complemento}` : ""}
      </p>
      <button
        type="button"
        onClick={onTentarDeNovo}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-600 cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Tentar de novo
      </button>
    </div>
  );
}
