"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck2,
  ClipboardList,
  Info,
  Lock,
  Scale,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import FundoAnimado from "@/components/plataforma/FundoAnimado";
import { PAINEL_SECAO } from "@/components/plataforma/painel";
import { ApiError, formatarDataBrasilia, type FaseRubrica } from "@/lib/api";
import { publico, type PaginaPublica } from "@/lib/api-conteudo";
import {
  criteriosOrdenados,
  DESCRICAO_FASE_RUBRICA,
  FASES_RUBRICA,
  formatarPeso,
  larguraDoPeso,
  ROTULO_FASE_RUBRICA,
  rubricaNaoPublicada,
  rubricaPublica,
  type RubricaPublica,
} from "@/lib/api-rubrica-publica";

/**
 * Rubrica pública da edição (RF17): critérios, pesos e escalas das duas fases
 * de avaliação. A rota do backend não exige login; antes da publicação de uma
 * fase ela responde 404, e a tela mostra essa fase como ainda não publicada.
 */

interface EstadoFase {
  rubrica: RubricaPublica | null;
  naoPublicada: boolean;
  erro: unknown;
}

const FASE_VAZIA: EstadoFase = { rubrica: null, naoPublicada: false, erro: null };

function estadoDaFase(resultado: PromiseSettledResult<RubricaPublica>): EstadoFase {
  if (resultado.status === "fulfilled") {
    return { rubrica: resultado.value, naoPublicada: false, erro: null };
  }
  return {
    rubrica: null,
    naoPublicada: rubricaNaoPublicada(resultado.reason),
    erro: rubricaNaoPublicada(resultado.reason) ? null : resultado.reason,
  };
}

