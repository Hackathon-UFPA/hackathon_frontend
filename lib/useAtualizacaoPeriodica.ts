"use client";

import { useEffect, useRef } from "react";

/**
 * Chama `atualizar` de tempos em tempos e quando a pessoa volta para a aba (NOT-01).
 * - Com a aba escondida não consulta nada: economiza rede e bateria.
 * - Ao voltar (foco ou aba visível) atualiza na hora, se a última consulta tiver mais de `minimoMs`.
 * Não chama na montagem: a tela faz a primeira carga do jeito dela.
 */
export function useAtualizacaoPeriodica(
  atualizar: () => void,
  { intervaloMs = 60_000, minimoMs = 10_000, ativo = true }: { intervaloMs?: number; minimoMs?: number; ativo?: boolean } = {}
) {
  // A função mais recente, sem reiniciar o relógio a cada render.
  const fn = useRef(atualizar);
  useEffect(() => {
    fn.current = atualizar;
  }, [atualizar]);

  useEffect(() => {
    if (!ativo) return;
    let ultima = Date.now();
    const rodar = () => {
      ultima = Date.now();
      fn.current();
    };
    const tique = window.setInterval(() => {
      if (document.visibilityState === "visible") rodar();
    }, intervaloMs);
    const aoVoltar = () => {
      if (document.visibilityState === "visible" && Date.now() - ultima >= minimoMs) rodar();
    };
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearInterval(tique);
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [ativo, intervaloMs, minimoMs]);
}
