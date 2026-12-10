"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type EstadoCarga = "carregando" | "ok" | "erro";

export interface Carga<T> {
  estado: EstadoCarga;
  dados: T | null;
  erro: unknown;
  /** Busca de novo (botão "Tentar de novo"). */
  recarregar: () => void;
}

/**
 * Carga independente de uma seção (Módulo A: erros parciais). Cada seção da página tem o seu
 * estado: se uma chamada falha, só aquela seção mostra o erro, com como tentar de novo, e o resto
 * da página continua de pé. `buscar` deve devolver null quando "não existe" é um resultado normal
 * (ex.: 404 de conteúdo ainda não publicado).
 */
export function useCarga<T>(buscar: (() => Promise<T>) | null): Carga<T> {
  const [estado, setEstado] = useState<EstadoCarga>("carregando");
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  // Descarta respostas atrasadas de uma busca anterior.
  const rodada = useRef(0);

  const executar = useCallback(() => {
    if (!buscar) return;
    const minha = ++rodada.current;
    buscar()
      .then((d) => {
        if (minha !== rodada.current) return;
        setDados(d);
        setErro(null);
        setEstado("ok");
      })
      .catch((e: unknown) => {
        if (minha !== rodada.current) return;
        setErro(e);
        setEstado("erro");
      });
  }, [buscar]);

  useEffect(() => {
    executar();
  }, [executar]);

  const recarregar = useCallback(() => {
    setEstado("carregando");
    executar();
  }, [executar]);

  return { estado, dados, erro, recarregar };
}