function RubricaDaFase({ fase, estado, onRetry }: { fase: FaseRubrica; estado: EstadoFase; onRetry: () => void }) {
  if (estado.erro !== null) {
    return <ApiErrorAlert erro={estado.erro} onRetry={onRetry} />;
  }

  if (estado.naoPublicada || !estado.rubrica) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white/70 p-6 text-sm text-gray-600">
        <p className="font-bold text-gray-900">Critérios ainda não publicados</p>
        <p className="mt-1 max-w-prose">
          A organização ainda não publicou a rubrica de {ROTULO_FASE_RUBRICA[fase].toLowerCase()}. Quando ela for
          publicada, os critérios, pesos e escalas aparecem aqui e não mudam durante o evento.
        </p>
      </div>
    );
  }

  const rubrica = estado.rubrica;
  const criterios = criteriosOrdenados(rubrica);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">
          <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          Publicada em {formatarDataBrasilia(rubrica.publicada_em)}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">
          <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          {criterios.length} {criterios.length === 1 ? "critério" : "critérios"}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">
          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
          Pesos somam {formatarPeso(rubrica.soma_pesos)}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-800 ring-1 ring-amber-200">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Não muda durante o evento
        </span>
      </div>

      <p className="max-w-prose text-sm text-gray-600">{DESCRICAO_FASE_RUBRICA[fase]}</p>

      {criterios.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white/70 p-6 text-sm text-gray-600">
          A rubrica publicada não traz critérios.
        </p>
      ) : (
        <ol className="space-y-3">
          {criterios.map((criterio, indice) => (
            <li key={criterio.id} className="rounded-2xl border border-gray-200 bg-white/90 p-5">
              <div className="flex items-start gap-4">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-extrabold text-emerald-800"
                  aria-hidden="true"
                >
                  {indice + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-900">{criterio.nome}</h3>
                      <p className="mt-1 max-w-prose text-sm leading-relaxed text-gray-600">{criterio.descricao}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-2xl font-extrabold text-emerald-700">{formatarPeso(criterio.peso)}</p>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">do peso total</p>
                    </div>
                  </div>

                  <div
                    className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100"
                    role="img"
                    aria-label={`Peso de ${formatarPeso(criterio.peso)}`}
                  >
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${larguraDoPeso(criterio.peso)}%` }} />
                  </div>

                  <p className="mt-3 text-xs text-gray-600">
                    Escala de notas:{" "}
                    <strong className="text-gray-900">
                      de {criterio.escala_min} a {criterio.escala_max}
                    </strong>
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function RubricaPublicaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [edicao, setEdicao] = useState<PaginaPublica | null>(null);
  const [edicaoNaoEncontrada, setEdicaoNaoEncontrada] = useState(false);
  const [fases, setFases] = useState<Record<FaseRubrica, EstadoFase>>({
    PROPOSTA: FASE_VAZIA,
    PROJETO_FINAL: FASE_VAZIA,
  });
  const [faseAtiva, setFaseAtiva] = useState<FaseRubrica>("PROPOSTA");
  const [carregando, setCarregando] = useState(true);

  // Estado só nos callbacks das promises: o efeito abaixo chama esta função.
  const carregar = useCallback(() => {
    Promise.allSettled([
      publico.pagina(id),
      rubricaPublica.obter(id, "PROPOSTA"),
      rubricaPublica.obter(id, "PROJETO_FINAL"),
    ]).then(([pagina, proposta, projetoFinal]) => {
      const estados: Record<FaseRubrica, EstadoFase> = {
        PROPOSTA: estadoDaFase(proposta),
        PROJETO_FINAL: estadoDaFase(projetoFinal),
      };

      if (pagina.status === "fulfilled") {
        setEdicao(pagina.value);
        setEdicaoNaoEncontrada(false);
      } else {
        setEdicao(null);
        const erroPagina = pagina.reason;
        const pagina404 = erroPagina instanceof ApiError && (erroPagina.status === 404 || erroPagina.status === 422);
        const algumaRubrica = Boolean(estados.PROPOSTA.rubrica || estados.PROJETO_FINAL.rubrica);
        const algumErroReal = estados.PROPOSTA.erro !== null || estados.PROJETO_FINAL.erro !== null;
        setEdicaoNaoEncontrada(pagina404 && !algumaRubrica && !algumErroReal);
      }

      setFases(estados);
      setFaseAtiva((atual) => {
        if (estados[atual].rubrica) return atual;
        const primeiraPublicada = FASES_RUBRICA.find((fase) => estados[fase].rubrica);
        return primeiraPublicada ?? atual;
      });
      setCarregando(false);
    });
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const recarregar = () => {
    setCarregando(true);
    carregar();
  };

  const algumaPublicada = FASES_RUBRICA.some((fase) => fases[fase].rubrica);

  return (
    <main className="relative min-h-[70vh] pb-10">
      <FundoAnimado intensidade="suave" trechos={false} />

      <div className="mx-auto max-w-5xl px-4 pt-8 sm:px-6">
        <Link
          href={`/hackathons/${id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Voltar à edição
        </Link>

        <header className={`${PAINEL_SECAO} mt-4`}>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-emerald-700">
            <Scale className="h-4 w-4" aria-hidden="true" /> Critérios de avaliação
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-gray-900">Rubrica pública</h1>
          {edicao?.nome && <p className="mt-1 text-sm font-medium text-gray-600">{edicao.nome}</p>}
          <p className="mt-3 max-w-prose text-sm leading-relaxed text-gray-600">
            Veja como as propostas e os projetos finais desta edição são avaliados: cada critério tem uma descrição, um
            peso na composição da avaliação e uma escala de notas. Depois de publicada, a rubrica não muda durante o
            evento.
          </p>
        </header>

        <section className={`${PAINEL_SECAO} mt-6`} aria-label="Rubricas da edição">
          {carregando ? (
            <div className="space-y-3" aria-busy="true" aria-label="Carregando critérios de avaliação">
              <div className="h-12 animate-pulse rounded-2xl bg-white/80" />
              <div className="h-36 animate-pulse rounded-2xl bg-white/80" />
              <div className="h-36 animate-pulse rounded-2xl bg-white/80" />
            </div>
          ) : edicaoNaoEncontrada ? (
            <div className="rounded-2xl border border-gray-200 bg-white/80 p-6 text-sm text-gray-600">
              <p className="font-bold text-gray-900">Edição não encontrada</p>
              <p className="mt-1">Confira o link ou volte para a lista de hackathons.</p>
              <Link href="/hackathons" className="mt-3 inline-block font-semibold text-emerald-700 hover:underline">
                Ver todos os hackathons
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-5 grid gap-2 sm:grid-cols-2" role="tablist" aria-label="Fase da avaliação">
                {FASES_RUBRICA.map((fase) => {
                  const ativa = fase === faseAtiva;
                  const publicada = Boolean(fases[fase].rubrica);
                  return (
                    <button
                      key={fase}
                      type="button"
                      role="tab"
                      aria-selected={ativa}
                      onClick={() => setFaseAtiva(fase)}
                      className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                        ativa
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : "border-gray-200 bg-white/80 text-gray-700 hover:border-emerald-300"
                      }`}
                    >
                      <span className="block text-sm font-bold">{ROTULO_FASE_RUBRICA[fase]}</span>
                      <span className="mt-0.5 block text-xs text-gray-500">
                        {publicada ? "Rubrica publicada" : "Ainda não publicada"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {!algumaPublicada && fases.PROPOSTA.erro === null && fases.PROJETO_FINAL.erro === null && (
                <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  A organização ainda não publicou os critérios de avaliação desta edição.
                </p>
              )}

              <RubricaDaFase fase={faseAtiva} estado={fases[faseAtiva]} onRetry={recarregar} />
            </>
          )}
        </section>

        <section className={`${PAINEL_SECAO} mt-6`} aria-labelledby="como-ler-rubrica">
          <h2 id="como-ler-rubrica" className="flex items-center gap-2 text-base font-bold text-gray-900">
            <Info className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Como ler esta rubrica
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-600">
            <li>
              <strong className="text-gray-900">Peso:</strong> mostra quanto cada critério pesa na composição da
              avaliação daquela fase. Os pesos de uma rubrica publicada somam 100%.
            </li>
            <li>
              <strong className="text-gray-900">Escala:</strong> é o intervalo de notas que pode ser dado em cada
              critério, do mínimo ao máximo indicados.
            </li>
            <li>
              <strong className="text-gray-900">Duas fases:</strong> as propostas e os projetos finais têm rubricas
              independentes; publicar uma não publica a outra.
            </li>
            <li>
              <strong className="text-gray-900">Transparência:</strong> depois de publicada, a rubrica fica fixa
              durante o evento, para todas as equipes serem avaliadas pelos mesmos critérios.
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
