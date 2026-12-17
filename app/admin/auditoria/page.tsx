"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ScrollText, Search } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { ROTULO_PAPEL } from "@/lib/api-admin";
import {
  ACOES_AUDITORIA,
  auditoriaAdmin,
  ROTULO_FLUXO,
  ROTULO_REFERENCIA,
  rotuloAcao,
  type EventoAuditoria,
  type FiltrosAuditoria,
  type FluxoAuditoria,
  type ReferenciaAuditoria,
} from "@/lib/api-auditoria";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): trilha de auditoria dos fluxos críticos (BE-S7-10).
 * Quem fez o quê, quando e em qual registro, com os valores de antes e de
 * depois. A trilha é só de leitura — não há como alterar ou apagar eventos.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const LIMITE = 25;

function textoValor(valor: unknown): string {
  if (valor === null || valor === undefined) return "—";
  if (typeof valor === "boolean") return valor ? "SIM" : "NÃO";
  if (typeof valor === "object") return JSON.stringify(valor);
  return String(valor);
}

function Mudancas({ evento }: { evento: EventoAuditoria }) {
  const antes = evento.antes ?? {};
  const depois = evento.depois ?? {};
  const chaves = [...new Set([...Object.keys(antes), ...Object.keys(depois)])];
  if (chaves.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-xs text-gray-600">
      {chaves.map((chave) => (
        <li key={chave} className="flex flex-wrap items-center gap-1">
          <span className="font-mono font-semibold text-gray-700">{chave}:</span>
          {chave in antes && <span className="rounded bg-gray-100 px-1.5 py-0.5">{textoValor(antes[chave])}</span>}
          {chave in antes && chave in depois && <ArrowRight className="h-3 w-3 text-gray-400" />}
          {chave in depois && <span className="rounded bg-emerald-50 px-1.5 py-0.5">{textoValor(depois[chave])}</span>}
        </li>
      ))}
    </ul>
  );
}

