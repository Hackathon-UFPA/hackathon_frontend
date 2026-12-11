"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, FileText, History, Save, ShieldCheck, UserRound, Users } from "lucide-react";

import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import AppShell from "@/components/layout/AppShell";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { auth, hackathons as hackathonsApi, type HackathonResponse } from "@/lib/api";
import { ROTULO_PAPEL } from "@/lib/api-admin";
import { ROTULO_TIPO_INTEGRANTE } from "@/lib/api-participante";
import {
  arquivoDosDados,
  dadosPessoais as api,
  DESCRICAO_TIPO_SOLICITACAO,
  edicoesDoTitular,
  ehEquipeInterna,
  juntarSolicitacao,
  ordenarSolicitacoes,
  pedidoAberto,
  ROTULO_EVENTO_SOLICITACAO,
  ROTULO_FUNCAO,
  ROTULO_SITUACAO_SOLICITACAO,
  ROTULO_STATUS_COMPROVANTE,
  ROTULO_TIPO_SOLICITACAO,
  ROTULO_TIPO_TERMO,
  type DadosPessoais,
  type SolicitacaoDados,
  type TipoSolicitacaoDados,
} from "@/lib/api-dados-pessoais";
import { NAVEGACAO } from "@/lib/navegacao";
import { useSession } from "@/lib/useSession";

