"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, GitBranch } from "lucide-react";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { ehNaoEncontrado, formatarDecimal } from "@/lib/api-avaliacao";
import {
  comiteTecnicoApi,
  rotuloClassificacao,
  situacaoDoProjeto,
  type AvaliacaoTecnica,
  type ProjetoParaAvaliar,
  type SituacaoAvaliacaoTecnica,
} from "@/lib/api-comite-tecnico";
import { useSession } from "@/lib/useSession";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";

/**
 * Projetos finais designados ao avaliador do Comitê Técnico (BE-S6-10).
 * A equipe autora não é exibida (a API não a envia).
 */

type Item = { projeto: ProjetoParaAvaliar; avaliacao: AvaliacaoTecnica | null };

const ESTILO: Record<SituacaoAvaliacaoTecnica, string> = {
  AGUARDANDO_SUBMISSAO: "bg-gray-50 border-gray-300 text-gray-500",
  NAO_INICIADA: "bg-gray-50 border-gray-300 text-gray-700",
  RASCUNHO: "bg-amber-500/10 border-amber-500/30 text-amber-700",
  ENVIADA: "bg-emerald-500/10 border-emerald-500/30 text-emerald-700",
};

function Situacao({ item }: { item: Item }) {
  const s = situacaoDoProjeto(item.projeto, item.avaliacao);
  const texto =
    s === "ENVIADA"
      ? `Enviada · ${formatarDecimal(item.avaliacao?.nota_final)} · ${rotuloClassificacao(item.avaliacao?.classificacao)}`
      : s === "RASCUNHO"
        ? "Rascunho"
        : s === "NAO_INICIADA"
          ? "Não iniciada"
          : "Aguardando submissão final";
  return (
    <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded-full border whitespace-nowrap ${ESTILO[s]}`}>
      {texto}
    </span>
  );
}

/** Projetos designados + a situação da minha avaliação em cada um (404 = não iniciada). */
async function buscarItens(): Promise<[HackathonResponse[], Item[]]> {
  const [projetos, edicoes] = await Promise.all([
    comiteTecnicoApi.projetos(),
    hackathonsApi.listar().catch(() => [] as HackathonResponse[]),
  ]);
  const itens = await Promise.all(
    projetos.map(async (projeto) => ({
      projeto,
      avaliacao: await comiteTecnicoApi.avaliacao(projeto.id).catch((e: unknown) => {
        if (ehNaoEncontrado(e)) return null;
        throw e;
      }),
    }))
  );
  return [edicoes, itens];
}

export default function ComiteTecnicoPage() {
  const { pronto } = useSession(["COMITE_TECNICO"]);

  const [itens, setItens] = useState<Item[]>([]);
  const [edicoes, setEdicoes] = useState<HackathonResponse[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<unknown>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!pronto) return;
    buscarItens()
      .then(([lst, novos]) => {
        setEdicoes(lst);
        setItens(novos);
        setErro(null);
      })
      .catch(setErro)
      .finally(() => setCarregando(false));
  }, [pronto, tentativa]);

  const recarregar = () => {
    setCarregando(true);
    setErro(null);
    setTentativa((t) => t + 1);
  };

  const contagem = useMemo(() => {
    const s = itens.map((i) => situacaoDoProjeto(i.projeto, i.avaliacao));
    return {
      aguardando: s.filter((x) => x === "AGUARDANDO_SUBMISSAO").length,
      pendentes: s.filter((x) => x === "NAO_INICIADA").length,
      rascunhos: s.filter((x) => x === "RASCUNHO").length,
      enviadas: s.filter((x) => x === "ENVIADA").length,
    };
  }, [itens]);

  const nomeEdicao = (id: string) => edicoes.find((h) => h.id === id)?.nome || "Edição";

  if (!pronto) return null;

  return (
    <main className="min-h-screen bg-[#F6F9F8] text-gray-700 p-6 flex justify-center selection:bg-emerald-500/30">
      <div className="w-full max-w-3xl bg-white p-8 rounded-2xl border border-emerald-100 shadow-lg h-fit space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Projetos finais</h1>
          <p className="text-xs text-gray-600">
            Projetos designados a você pelo Organizador. Abra o repositório e o relatório, dê as notas pela rubrica do
            projeto final, escreva o parecer e escolha a classificação. A avaliação abre depois do prazo final de
            submissão e, depois de enviada, não pode ser alterada.
          </p>
        </div>

        {erro !== null && <ApiErrorAlert erro={erro} onRetry={recarregar} />}

        {!carregando && itens.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Aguardando envio", contagem.aguardando, "text-gray-500"],
              ["Não iniciadas", contagem.pendentes, "text-gray-700"],
              ["Rascunhos", contagem.rascunhos, "text-amber-700"],
              ["Enviadas", contagem.enviadas, "text-emerald-700"],
            ].map(([rotulo, n, cor]) => (
              <div key={rotulo} className="bg-[#F6F9F8] border border-gray-200 rounded-xl p-3 text-center">
                <p className={`text-xl font-bold ${cor}`}>{n}</p>
                <p className="text-[10px] uppercase text-gray-500 font-semibold">{rotulo}</p>
              </div>
            ))}
          </div>
        )}

        {carregando ? (
          <p className="text-emerald-700 text-xs font-mono">Carregando projetos...</p>
        ) : itens.length === 0 && erro === null ? (
          <p className="text-xs text-gray-600 bg-[#F6F9F8] border border-gray-200 rounded-lg p-3">
            Nenhum projeto final foi designado a você ainda.
          </p>
        ) : (
          <ul className="space-y-3">
            {itens.map((item) => (
              <li key={item.projeto.id}>
                <Link
                  href={`/comite-tecnico/${item.projeto.id}`}
                  className="flex items-center gap-4 bg-[#F6F9F8] border border-emerald-100 hover:border-emerald-500/50 rounded-xl p-4 transition-colors"
                >
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700">
                    <GitBranch className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900 truncate">{item.projeto.titulo || "Projeto sem título"}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {nomeEdicao(item.projeto.hackathon_id)}
                      {item.projeto.submissao_final ? ` · versão ${item.projeto.submissao_final.numero_versao}` : ""}
                    </p>
                  </div>
                  <Situacao item={item} />
                  <ChevronRight className="h-4 w-4 text-gray-500 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
