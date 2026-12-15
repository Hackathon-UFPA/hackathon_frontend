"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Award, CalendarDays, CheckCircle2, ExternalLink, Lock, MapPin, Trophy } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { ROTULO_FORMATO_APRESENTACAO } from "@/lib/api-finalistas";
import { formatarValorPremio } from "@/lib/api-premiacao";
import {
  publicacaoResultadosAdmin,
  type ConteudoPublicacao,
  type PublicacaoAdmin,
} from "@/lib/api-publicacao-resultados";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): publicação de vencedores e resultados finais (BE-S7-03).
 * Antes de publicar, mostra as pendências e, sem pendências, a prévia exata do
 * que o público verá. A publicação grava um retrato único e imutável; repetir
 * o pedido devolve a publicação existente.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];

/** Para onde cada pendência leva o organizador. */
function linkDaPendencia(codigo: string, hackathonId: string): { href: string; texto: string } | null {
  switch (codigo) {
    case "RESULTADO_FINAL_NAO_HOMOLOGADO":
      return { href: `/admin/resultado-final?hackathon_id=${hackathonId}`, texto: "Ir para o resultado final" };
    case "FINALISTAS_NAO_SELECIONADOS":
      return { href: `/admin/finalistas?hackathon_id=${hackathonId}`, texto: "Ir para os finalistas" };
    case "PREMIACAO_NAO_APROVADA":
      return { href: `/admin/premiacao?hackathon_id=${hackathonId}`, texto: "Ir para a premiação" };
    case "EDICAO_EM_RASCUNHO":
      return { href: `/admin/hackathon`, texto: "Ir para as edições" };
    default:
      return null;
  }
}

