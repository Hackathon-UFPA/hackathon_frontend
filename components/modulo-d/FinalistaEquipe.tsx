// components/modulo-d/FinalistaEquipe.tsx
"use client";

import { useEffect, useState } from "react";
import { Award, CalendarClock, ExternalLink, MapPin } from "lucide-react";
import { ApiError } from "@/lib/api";
import { dataHora } from "@/components/mentores/ui";
import {
  ehLinkHttps,
  finalistaEquipe,
  ROTULO_FORMATO_APRESENTACAO,
  type FinalistaEquipe as DadosFinalista,
} from "@/lib/api-finalistas";

/**
 * Apresentação da final para a equipe (BE-S7-01).
 * Antes da seleção dos finalistas não mostra nada. Depois, mostra a convocação
 * (data, formato, local ou link) ou avisa que a equipe não foi selecionada.
 */
export function FinalistaEquipe({ equipeId }: { equipeId: string }) {
  const [dados, setDados] = useState<DadosFinalista | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    finalistaEquipe
      .obter(equipeId)
      .then((d) => vivo && setDados(d))
      .catch((e: unknown) => {
        if (!vivo) return;
        // 403/404: sem acesso à equipe; a aba já trata isso no resultado final.
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return;
        setErro(e instanceof Error ? e.message : "Não foi possível consultar a apresentação da final.");
      });
    return () => {
      vivo = false;
    };
  }, [equipeId]);

  if (erro) {
    return (
      <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-700">
        {erro}
      </div>
    );
  }

  if (!dados || !dados.selecao_concluida) return null;

  if (!dados.selecionada) {
    return (
      <section className="rounded-2xl border border-gray-200 bg-gray-50 p-5 text-xs text-gray-600 shadow-sm">
        <p className="font-bold text-gray-900">Apresentação da final</p>
        <p className="mt-1">
          A seleção dos finalistas foi concluída e sua equipe não está entre os projetos que vão se apresentar na final.
          Obrigado pela participação!
        </p>
      </section>
    );
  }

  const local = dados.local_ou_link ?? "";

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 shadow-lg">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-800">
        <Award className="h-4 w-4" aria-hidden="true" /> Sua equipe é finalista
      </p>
      <h2 className="mt-1 text-lg font-extrabold text-gray-900 break-words">{dados.titulo || "Projeto da equipe"}</h2>
      <p className="text-xs text-gray-700">
        Trilha {dados.trilha_titulo || dados.trilha_codigo || "—"}
        {dados.posicao !== null ? ` · ${dados.posicao}º lugar` : ""}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-amber-200 bg-white p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Data e horário</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-gray-900">
            <CalendarClock className="h-4 w-4 text-amber-700" aria-hidden="true" />
            {dataHora(dados.apresentacao_em)}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Formato</p>
          <p className="mt-1 text-sm font-bold text-gray-900">
            {dados.formato ? ROTULO_FORMATO_APRESENTACAO[dados.formato] : "—"}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            {dados.formato === "PRESENCIAL" ? "Local" : "Link"}
          </p>
          <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-gray-900">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            {ehLinkHttps(local) ? (
              <a
                href={local}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 break-all text-emerald-700 underline"
              >
                {local} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <span className="break-words">{local || "—"}</span>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