/**
 * Meus dados e privacidade (LGPD, BE-S7-09): qualquer conta logada, inclusive pendente.
 * Mostra os dados pessoais que a plataforma guarda, permite baixar uma cópia e registrar
 * pedidos de acesso ou exclusão para a organização de cada edição.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";

function Secao({
  icone,
  titulo,
  descricao,
  children,
}: {
  icone: React.ReactNode;
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cartao}>
      <h2 className="flex items-center gap-2 text-base font-extrabold text-gray-900">
        <span className="text-emerald-700" aria-hidden="true">
          {icone}
        </span>
        {titulo}
      </h2>
      {descricao && <p className="mt-1 max-w-prose text-xs text-gray-600">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Linha({ rotulo: texto, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 text-xs">
      <dt className="font-semibold text-gray-500">{texto}</dt>
      <dd className="min-w-0 break-words text-gray-900">{valor ?? "—"}</dd>
    </div>
  );
}

const vazio = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

function CartaoSolicitacao({ s, nomeEdicao }: { s: SolicitacaoDados; nomeEdicao: string }) {
  return (
    <li className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-4 text-xs text-gray-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-gray-900">{ROTULO_TIPO_SOLICITACAO[s.tipo]}</p>
          <p className="text-[11px] text-gray-500">
            {nomeEdicao} · Protocolo <span className="font-mono">{s.protocolo}</span>
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
            s.situacao === "RESPONDIDA" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
          }`}
        >
          {ROTULO_SITUACAO_SOLICITACAO[s.situacao]}
        </span>
      </div>

      {s.resposta && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-white p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">
            Resposta da organização · {dataHora(s.respondida_em)}
          </p>
          <p className="mt-1 whitespace-pre-line text-gray-800">{s.resposta}</p>
        </div>
      )}

      {s.historico.length > 0 && (
        <ol className="mt-3 space-y-1 border-l-2 border-gray-200 pl-3">
          {s.historico.map((e, i) => (
            <li key={`${e.tipo}-${i}`}>
              <span className="font-semibold text-gray-800">{ROTULO_EVENTO_SOLICITACAO[e.tipo] ?? e.tipo}</span>
              <span className="text-gray-500"> · {dataHora(e.ocorrido_em)}</span>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

export default function MeusDadosPage() {
  const router = useRouter();
  const { user, pronto } = useSession();

  const [dados, setDados] = useState<DadosPessoais | null>(null);
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoDados[]>([]);
  const [edicoes, setEdicoes] = useState<HackathonResponse[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<unknown>(null);

  const [hackathonId, setHackathonId] = useState("");
  const [tipo, setTipo] = useState<TipoSolicitacaoDados>("ACESSO");
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    await Promise.resolve();
    setCarregando(true);
    setErro(null);
    try {
      const [d, lista, publicas] = await Promise.all([
        api.obter(),
        api.minhas(),
        hackathonsApi.listar().catch(() => [] as HackathonResponse[]),
      ]);
      setDados(d);
      setSolicitacoes(ordenarSolicitacoes(lista));
      setEdicoes(publicas);
    } catch (e) {
      setErro(e);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (pronto && user) carregar();
  }, [pronto, user, carregar]);

  const nomeEdicao = useCallback(
    (id: string) => edicoes.find((h) => h.id === id)?.nome || "Edição",
    [edicoes]
  );

  const opcoesEdicao = useMemo(() => {
    if (!dados) return [];
    const daOrganizacao = edicoes
      .filter((h) => !!dados.perfil.organizacao_id && h.organizacao_id === dados.perfil.organizacao_id)
      .map((h) => h.id);
    return edicoesDoTitular(dados, daOrganizacao);
  }, [dados, edicoes]);

  const edicaoEscolhida = hackathonId && opcoesEdicao.includes(hackathonId) ? hackathonId : opcoesEdicao[0] ?? "";
  const aberto = pedidoAberto(solicitacoes, edicaoEscolhida, tipo);

  const solicitar = async () => {
    if (!edicaoEscolhida) return;
    if (
      tipo === "EXCLUSAO" &&
      !window.confirm(
        "Registrar um pedido de exclusão dos seus dados nesta edição? A organização vai analisar e responder; nada é apagado automaticamente."
      )
    )
      return;
    setEnviando(true);
    setMensagem(null);
    setErro(null);
    try {
      const s = await api.solicitar(edicaoEscolhida, tipo);
      const jaExistia = solicitacoes.some((x) => x.id === s.id);
      setSolicitacoes((lista) => juntarSolicitacao(lista, s));
      setMensagem(
        jaExistia
          ? `Você já tem um pedido aberto deste tipo nesta edição (protocolo ${s.protocolo}).`
          : `Pedido registrado. Protocolo ${s.protocolo}. A resposta da organização aparece aqui.`
      );
    } catch (e) {
      setErro(e);
    } finally {
      setEnviando(false);
    }
  };

  const baixar = () => {
    if (!dados) return;
    const blob = new Blob([arquivoDosDados(dados)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!pronto || !user) return null;

  const sair = async () => {
    await auth.logout();
    router.push("/login");
    router.refresh();
  };

  const perfil = dados?.perfil;

  return (
    <AppShell
      titulo="Meus dados"
      navegacao={NAVEGACAO}
      papel={user.papel}
      nomeOrganizacao="IA Hackathon Amazônia"
      tipoOrganizacao={null}
      nomeUsuario={user.nome ?? ""}
      emailUsuario={user.email}
      pendentes={null}
      onSair={sair}
    >
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className={cartao}>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-gray-900">
            <ShieldCheck className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Meus dados e privacidade
          </h1>
          <p className="mt-1 max-w-prose text-sm text-gray-600">
            Veja os dados pessoais que a plataforma guarda sobre você, baixe uma cópia e faça pedidos de acesso ou
            exclusão à organização de cada edição, conforme a LGPD.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className={btnSecundario} onClick={baixar} disabled={!dados}>
              <Save className="h-4 w-4" aria-hidden="true" /> Baixar meus dados (JSON)
            </button>
            <Link href="/perfil" className={btnSecundario}>
              Corrigir dados no meu perfil
            </Link>
          </div>
        </header>

        {erro !== null && <ApiErrorAlert erro={erro} onRetry={carregar} onClose={() => setErro(null)} />}
        {mensagem && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            {mensagem}
          </p>
        )}

        {carregando && !dados ? (
          <div className="h-48 animate-pulse rounded-2xl bg-white" aria-busy="true" aria-label="Carregando" />
        ) : dados && perfil ? (
          <>
            <Secao icone={<ShieldCheck className="h-4 w-4" />} titulo="Pedidos à organização">
              {opcoesEdicao.length === 0 ? (
                <p className="text-xs text-gray-600">
                  Você ainda não tem vínculo com nenhuma edição (equipe, comprovante, autodeclaração ou aceite de
                  termo). Os pedidos são feitos à organização de uma edição em que você participa.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={rotulo} htmlFor="lgpd-edicao">
                        Edição
                      </label>
                      <select
                        id="lgpd-edicao"
                        className={campo}
                        value={edicaoEscolhida}
                        onChange={(e) => setHackathonId(e.target.value)}
                        disabled={enviando}
                      >
                        {opcoesEdicao.map((id) => (
                          <option key={id} value={id}>
                            {nomeEdicao(id)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <fieldset>
                      <legend className={rotulo}>Tipo de pedido</legend>
                      <div className="flex gap-2">
                        {(["ACESSO", "EXCLUSAO"] as TipoSolicitacaoDados[]).map((t) => (
                          <label
                            key={t}
                            className={`flex flex-1 cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                              tipo === t
                                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                                : "border-gray-200 text-gray-700"
                            }`}
                          >
                            <input
                              type="radio"
                              name="lgpd-tipo"
                              className="sr-only"
                              checked={tipo === t}
                              onChange={() => setTipo(t)}
                              disabled={enviando}
                            />
                            {ROTULO_TIPO_SOLICITACAO[t]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                  <p className="text-xs text-gray-600">{DESCRICAO_TIPO_SOLICITACAO[tipo]}</p>

                  {aberto ? (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      Você já tem um pedido de {ROTULO_TIPO_SOLICITACAO[tipo].toLowerCase()} aguardando resposta nesta
                      edição (protocolo <span className="font-mono">{aberto.protocolo}</span>).
                    </p>
                  ) : (
                    <button type="button" className={btnPrimario} onClick={solicitar} disabled={enviando}>
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {enviando ? "Registrando..." : "Registrar pedido"}
                    </button>
                  )}
                </div>
              )}

              {solicitacoes.length > 0 && (
                <div className="mt-6">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-gray-900">
                    <History className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Meus pedidos ({solicitacoes.length})
                  </h3>
                  <ul className="space-y-3">
                    {solicitacoes.map((s) => (
                      <CartaoSolicitacao key={s.id} s={s} nomeEdicao={nomeEdicao(s.hackathon_id)} />
                    ))}
                  </ul>
                </div>
              )}
            </Secao>

            <Secao
              icone={<UserRound className="h-4 w-4" />}
              titulo="Dados da conta"
              descricao="Para corrigir algum dado, use a página Meu perfil."
            >
              <dl className="divide-y divide-gray-100">
                <Linha rotulo="Nome" valor={vazio(perfil.nome)} />
                <Linha rotulo="E-mail" valor={perfil.email} />
                <Linha rotulo="Perfil" valor={ROTULO_PAPEL[perfil.papel] ?? perfil.papel} />
                <Linha rotulo="Situação da conta" valor={perfil.situacao_conta === "ATIVA" ? "Ativa" : "Pendente"} />
                <Linha
                  rotulo="E-mail confirmado"
                  valor={perfil.email_confirmado_em ? dataHora(perfil.email_confirmado_em) : "Não confirmado"}
                />
                <Linha rotulo="Conta criada em" valor={dataHora(perfil.criado_em)} />
                <Linha rotulo="Última alteração" valor={dataHora(perfil.atualizado_em)} />
                {(perfil.instituicao || perfil.curso || perfil.periodo) && (
                  <>
                    <Linha rotulo="Instituição" valor={vazio(perfil.instituicao)} />
                    <Linha rotulo="Curso" valor={vazio(perfil.curso)} />
                    <Linha rotulo="Período" valor={vazio(perfil.periodo)} />
                  </>
                )}
                {ehEquipeInterna(perfil.papel) && (perfil.empresa_parceira || perfil.area_atuacao) && (
                  <>
                    <Linha rotulo="Empresa parceira" valor={vazio(perfil.empresa_parceira)} />
                    <Linha rotulo="Área de atuação" valor={vazio(perfil.area_atuacao)} />
                  </>
                )}
              </dl>
            </Secao>

            <Secao icone={<Users className="h-4 w-4" />} titulo={`Equipes (${dados.equipes.length})`}>
              {dados.equipes.length === 0 ? (
                <p className="text-xs text-gray-500">Nenhuma equipe.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dados.equipes.map((e) => (
                    <li key={e.equipe_id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-3">
                      <p className="font-semibold text-gray-900">{e.equipe_nome || "Equipe sem nome"}</p>
                      <p className="text-gray-600">
                        {nomeEdicao(e.hackathon_id)} · {e.funcao ? ROTULO_FUNCAO[e.funcao] : "Sem função"} ·{" "}
                        {ROTULO_TIPO_INTEGRANTE[e.tipo_integrante]} · desde {dataHora(e.entrou_em)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>

            <Secao icone={<FileText className="h-4 w-4" />} titulo="Vínculo declarado e comprovantes">
              {dados.declaracoes.length === 0 && dados.comprovantes.length === 0 ? (
                <p className="text-xs text-gray-500">Nenhuma autodeclaração nem comprovante.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dados.declaracoes.map((d) => (
                    <li key={d.id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-3">
                      <p className="font-semibold text-gray-900">
                        Autodeclaração · {ROTULO_TIPO_INTEGRANTE[d.tipo]} · {nomeEdicao(d.hackathon_id)}
                      </p>
                      <p className="text-gray-600">
                        {d.tipo === "ESTUDANTE"
                          ? `${vazio(d.instituicao)} · ${vazio(d.curso)}${d.periodo ? ` · ${d.periodo}º período` : ""}`
                          : `${vazio(d.organizacao)} · ${vazio(d.cargo)}`}{" "}
                        · {dataHora(d.declarada_em)}
                      </p>
                    </li>
                  ))}
                  {dados.comprovantes.map((c) => (
                    <li key={c.id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-3">
                      <p className="font-semibold text-gray-900">
                        Comprovante · {ROTULO_TIPO_INTEGRANTE[c.tipo_vinculo]} · {nomeEdicao(c.hackathon_id)}
                      </p>
                      <p className="text-gray-600">
                        {ROTULO_STATUS_COMPROVANTE[c.status]} · enviado em {dataHora(c.enviado_em)}
                        {c.motivo_recusa ? ` · motivo: ${c.motivo_recusa}` : ""}
                      </p>
                      <a
                        href={c.arquivo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-700 underline"
                      >
                        Abrir arquivo <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>

            <Secao icone={<CheckCircle2 className="h-4 w-4" />} titulo={`Termos aceitos (${dados.aceites.length})`}>
              {dados.aceites.length === 0 ? (
                <p className="text-xs text-gray-500">Nenhum termo aceito.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dados.aceites.map((a) => (
                    <li key={a.id} className="rounded-xl border border-gray-200 bg-[#F6F9F8] p-3">
                      <p className="font-semibold text-gray-900">
                        {a.titulo} <span className="font-normal text-gray-500">(versão {a.versao})</span>
                      </p>
                      <p className="text-gray-600">
                        {ROTULO_TIPO_TERMO[a.tipo] ?? a.tipo} · {nomeEdicao(a.hackathon_id)} · aceito em{" "}
                        {dataHora(a.aceito_em)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