function Conteudo({ conteudo, titulo }: { conteudo: ConteudoPublicacao; titulo: string }) {
  return (
    <section className={cartao} aria-label={titulo}>
      <h2 className="text-base font-extrabold text-gray-900">{titulo}</h2>
      <p className="mt-1 text-xs text-gray-600">
        {conteudo.posicoes_divulgadas
          ? "As posições serão divulgadas."
          : "As posições não serão divulgadas (finalistas em ordem alfabética pela equipe)."}{" "}
        Integrantes, notas e pareceres nunca entram na publicação, e o link de apresentações online não é divulgado.
      </p>

      {conteudo.trilhas.length === 0 ? (
        <p className="mt-4 text-sm text-gray-600">Nenhuma trilha com vencedores ou finalistas.</p>
      ) : (
        conteudo.trilhas.map((t) => (
          <div key={t.codigo} className="mt-5">
            <h3 className="text-sm font-extrabold text-gray-900">{t.titulo}</h3>

            {t.vencedores.length > 0 && (
              <>
                <p className="mt-3 flex items-center gap-2 text-xs font-bold text-amber-800">
                  <Trophy className="h-4 w-4" aria-hidden="true" /> Vencedores
                </p>
                <ul className="mt-2 space-y-3">
                  {t.vencedores.map((v) => {
                    const valor = formatarValorPremio(v.premio.valor);
                    return (
                      <li key={v.submissao_id} className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-gray-700">
                        <p className="font-semibold text-gray-900 break-words">
                          {conteudo.posicoes_divulgadas && v.posicao ? `${v.posicao}º · ` : ""}
                          {v.titulo || "Projeto sem título"}
                        </p>
                        <p className="text-[11px] text-gray-500">{v.equipe ? `Equipe ${v.equipe}` : "Equipe sem nome"}</p>
                        {v.tema && <p className="mt-1 text-[11px] text-emerald-700">Tema: {v.tema}</p>}
                        <p className="mt-2 font-semibold text-amber-900">
                          Prêmio: {v.premio.nome}
                          {valor ? ` · ${valor}` : ""}
                        </p>
                        {v.premio.descricao && <p className="mt-1 text-gray-600">{v.premio.descricao}</p>}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {t.finalistas.length > 0 && (
              <>
                <p className="mt-4 flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <Award className="h-4 w-4" aria-hidden="true" /> Finalistas e apresentações
                </p>
                <ul className="mt-2 space-y-3">
                  {t.finalistas.map((f) => (
                    <li key={f.submissao_id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-4 text-xs text-gray-700">
                      <p className="font-semibold text-gray-900 break-words">
                        {conteudo.posicoes_divulgadas && f.posicao ? `${f.posicao}º · ` : ""}
                        {f.titulo || "Projeto sem título"}
                      </p>
                      <p className="text-[11px] text-gray-500">{f.equipe ? `Equipe ${f.equipe}` : "Equipe sem nome"}</p>
                      <div className="mt-2 grid gap-1 sm:grid-cols-3">
                        <p className="flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          {dataHora(f.apresentacao_em)}
                        </p>
                        <p>{ROTULO_FORMATO_APRESENTACAO[f.formato]}</p>
                        <p className="flex items-start gap-1.5">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                          {f.local ?? "Link enviado às equipes"}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {t.vencedores.length === 0 && t.finalistas.length === 0 && (
              <p className="mt-2 text-xs text-gray-600">Nenhum vencedor ou finalista nesta trilha.</p>
            )}
          </div>
        ))
      )}
    </section>
  );
}

function ConteudoPagina() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonInicial = searchParams.get("hackathon_id");

  const [edicoes, setEdicoes] = useState<HackathonResponse[] | null>(null);
  const [hackathonId, setHackathonId] = useState("");
  const [publicacao, setPublicacao] = useState<PublicacaoAdmin | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [versao, setVersao] = useState(0);

  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  useEffect(() => {
    if (!pronto || !user) return;
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        setEdicoes(lista);
        const alvo =
          lista.find((h) => h.id === hackathonInicial) ??
          lista.find((h) => h.status === "EM_AVALIACAO") ??
          lista.find((h) => h.status === "ATIVO") ??
          lista.find((h) => !ENCERRADOS.includes(h.status ?? "")) ??
          lista[0];
        setHackathonId(alvo?.id ?? "");
        if (!alvo) setCarregando(false);
      })
      .catch((e: unknown) => {
        setErro(e);
        setEdicoes([]);
        setCarregando(false);
      });
  }, [pronto, user, hackathonInicial]);

  useEffect(() => {
    if (!hackathonId) return;
    let vivo = true;
    publicacaoResultadosAdmin
      .consultar(hackathonId)
      .then((p) => {
        if (!vivo) return;
        setPublicacao(p);
      })
      .catch((e: unknown) => vivo && setErro(e))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [hackathonId, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const trocarEdicao = (id: string) => {
    if (id === hackathonId) return;
    setCarregando(true);
    setPublicacao(null);
    setMensagem(null);
    setErro(null);
    setHackathonId(id);
  };

  const publicar = async () => {
    if (!publicacao) return;
    if (
      !window.confirm(
        `Publicar os vencedores e resultados finais? Serão divulgados ${publicacao.total_vencedores} vencedor(es) e ${publicacao.total_finalistas} finalista(s) na página pública da edição. A publicação grava um retrato imutável e não pode ser alterada depois.`
      )
    )
      return;

    setEnviando(true);
    setMensagem(null);
    setErro(null);
    try {
      const p = await publicacaoResultadosAdmin.publicar(hackathonId);
      setPublicacao(p);
      setMensagem("Vencedores e resultados finais publicados. A página pública da edição já mostra o retrato oficial.");
    } catch (e) {
      setErro(e);
      recarregar();
    } finally {
      setEnviando(false);
    }
  };

  if (!pronto || !user) return null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href="/admin" className="inline-block text-xs font-semibold text-emerald-700 hover:underline">
        &larr; Voltar ao Painel Admin
      </Link>

      <header>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
          <Trophy className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Vencedores e resultados finais
        </h1>
        <p className="mt-1 max-w-prose text-sm text-gray-600">
          Publique o retrato oficial da edição: vencedores com seus prêmios e finalistas com a agenda das
          apresentações. A publicação é única e imutável.
        </p>
      </header>

      {edicoes && edicoes.length > 0 && (
        <div className="max-w-md">
          <label className={rotulo} htmlFor="sel-edicao-publicacao">
            Edição
          </label>
          <select
            id="sel-edicao-publicacao"
            className={campo}
            value={hackathonId}
            onChange={(e) => trocarEdicao(e.target.value)}
            disabled={enviando}
          >
            {edicoes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nome || "Sem nome"}
                {h.status ? ` (${h.status})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {mensagem && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          {mensagem}
        </p>
      )}
      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}

      {edicoes && edicoes.length === 0 ? (
        <p className="text-sm text-gray-600">Nenhuma edição cadastrada.</p>
      ) : carregando || !publicacao ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
      ) : publicacao.publicado ? (
        <>
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-900 sm:p-6">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Lock className="h-4 w-4" aria-hidden="true" /> Resultados publicados
            </p>
            <p className="mt-1">
              Publicados em {dataHora(publicacao.publicado_em)}: {publicacao.total_vencedores} vencedor(es) e{" "}
              {publicacao.total_finalistas} finalista(s). O retrato publicado não muda mais.
            </p>
            <Link
              href={`/hackathons/${hackathonId}/vencedores`}
              className="mt-2 inline-flex items-center gap-1 font-semibold underline"
            >
              Ver a página pública de vencedores <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </section>
          {publicacao.conteudo && <Conteudo conteudo={publicacao.conteudo} titulo="Retrato publicado" />}
        </>
      ) : (
        <>
          {publicacao.pendencias.length > 0 ? (
            <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 text-xs text-amber-900 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-bold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Ainda não é possível publicar
              </p>
              <ul className="mt-3 space-y-2">
                {publicacao.pendencias.map((p) => {
                  const link = linkDaPendencia(p.codigo, hackathonId);
                  return (
                    <li key={p.codigo} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{p.mensagem}</span>
                      {link && (
                        <Link href={link.href} className="font-semibold underline">
                          {link.texto}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3">Resolva as pendências e volte aqui: a prévia do que será publicado aparece nesta tela.</p>
            </section>
          ) : (
            <>
              {publicacao.conteudo && (
                <Conteudo conteudo={publicacao.conteudo} titulo="Prévia do que será publicado" />
              )}
              <section className={cartao} aria-labelledby="titulo-publicar-resultados">
                <h2 id="titulo-publicar-resultados" className="text-base font-extrabold text-gray-900">
                  Publicar agora
                </h2>
                <p className="mt-1 max-w-prose text-xs text-gray-600">
                  A publicação divulga {publicacao.total_vencedores} vencedor(es) e {publicacao.total_finalistas}{" "}
                  finalista(s) na página pública da edição, exatamente como na prévia acima. O retrato fica gravado e
                  não pode ser alterado depois.
                </p>
                <button type="button" className={`${btnPrimario} mt-4`} onClick={publicar} disabled={enviando}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {enviando ? "Publicando..." : "Publicar vencedores e resultados finais"}
                </button>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}

export default function AdminPublicacaoResultadosPage() {
  return (
    <Suspense fallback={null}>
      <ConteudoPagina />
    </Suspense>
  );
}
