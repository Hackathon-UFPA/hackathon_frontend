"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BellRing, CheckCircle2, History, Info, Play } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import {
  lembretesAdmin,
  ROTULO_ORIGEM,
  type ExecucaoLembrete,
  type OrigemExecucao,
  type RodadaLembrete,
} from "@/lib/api-lembretes";
import { ROTULO_STATUS } from "@/components/plataforma/hackathon-util";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): lembretes de prazo da edição (BE-S7-06).
 * Avisos automáticos só in-app (tipo PRAZO) às equipes com pendência perto
 * do vencimento, nas janelas de 72–24 h, 24–6 h e últimas 6 h. O agendador
 * roda sozinho; aqui dá para ver as rodadas registradas e disparar uma
 * rodada agora. Só rodadas com candidatos ou falhas são gravadas.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
/** Edições nesses estados ficam fora das rodadas (docs/lembretes-de-prazo.md). */
const SEM_LEMBRETES = ["RASCUNHO", "FINALIZADO", "CANCELADO"];
const LIMITE = 20;

function ConteudoLembretes() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");

  const [edicoes, setEdicoes] = useState<HackathonResponse[]>([]);
  const [hackathonId, setHackathonId] = useState<string>("");
  const [execucoes, setExecucoes] = useState<ExecucaoLembrete[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [executando, setExecutando] = useState(false);
  const [resultado, setResultado] = useState<RodadaLembrete | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [carregando, setCarregando] = useState(true);

  const edicaoAtual = edicoes.find((h) => h.id === hackathonId);
  const foraDasRodadas = SEM_LEMBRETES.includes(edicaoAtual?.status ?? "");

  const carregar = useCallback(async (id: string, desloc: number) => {
    const pagina = await lembretesAdmin.execucoes(id, { limite: LIMITE, deslocamento: desloc });
    setExecucoes(pagina.itens);
    setTotal(pagina.total);
    setDeslocamento(desloc);
  }, []);

  const carregarEdicao = useCallback(
    async (id: string) => {
      setCarregando(true);
      setErro(null);
      setResultado(null);
      try {
        await carregar(id, 0);
      } catch (e) {
        setErro(e);
      } finally {
        setCarregando(false);
      }
    },
    [carregar],
  );

  useEffect(() => {
    if (!pronto || !user) return;
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        setEdicoes(lista);
        const inicial =
          lista.find((h) => h.id === hackathonParam) ??
          lista.find((h) => !SEM_LEMBRETES.includes(h.status ?? "")) ??
          lista[0];
        if (inicial) {
          setHackathonId(inicial.id);
          void carregarEdicao(inicial.id);
        } else {
          setCarregando(false);
        }
      })
      .catch((e) => {
        setErro(e);
        setCarregando(false);
      });
  }, [pronto, user, hackathonParam, carregarEdicao]);

  const mudarPagina = async (novoDeslocamento: number) => {
    setErro(null);
    try {
      await carregar(hackathonId, novoDeslocamento);
    } catch (e) {
      setErro(e);
    }
  };

  const executarAgora = async () => {
    if (
      !window.confirm(
        "Executar uma rodada de lembretes agora? As equipes desta edição com pendência dentro da janela atual (72–24 h, 24–6 h ou últimas 6 h antes do prazo) recebem o aviso na plataforma na hora. Repetir não duplica avisos.",
      )
    ) {
      return;
    }
    setExecutando(true);
    setErro(null);
    setResultado(null);
    try {
      const rodada = await lembretesAdmin.executar(hackathonId);
      setResultado(rodada);
      await carregar(hackathonId, 0);
    } catch (e) {
      setErro(e);
    } finally {
      setExecutando(false);
    }
  };

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para acompanhar os lembretes de prazo.{" "}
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
        <h1 className="text-xl font-bold text-gray-900">Lembretes de prazo</h1>
        <p className="mt-1 text-sm text-gray-600">
          Avisos automáticos na plataforma (sem e-mail) às equipes que ainda têm uma pendência perto do vencimento. O
          agendador roda sozinho a cada minuto; aqui você acompanha as rodadas e pode disparar uma agora.
        </p>
      </header>

      <div className={cartao}>
        <label className={rotulo} htmlFor="lem-edicao">
          Edição
        </label>
        <select
          id="lem-edicao"
          className={campo}
          value={hackathonId}
          onChange={(e) => {
            setHackathonId(e.target.value);
            void carregarEdicao(e.target.value);
          }}
        >
          {edicoes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.nome || "Sem nome"}
              {h.status ? ` (${ROTULO_STATUS[h.status] ?? h.status})` : ""}
            </option>
          ))}
        </select>
      </div>

      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
      {resultado && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Rodada executada: {resultado.candidatos} pessoa(s) com pendência, {resultado.enviados} aviso(s) criado(s)
          {resultado.falhas > 0 ? ` e ${resultado.falhas} falha(s) — a próxima rodada tenta de novo` : ""}.
          {resultado.enviados === 0 && resultado.candidatos === 0
            ? " Ninguém estava dentro de uma janela de aviso agora."
            : ""}
        </p>
      )}

      <section className={cartao}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <BellRing className="h-5 w-5 text-emerald-700" />
              Rodada manual
            </h2>
            <p className="mt-1 max-w-xl text-sm text-gray-600">
              Roda agora a mesma rodada do agendador, só para esta edição. É idempotente: repetir não duplica avisos
              (a segunda rodada cria 0). Se já houver uma rodada em andamento, o backend responde 409 e nada é enviado
              duas vezes.
            </p>
          </div>
          <button
            type="button"
            className={btnPrimario}
            onClick={() => void executarAgora()}
            disabled={executando || carregando || !hackathonId || foraDasRodadas}
          >
            <Play className="h-4 w-4" />
            {executando ? "Executando…" : "Executar agora"}
          </button>
        </div>
        {foraDasRodadas && (
          <p className="mt-3 text-xs text-gray-500">
            Esta edição está{" "}
            {edicaoAtual?.status
              ? (ROTULO_STATUS[edicaoAtual.status] ?? edicaoAtual.status).toLowerCase()
              : ""}{" "}
            e fica fora das rodadas de lembrete: nenhum aviso é enviado para edições em rascunho, finalizadas ou
            canceladas.
          </p>
        )}
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Info className="h-5 w-5 text-emerald-700" />
          Como os lembretes funcionam
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-gray-700">
          <li>
            Janelas de antecedência: de 72 h a 24 h, de 24 h a 6 h e nas últimas 6 h antes do prazo. Em cada rodada
            vale só a janela vigente, e depois do prazo nada é enviado.
          </li>
          <li>
            Quem recebe, conforme o prazo: marco de mentoria sem entrega (equipes aprovadas, todos os integrantes
            confirmados); fim das propostas sem proposta enviada (todos os integrantes confirmados); fim das
            inscrições com a equipe ainda em formação (só o líder).
          </li>
          <li>
            A pendência é conferida no momento do envio: quem já cumpriu não recebe. Prorrogar um prazo abre janelas
            novas para o novo vencimento.
          </li>
          <li>
            O aviso é só dentro da plataforma (central de notificações). E-mail de lembrete não faz parte desta
            entrega.
          </li>
        </ul>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <History className="h-5 w-5 text-emerald-700" />
          Rodadas registradas {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
        </h2>
        <p className="mt-1 text-xs text-gray-500">
          Só rodadas que tinham avisos a enviar ou que falharam são gravadas — rodadas vazias não aparecem aqui. O
          registro guarda contagens e a classe do erro, nunca destinatários nem o texto dos avisos.
        </p>

        {carregando ? (
          <p className="mt-4 text-sm text-gray-500">Carregando as rodadas…</p>
        ) : execucoes.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">
            Nenhuma rodada registrada nesta edição ainda. Isso quer dizer que, até agora, nenhuma equipe esteve com
            pendência dentro de uma janela de aviso — ou que as rodadas rodaram vazias, e rodada vazia não é gravada.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-3 font-semibold">Início</th>
                  <th className="py-2 pr-3 font-semibold">Origem</th>
                  <th className="py-2 pr-3 font-semibold">Candidatos</th>
                  <th className="py-2 pr-3 font-semibold">Enviados</th>
                  <th className="py-2 pr-3 font-semibold">Falhas</th>
                  <th className="py-2 font-semibold">Erro</th>
                </tr>
              </thead>
              <tbody>
                {execucoes.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 align-top">
                    <td className="py-2 pr-3 text-gray-700">{dataHora(r.iniciada_em)}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={
                          r.origem === "MANUAL"
                            ? "rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800"
                            : "rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700"
                        }
                      >
                        {ROTULO_ORIGEM[r.origem as OrigemExecucao] ?? r.origem}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-gray-700">{r.candidatos}</td>
                    <td className="py-2 pr-3 text-gray-700">{r.enviados}</td>
                    <td className="py-2 pr-3">
                      {r.falhas > 0 ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          {r.falhas}
                        </span>
                      ) : (
                        <span className="text-gray-700">0</span>
                      )}
                    </td>
                    <td className="py-2 font-mono text-xs text-gray-500">{r.erro ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
                onClick={() => void mudarPagina(Math.max(0, deslocamento - LIMITE))}
              >
                Anterior
              </button>
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento + LIMITE >= total || carregando}
                onClick={() => void mudarPagina(deslocamento + LIMITE)}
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

export default function LembretesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoLembretes />
    </Suspense>
  );
}