function ConteudoAuditoria() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");

  const [edicoes, setEdicoes] = useState<HackathonResponse[]>([]);
  const [hackathonId, setHackathonId] = useState<string>("");
  const [fluxo, setFluxo] = useState<string>("");
  const [acao, setAcao] = useState<string>("");
  const [referenciaTipo, setReferenciaTipo] = useState<string>("");
  const [referenciaId, setReferenciaId] = useState<string>("");
  const [de, setDe] = useState<string>("");
  const [ate, setAte] = useState<string>("");
  const [eventos, setEventos] = useState<EventoAuditoria[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [carregando, setCarregando] = useState(true);

  const consultar = useCallback(
    async (desloc: number, edicao: string) => {
      setCarregando(true);
      setErro(null);
      const filtros: FiltrosAuditoria = {
        hackathon_id: edicao || undefined,
        fluxo: fluxo ? (fluxo as FluxoAuditoria) : undefined,
        acao: acao || undefined,
        referencia_tipo: referenciaTipo ? (referenciaTipo as ReferenciaAuditoria) : undefined,
        referencia_id: referenciaId.trim() || undefined,
        de: de ? new Date(de).toISOString() : undefined,
        ate: ate ? new Date(ate).toISOString() : undefined,
        limite: LIMITE,
        deslocamento: desloc,
      };
      try {
        const trilha = await auditoriaAdmin.consultar(filtros);
        setEventos(trilha.itens);
        setTotal(trilha.total);
        setDeslocamento(desloc);
      } catch (e) {
        setErro(e);
      } finally {
        setCarregando(false);
      }
    },
    [fluxo, acao, referenciaTipo, referenciaId, de, ate],
  );

  useEffect(() => {
    if (!pronto || !user) return;
    // Só as edições da organização: o backend recusa a de outra organização.
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        setEdicoes(lista);
        const inicial = lista.find((h) => h.id === hackathonParam)?.id ?? "";
        setHackathonId(inicial);
        void consultar(0, inicial);
      })
      .catch((e) => {
        setErro(e);
        setCarregando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, user, hackathonParam]);

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para consultar a trilha de auditoria.{" "}
          <Link href="/login" className="font-semibold text-emerald-700 underline">
            Entrar
          </Link>
        </p>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold text-gray-900">Trilha de auditoria</h1>
        <p className="mt-1 text-sm text-gray-600">
          Quem fez o quê, quando e em qual registro, nos fluxos críticos da edição — equipes, propostas, avaliações,
          resultados, fases, mentoria, premiação, exportações, comunicados, contas de usuários e consultas ao painel.
          A trilha é só de leitura: eventos
          não podem ser alterados nem apagados. Senha, token, e-mail, nota e parecer nunca entram nela.
        </p>
      </header>

      <section className={cartao}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={rotulo} htmlFor="aud-edicao">
              Edição
            </label>
            <select id="aud-edicao" className={campo} value={hackathonId} onChange={(e) => setHackathonId(e.target.value)}>
              <option value="">Todas as edições</option>
              {edicoes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome || "Sem nome"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="aud-fluxo">
              Fluxo
            </label>
            <select id="aud-fluxo" className={campo} value={fluxo} onChange={(e) => setFluxo(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ROTULO_FLUXO).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="aud-acao">
              Ação
            </label>
            <select id="aud-acao" className={campo} value={acao} onChange={(e) => setAcao(e.target.value)}>
              <option value="">Todas</option>
              {ACOES_AUDITORIA.map((a) => (
                <option key={a} value={a}>
                  {rotuloAcao(a)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="aud-ref-tipo">
              Tipo de registro
            </label>
            <select
              id="aud-ref-tipo"
              className={campo}
              value={referenciaTipo}
              onChange={(e) => setReferenciaTipo(e.target.value)}
            >
              <option value="">Todos</option>
              {Object.entries(ROTULO_REFERENCIA).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={rotulo} htmlFor="aud-ref-id">
              ID do registro
            </label>
            <input maxLength={100}
              id="aud-ref-id"
              className={campo}
              value={referenciaId}
              onChange={(e) => setReferenciaId(e.target.value)}
              placeholder="História de um registro específico"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={rotulo} htmlFor="aud-de">
                De
              </label>
              <input id="aud-de" type="datetime-local" className={campo} value={de} onChange={(e) => setDe(e.target.value)} />
            </div>
            <div>
              <label className={rotulo} htmlFor="aud-ate">
                Até
              </label>
              <input id="aud-ate" type="datetime-local" className={campo} value={ate} onChange={(e) => setAte(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button type="button" className={btnPrimario} onClick={() => void consultar(0, hackathonId)} disabled={carregando}>
            <Search className="h-4 w-4" />
            {carregando ? "Consultando…" : "Consultar"}
          </button>
        </div>
      </section>

      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <ScrollText className="h-5 w-5 text-emerald-700" />
          Eventos {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
        </h2>
        {carregando ? (
          <p className="mt-4 text-sm text-gray-500">Consultando a trilha…</p>
        ) : eventos.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Nenhum evento com esses filtros.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-100">
            {eventos.map((ev) => (
              <li key={ev.id} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    {ROTULO_FLUXO[ev.fluxo] ?? ev.fluxo}
                  </span>
                  <span className="text-sm font-bold text-gray-900">{rotuloAcao(ev.acao)}</span>
                  <span className="text-xs text-gray-500">{dataHora(ev.ocorrido_em)}</span>
                </div>
                <p className="mt-1 text-sm text-gray-700">
                  {ev.ator_id ? (
                    <>
                      {ev.ator_nome ?? "Conta excluída"}
                      {ev.ator_papel && (
                        <span className="text-gray-500"> ({ROTULO_PAPEL[ev.ator_papel] ?? ev.ator_papel})</span>
                      )}
                    </>
                  ) : (
                    "Plataforma (automático)"
                  )}{" "}
                  · {ROTULO_REFERENCIA[ev.referencia_tipo as ReferenciaAuditoria] ?? ev.referencia_tipo}{" "}
                  <span className="font-mono text-xs text-gray-500">{ev.referencia_id}</span>
                </p>
                <Mudancas evento={ev} />
              </li>
            ))}
          </ul>
        )}

        {total > LIMITE && (
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <span>
              {deslocamento + 1}–{Math.min(deslocamento + LIMITE, total)} de {total}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento === 0 || carregando}
                onClick={() => void consultar(Math.max(0, deslocamento - LIMITE), hackathonId)}
              >
                Anterior
              </button>
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento + LIMITE >= total || carregando}
                onClick={() => void consultar(deslocamento + LIMITE, hackathonId)}
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default function AuditoriaPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoAuditoria />
    </Suspense>
  );
}

