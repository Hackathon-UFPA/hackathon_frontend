"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  RefreshCw,
  Send,
  Trophy,
  Users,
  UsersRound,
} from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import {
  btnPrimario,
  btnSecundario,
  campo,
  dataHora,
  rotulo,
  useHackathonsDaOrganizacao,
} from "@/components/mentores/ui";
import { COR_STATUS, ROTULO_STATUS } from "@/components/plataforma/hackathon-util";
import type { FaseRubrica, SituacaoEquipe, StatusProposta } from "@/lib/api";
import { ROTULO_PAPEL } from "@/lib/api-admin";
import { STATUS_FINAIS } from "@/lib/api-fases";
import {
  CATEGORIAS_EQUIPE,
  PAPEIS_EQUIPE_INTERNA,
  ROTULO_ANDAMENTO_AVALIACAO,
  ROTULO_PROPOSTA_DA_EQUIPE,
  ROTULO_RESULTADO_PROPOSTA,
  ROTULO_SITUACAO_AVALIACAO_PAINEL,
  ROTULO_SITUACAO_EQUIPE,
  ROTULO_STATUS_PROPOSTA,
  SITUACOES_EQUIPE,
  painelAdmin,
  type AndamentoAvaliacao,
  type AvaliacaoNaLista,
  type EquipeNaLista,
  type FiltroAvaliacoesPainel,
  type FiltroEquipesPainel,
  type FiltroPropostasPainel,
  type PainelAdminResponse,
  type PropostaDaEquipe,
  type PropostaNaLista,
  type ResultadoDaProposta,
  type SituacaoAvaliacaoPainel,
  type TemaNoPainel,
} from "@/lib/api-painel-indicadores";
import { ROTULO_CATEGORIA, type CategoriaEquipe } from "@/lib/api-participante";
import { FASES_RUBRICA, ROTULO_FASE_RUBRICA } from "@/lib/api-rubrica-publica";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): painel de indicadores da edição (BE-S7-04, RF58/RF59).
 * Somente leitura: pendências que pedem ação, usuários, equipes, propostas,
 * avaliações, submissões finais e resultados homologados, com listas
 * filtráveis de equipes, propostas e avaliações. O painel não traz e-mails,
 * integrantes, notas nem pareceres. Os números vêm do banco a cada consulta
 * (sem cache) e cada consulta fica registrada na trilha de auditoria.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const btnPequeno =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-emerald-600 hover:text-emerald-700 cursor-pointer";
const LIMITE = 20;

type Aba = "indicadores" | "equipes" | "propostas" | "avaliacoes";

const COR_SITUACAO_EQUIPE: Record<SituacaoEquipe, string> = {
  EM_FORMACAO: "bg-gray-100 text-gray-700",
  AGUARDANDO_HOMOLOGACAO: "bg-amber-100 text-amber-800",
  HOMOLOGADA: "bg-emerald-100 text-emerald-800",
  NAO_HOMOLOGADA: "bg-red-100 text-red-800",
};

const COR_PROPOSTA_DA_EQUIPE: Record<PropostaDaEquipe, string> = {
  SEM_PROPOSTA: "bg-gray-100 text-gray-600",
  RASCUNHO: "bg-amber-100 text-amber-800",
  ENVIADA: "bg-emerald-100 text-emerald-800",
};

const COR_STATUS_PROPOSTA: Record<StatusProposta, string> = {
  RASCUNHO: "bg-amber-100 text-amber-800",
  ENVIADA: "bg-emerald-100 text-emerald-800",
};

const COR_ANDAMENTO: Record<AndamentoAvaliacao, string> = {
  SEM_AVALIADORES: "bg-red-100 text-red-800",
  EM_ANDAMENTO: "bg-amber-100 text-amber-800",
  CONCLUIDA: "bg-emerald-100 text-emerald-800",
};

const COR_RESULTADO: Record<ResultadoDaProposta, string> = {
  APROVADA: "bg-emerald-100 text-emerald-800",
  REPROVADA: "bg-red-100 text-red-800",
  SEM_RESULTADO: "bg-gray-100 text-gray-600",
};

const COR_SITUACAO_AVALIACAO: Record<SituacaoAvaliacaoPainel, string> = {
  PENDENTE: "bg-red-100 text-red-800",
  RASCUNHO: "bg-amber-100 text-amber-800",
  ENVIADA: "bg-emerald-100 text-emerald-800",
};

/** Percentual inteiro; null quando o total é 0 (sem divisão por zero). */
function percentual(parte: number, total: number): number | null {
  return total > 0 ? Math.round((parte / total) * 100) : null;
}

function Selo({ texto, cor }: { texto: string; cor: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${cor}`}>
      {texto}
    </span>
  );
}

function Numero({ rotuloNumero, valor, detalhe }: { rotuloNumero: string; valor: number; detalhe?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{rotuloNumero}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-gray-500">{detalhe}</p>}
    </div>
  );
}

function Barra({ rotuloBarra, valor, total, cor }: { rotuloBarra: string; valor: number; total: number; cor: string }) {
  const pct = percentual(valor, total);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-gray-700">{rotuloBarra}</span>
        <span className="font-semibold text-gray-900">
          {valor}
          {pct !== null && <span className="ml-1 text-xs font-normal text-gray-500">({pct}%)</span>}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
        <div className={`h-full rounded-full ${cor}`} style={{ width: `${pct ?? 0}%` }} />
      </div>
    </div>
  );
}

function Paginacao({
  total,
  deslocamento,
  carregando,
  aoMudar,
}: {
  total: number;
  deslocamento: number;
  carregando: boolean;
  aoMudar: (novoDeslocamento: number) => void;
}) {
  if (total <= LIMITE) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
      <span>
        {Math.min(deslocamento + 1, total)}–{Math.min(deslocamento + LIMITE, total)} de {total}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          className={btnSecundario}
          disabled={deslocamento === 0 || carregando}
          onClick={() => aoMudar(Math.max(0, deslocamento - LIMITE))}
        >
          Anterior
        </button>
        <button
          type="button"
          className={btnSecundario}
          disabled={deslocamento + LIMITE >= total || carregando}
          onClick={() => aoMudar(deslocamento + LIMITE)}
        >
          Próxima
        </button>
      </div>
    </div>
  );
}

function CabecalhoTabela({ colunas }: { colunas: string[] }) {
  return (
    <thead>
      <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
        {colunas.map((c, i) => (
          <th key={c} className={`py-2 font-semibold ${i < colunas.length - 1 ? "pr-3" : ""}`}>
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** Select de tema montado dos temas do resumo (propostas.por_tema). */
function SelectTema({
  id,
  valor,
  temas,
  aoMudar,
}: {
  id: string;
  valor: string;
  temas: TemaNoPainel[];
  aoMudar: (temaId: string) => void;
}) {
  return (
    <div>
      <label className={rotulo} htmlFor={id}>
        Tema
      </label>
      <select id={id} className={campo} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">Todos os temas</option>
        {temas.map((t) => (
          <option key={t.tema_id} value={t.tema_id}>
            {t.titulo}
            {t.ativo ? "" : " (inativo)"}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ───────────────────────────── Aba: Equipes ───────────────────────────── */

function AbaEquipes({
  hackathonId,
  temas,
  filtroInicial,
  sinalRecarga,
}: {
  hackathonId: string;
  temas: TemaNoPainel[];
  filtroInicial: FiltroEquipesPainel;
  sinalRecarga: number;
}) {
  const [filtros, setFiltros] = useState<FiltroEquipesPainel>({ ...filtroInicial });
  const [busca, setBusca] = useState(filtroInicial.busca ?? "");
  const [buscaAplicada, setBuscaAplicada] = useState((filtroInicial.busca ?? "").trim());
  const [itens, setItens] = useState<EquipeNaLista[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [recargaLocal, setRecargaLocal] = useState(0);
  /** Chave da última consulta concluída; diferente da atual = carregando. */
  const [chaveCarregada, setChaveCarregada] = useState<string | null>(null);
  const chave = `${hackathonId}|${JSON.stringify(filtros)}|${buscaAplicada}|${deslocamento}|${sinalRecarga}|${recargaLocal}`;
  const carregando = chaveCarregada !== chave;

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaAplicada(busca.trim());
      setDeslocamento(0);
    }, 400);
    return () => window.clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let vivo = true;
    painelAdmin
      .equipes(hackathonId, {
        ...filtros,
        busca: buscaAplicada || undefined,
        limite: LIMITE,
        deslocamento,
      })
      .then((pagina) => {
        if (!vivo) return;
        setItens(pagina.itens);
        setTotal(pagina.total);
        setErro(null);
        setChaveCarregada(chave);
      })
      .catch((e) => {
        if (!vivo) return;
        setErro(e);
        setChaveCarregada(chave);
      });
    return () => {
      vivo = false;
    };
  }, [chave, hackathonId, filtros, buscaAplicada, deslocamento, sinalRecarga, recargaLocal]);

  const aplicar = (parcial: FiltroEquipesPainel) => {
    setFiltros((f) => ({ ...f, ...parcial }));
    setDeslocamento(0);
  };

  const limpar = () => {
    setFiltros({});
    setBusca("");
    setDeslocamento(0);
  };

  return (
    <section className={cartao}>
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
        <UsersRound className="h-5 w-5 text-emerald-700" />
        Equipes da edição
        {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        Situação, categoria, integrantes e situação da proposta, em ordem alfabética. Os filtros se combinam. Esta
        lista não traz integrantes nem e-mails.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className={rotulo} htmlFor="painel-equipes-situacao">
            Situação
          </label>
          <select
            id="painel-equipes-situacao"
            className={campo}
            value={filtros.situacao ?? ""}
            onChange={(e) => aplicar({ situacao: (e.target.value || undefined) as SituacaoEquipe | undefined })}
          >
            <option value="">Todas as situações</option>
            {SITUACOES_EQUIPE.map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO_EQUIPE[s] ?? s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-equipes-categoria">
            Categoria
          </label>
          <select
            id="painel-equipes-categoria"
            className={campo}
            value={filtros.categoria ?? ""}
            onChange={(e) => aplicar({ categoria: (e.target.value || undefined) as CategoriaEquipe | undefined })}
          >
            <option value="">Todas as categorias</option>
            {CATEGORIAS_EQUIPE.map((c) => (
              <option key={c} value={c}>
                {ROTULO_CATEGORIA[c] ?? c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-equipes-proposta">
            Proposta
          </label>
          <select
            id="painel-equipes-proposta"
            className={campo}
            value={filtros.proposta ?? ""}
            onChange={(e) => aplicar({ proposta: (e.target.value || undefined) as PropostaDaEquipe | undefined })}
          >
            <option value="">Todas</option>
            {(Object.keys(ROTULO_PROPOSTA_DA_EQUIPE) as PropostaDaEquipe[]).map((p) => (
              <option key={p} value={p}>
                {ROTULO_PROPOSTA_DA_EQUIPE[p] ?? p}
              </option>
            ))}
          </select>
        </div>
        <SelectTema
          id="painel-equipes-tema"
          valor={filtros.tema_id ?? ""}
          temas={temas}
          aoMudar={(temaId) => aplicar({ tema_id: temaId || undefined })}
        />
        <div>
          <label className={rotulo} htmlFor="painel-equipes-busca">
            Buscar pelo nome da equipe
          </label>
          <input
            id="painel-equipes-busca"
            className={campo}
            type="search"
            maxLength={100}
            placeholder="Parte do nome…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <button type="button" className={btnSecundario} onClick={limpar}>
            Limpar filtros
          </button>
        </div>
      </div>

      {erro !== null && !carregando && (
        <div className="mt-4">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} onRetry={() => setRecargaLocal((r) => r + 1)} />
        </div>
      )}

      {carregando && itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">Carregando as equipes…</p>
      ) : itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          {total > 0 ? "Nenhuma equipe nesta página. Use Anterior para voltar." : "Nenhuma equipe atende aos filtros."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <CabecalhoTabela
              colunas={["Equipe", "Categoria", "Situação", "Integrantes", "Proposta", "Tema", "Inscrição concluída", "Homologada"]}
            />
            <tbody>
              {itens.map((e) => (
                <tr key={e.equipe_id} className="border-b border-gray-100 align-top">
                  <td className="py-2 pr-3 font-semibold text-gray-900">{e.nome ?? "Equipe sem nome"}</td>
                  <td className="py-2 pr-3 text-gray-700">{ROTULO_CATEGORIA[e.categoria] ?? e.categoria}</td>
                  <td className="py-2 pr-3">
                    <Selo texto={ROTULO_SITUACAO_EQUIPE[e.situacao] ?? e.situacao} cor={COR_SITUACAO_EQUIPE[e.situacao]} />
                  </td>
                  <td className="py-2 pr-3 text-gray-700">{e.integrantes}</td>
                  <td className="py-2 pr-3">
                    <Selo texto={ROTULO_PROPOSTA_DA_EQUIPE[e.proposta] ?? e.proposta} cor={COR_PROPOSTA_DA_EQUIPE[e.proposta]} />
                  </td>
                  <td className="py-2 pr-3 text-gray-700">{e.tema_titulo ?? "—"}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-gray-700">{dataHora(e.inscricao_concluida_em)}</td>
                  <td className="py-2 whitespace-nowrap text-gray-700">{dataHora(e.homologada_em)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacao total={total} deslocamento={deslocamento} carregando={carregando} aoMudar={setDeslocamento} />
    </section>
  );
}

/* ───────────────────────────── Aba: Propostas ───────────────────────────── */

function AbaPropostas({
  hackathonId,
  temas,
  filtroInicial,
  sinalRecarga,
}: {
  hackathonId: string;
  temas: TemaNoPainel[];
  filtroInicial: FiltroPropostasPainel;
  sinalRecarga: number;
}) {
  const [filtros, setFiltros] = useState<FiltroPropostasPainel>({ ...filtroInicial });
  const [busca, setBusca] = useState(filtroInicial.busca ?? "");
  const [buscaAplicada, setBuscaAplicada] = useState((filtroInicial.busca ?? "").trim());
  const [itens, setItens] = useState<PropostaNaLista[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [recargaLocal, setRecargaLocal] = useState(0);
  /** Chave da última consulta concluída; diferente da atual = carregando. */
  const [chaveCarregada, setChaveCarregada] = useState<string | null>(null);
  const chave = `${hackathonId}|${JSON.stringify(filtros)}|${buscaAplicada}|${deslocamento}|${sinalRecarga}|${recargaLocal}`;
  const carregando = chaveCarregada !== chave;

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaAplicada(busca.trim());
      setDeslocamento(0);
    }, 400);
    return () => window.clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let vivo = true;
    painelAdmin
      .propostas(hackathonId, {
        ...filtros,
        busca: buscaAplicada || undefined,
        limite: LIMITE,
        deslocamento,
      })
      .then((pagina) => {
        if (!vivo) return;
        setItens(pagina.itens);
        setTotal(pagina.total);
        setErro(null);
        setChaveCarregada(chave);
      })
      .catch((e) => {
        if (!vivo) return;
        setErro(e);
        setChaveCarregada(chave);
      });
    return () => {
      vivo = false;
    };
  }, [chave, hackathonId, filtros, buscaAplicada, deslocamento, sinalRecarga, recargaLocal]);

  const aplicar = (parcial: FiltroPropostasPainel) => {
    setFiltros((f) => ({ ...f, ...parcial }));
    setDeslocamento(0);
  };

  const limpar = () => {
    setFiltros({});
    setBusca("");
    setDeslocamento(0);
  };

  return (
    <section className={cartao}>
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
        <FileText className="h-5 w-5 text-emerald-700" />
        Propostas da edição
        {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        Tema, status, andamento da avaliação e decisão homologada, em ordem alfabética da equipe. Os filtros se
        combinam. Esta lista não traz o conteúdo da proposta, notas nem pareceres.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className={rotulo} htmlFor="painel-propostas-status">
            Status
          </label>
          <select
            id="painel-propostas-status"
            className={campo}
            value={filtros.status ?? ""}
            onChange={(e) => aplicar({ status: (e.target.value || undefined) as StatusProposta | undefined })}
          >
            <option value="">Todos</option>
            {(Object.keys(ROTULO_STATUS_PROPOSTA) as StatusProposta[]).map((s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS_PROPOSTA[s] ?? s}
              </option>
            ))}
          </select>
        </div>
        <SelectTema
          id="painel-propostas-tema"
          valor={filtros.tema_id ?? ""}
          temas={temas}
          aoMudar={(temaId) => aplicar({ tema_id: temaId || undefined })}
        />
        <div>
          <label className={rotulo} htmlFor="painel-propostas-resultado">
            Resultado homologado
          </label>
          <select
            id="painel-propostas-resultado"
            className={campo}
            value={filtros.resultado ?? ""}
            onChange={(e) => aplicar({ resultado: (e.target.value || undefined) as ResultadoDaProposta | undefined })}
          >
            <option value="">Todos</option>
            {(Object.keys(ROTULO_RESULTADO_PROPOSTA) as ResultadoDaProposta[]).map((r) => (
              <option key={r} value={r}>
                {ROTULO_RESULTADO_PROPOSTA[r] ?? r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-propostas-avaliacao">
            Andamento da avaliação
          </label>
          <select
            id="painel-propostas-avaliacao"
            className={campo}
            value={filtros.avaliacao ?? ""}
            onChange={(e) => aplicar({ avaliacao: (e.target.value || undefined) as AndamentoAvaliacao | undefined })}
          >
            <option value="">Todos</option>
            {(Object.keys(ROTULO_ANDAMENTO_AVALIACAO) as AndamentoAvaliacao[]).map((a) => (
              <option key={a} value={a}>
                {ROTULO_ANDAMENTO_AVALIACAO[a] ?? a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-propostas-busca">
            Buscar por título ou equipe
          </label>
          <input
            id="painel-propostas-busca"
            className={campo}
            type="search"
            maxLength={100}
            placeholder="Parte do título ou do nome…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <button type="button" className={btnSecundario} onClick={limpar}>
            Limpar filtros
          </button>
        </div>
      </div>

      {erro !== null && !carregando && (
        <div className="mt-4">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} onRetry={() => setRecargaLocal((r) => r + 1)} />
        </div>
      )}

      {carregando && itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">Carregando as propostas…</p>
      ) : itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          {total > 0
            ? "Nenhuma proposta nesta página. Use Anterior para voltar."
            : "Nenhuma proposta atende aos filtros."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <CabecalhoTabela
              colunas={["Equipe", "Título", "Tema", "Status", "Avaliadores", "Avaliações enviadas", "Andamento", "Resultado homologado", "Enviado em"]}
            />
            <tbody>
              {itens.map((p) => (
                <tr key={p.submissao_id} className="border-b border-gray-100 align-top">
                  <td className="py-2 pr-3 font-semibold text-gray-900">{p.equipe_nome ?? "Equipe sem nome"}</td>
                  <td className="py-2 pr-3 text-gray-700">{p.titulo ?? "Sem título"}</td>
                  <td className="py-2 pr-3 text-gray-700">{p.tema_titulo ?? "Sem tema"}</td>
                  <td className="py-2 pr-3">
                    <Selo texto={ROTULO_STATUS_PROPOSTA[p.status] ?? p.status} cor={COR_STATUS_PROPOSTA[p.status]} />
                  </td>
                  <td className="py-2 pr-3 text-gray-700">{p.avaliadores_designados}</td>
                  <td className="py-2 pr-3 text-gray-700">{p.avaliacoes_enviadas}</td>
                  <td className="py-2 pr-3">
                    {p.avaliacao === null ? (
                      <span className="text-gray-500" title="Rascunho sem avaliador designado">
                        —
                      </span>
                    ) : (
                      <Selo texto={ROTULO_ANDAMENTO_AVALIACAO[p.avaliacao] ?? p.avaliacao} cor={COR_ANDAMENTO[p.avaliacao]} />
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    <Selo texto={ROTULO_RESULTADO_PROPOSTA[p.resultado] ?? p.resultado} cor={COR_RESULTADO[p.resultado]} />
                  </td>
                  <td className="py-2 whitespace-nowrap text-gray-700">{dataHora(p.enviado_em)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacao total={total} deslocamento={deslocamento} carregando={carregando} aoMudar={setDeslocamento} />
    </section>
  );
}

/* ───────────────────────────── Aba: Avaliações ───────────────────────────── */

function AbaAvaliacoes({
  hackathonId,
  filtroInicial,
  sinalRecarga,
}: {
  hackathonId: string;
  filtroInicial: FiltroAvaliacoesPainel;
  sinalRecarga: number;
}) {
  const [filtros, setFiltros] = useState<FiltroAvaliacoesPainel>({ ...filtroInicial });
  const [itens, setItens] = useState<AvaliacaoNaLista[]>([]);
  const [total, setTotal] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [erro, setErro] = useState<unknown>(null);
  const [recargaLocal, setRecargaLocal] = useState(0);
  /** Chave da última consulta concluída; diferente da atual = carregando. */
  const [chaveCarregada, setChaveCarregada] = useState<string | null>(null);
  const chave = `${hackathonId}|${JSON.stringify(filtros)}|${deslocamento}|${sinalRecarga}|${recargaLocal}`;
  const carregando = chaveCarregada !== chave;
  /** Avaliadores já vistos nas páginas carregadas (id → nome), para o filtro. */
  const [avaliadoresVistos, setAvaliadoresVistos] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let vivo = true;
    painelAdmin
      .avaliacoes(hackathonId, { ...filtros, limite: LIMITE, deslocamento })
      .then((pagina) => {
        if (!vivo) return;
        setItens(pagina.itens);
        setTotal(pagina.total);
        setErro(null);
        setChaveCarregada(chave);
        setAvaliadoresVistos((anterior) => {
          const proximo = new Map(anterior);
          for (const item of pagina.itens) {
            if (item.avaliador_nome) {
              proximo.set(item.avaliador_id, item.avaliador_nome);
            } else if (!proximo.has(item.avaliador_id)) {
              proximo.set(item.avaliador_id, "Avaliador sem nome");
            }
          }
          return proximo;
        });
      })
      .catch((e) => {
        if (!vivo) return;
        setErro(e);
        setChaveCarregada(chave);
      });
    return () => {
      vivo = false;
    };
  }, [chave, hackathonId, filtros, deslocamento, sinalRecarga, recargaLocal]);

  const aplicar = (parcial: FiltroAvaliacoesPainel) => {
    setFiltros((f) => ({ ...f, ...parcial }));
    setDeslocamento(0);
  };

  const limpar = () => {
    setFiltros({});
    setDeslocamento(0);
  };

  const opcoesAvaliador = Array.from(avaliadoresVistos.entries()).sort((a, b) =>
    a[1].localeCompare(b[1], "pt-BR"),
  );
  if (filtros.avaliador_id && !avaliadoresVistos.has(filtros.avaliador_id)) {
    opcoesAvaliador.push([filtros.avaliador_id, "Avaliador selecionado"]);
  }

  return (
    <section className={cartao}>
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
        <ClipboardCheck className="h-5 w-5 text-emerald-700" />
        Avaliações designadas
        {total > 0 && <span className="text-sm font-normal text-gray-500">({total} no total)</span>}
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        Uma linha por avaliador designado, nas duas fases. Pendente é a designação sem avaliação iniciada. Esta lista
        não traz nota, parecer nem e-mail do avaliador.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className={rotulo} htmlFor="painel-avaliacoes-fase">
            Fase
          </label>
          <select
            id="painel-avaliacoes-fase"
            className={campo}
            value={filtros.fase ?? ""}
            onChange={(e) => aplicar({ fase: (e.target.value || undefined) as FaseRubrica | undefined })}
          >
            <option value="">Todas as fases</option>
            {FASES_RUBRICA.map((f) => (
              <option key={f} value={f}>
                {ROTULO_FASE_RUBRICA[f] ?? f}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-avaliacoes-situacao">
            Situação
          </label>
          <select
            id="painel-avaliacoes-situacao"
            className={campo}
            value={filtros.situacao ?? ""}
            onChange={(e) =>
              aplicar({ situacao: (e.target.value || undefined) as SituacaoAvaliacaoPainel | undefined })
            }
          >
            <option value="">Todas</option>
            {(Object.keys(ROTULO_SITUACAO_AVALIACAO_PAINEL) as SituacaoAvaliacaoPainel[]).map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO_AVALIACAO_PAINEL[s] ?? s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={rotulo} htmlFor="painel-avaliacoes-avaliador">
            Avaliador
          </label>
          <select
            id="painel-avaliacoes-avaliador"
            className={campo}
            value={filtros.avaliador_id ?? ""}
            onChange={(e) => aplicar({ avaliador_id: e.target.value || undefined })}
          >
            <option value="">Todos os avaliadores</option>
            {opcoesAvaliador.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            A lista reúne os avaliadores já vistos nas páginas carregadas; o botão em cada linha filtra na hora.
          </p>
        </div>
        <div className="flex items-end">
          <button type="button" className={btnSecundario} onClick={limpar}>
            Limpar filtros
          </button>
        </div>
      </div>

      {erro !== null && !carregando && (
        <div className="mt-4">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} onRetry={() => setRecargaLocal((r) => r + 1)} />
        </div>
      )}

      {carregando && itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">Carregando as avaliações…</p>
      ) : itens.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          {total > 0
            ? "Nenhuma avaliação nesta página. Use Anterior para voltar."
            : "Nenhuma avaliação atende aos filtros."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <CabecalhoTabela
              colunas={["Fase", "Equipe", "Proposta", "Avaliador", "Situação", "Atribuído em", "Atualizado em", ""]}
            />
            <tbody>
              {itens.map((a) => (
                <tr key={a.designacao_id} className="border-b border-gray-100 align-top">
                  <td className="py-2 pr-3 text-gray-700">{ROTULO_FASE_RUBRICA[a.fase] ?? a.fase}</td>
                  <td className="py-2 pr-3 font-semibold text-gray-900">{a.equipe_nome ?? "Equipe sem nome"}</td>
                  <td className="py-2 pr-3 text-gray-700">{a.titulo ?? "Sem título"}</td>
                  <td className="py-2 pr-3 text-gray-700">{a.avaliador_nome ?? "Avaliador sem nome"}</td>
                  <td className="py-2 pr-3">
                    <Selo texto={ROTULO_SITUACAO_AVALIACAO_PAINEL[a.situacao] ?? a.situacao} cor={COR_SITUACAO_AVALIACAO[a.situacao]} />
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap text-gray-700">{dataHora(a.atribuido_em)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap text-gray-700">{dataHora(a.atualizado_em)}</td>
                  <td className="py-2 whitespace-nowrap">
                    {filtros.avaliador_id !== a.avaliador_id && (
                      <button
                        type="button"
                        className={btnPequeno}
                        onClick={() => aplicar({ avaliador_id: a.avaliador_id })}
                      >
                        Só deste avaliador
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacao total={total} deslocamento={deslocamento} carregando={carregando} aoMudar={setDeslocamento} />
    </section>
  );
}

/* ───────────────────────────── Aba: Indicadores ───────────────────────────── */

function CartaoPendencia({
  titulo,
  contagem,
  descricao,
  children,
}: {
  titulo: string;
  contagem: number;
  descricao: string;
  children: ReactNode;
}) {
  const pendente = contagem > 0;
  return (
    <div
      className={`rounded-xl border p-4 ${pendente ? "border-amber-200 bg-amber-50/60" : "border-gray-200 bg-white opacity-60"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-bold text-gray-900">{titulo}</h3>
        <span className={`text-2xl font-bold ${pendente ? "text-amber-700" : "text-gray-400"}`}>{contagem}</span>
      </div>
      <p className="mt-1 text-xs text-gray-600">{descricao}</p>
      {pendente ? (
        <div className="mt-3 flex flex-wrap gap-2">{children}</div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-gray-500">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Nada pendente no momento.
        </p>
      )}
    </div>
  );
}

function AbaIndicadores({
  resumo,
  hackathonId,
  aoVerEquipes,
  aoVerPropostas,
  aoVerAvaliacoes,
}: {
  resumo: PainelAdminResponse;
  hackathonId: string;
  aoVerEquipes: (filtro: FiltroEquipesPainel) => void;
  aoVerPropostas: (filtro: FiltroPropostasPainel) => void;
  aoVerAvaliacoes: (filtro: FiltroAvaliacoesPainel) => void;
}) {
  const { usuarios, equipes, propostas, avaliacoes, submissoes_finais, resultados, pendencias } = resumo;
  const totalPendencias =
    pendencias.comprovantes_pendentes +
    pendencias.equipes_aguardando_homologacao +
    pendencias.propostas_sem_avaliadores +
    pendencias.avaliacoes_cientificas_nao_enviadas +
    pendencias.avaliacoes_tecnicas_nao_enviadas +
    pendencias.projetos_finais_sem_submissao +
    pendencias.solicitacoes_dados_abertas;

  const pctCientifica = percentual(avaliacoes.cientifica.enviadas, avaliacoes.cientifica.designacoes);
  const pctTecnica = percentual(avaliacoes.tecnica.enviadas, avaliacoes.tecnica.designacoes);
  const pctAprovadas =
    resultados.cientifico !== null
      ? percentual(resultados.cientifico.total_aprovadas, resultados.cientifico.total_propostas)
      : null;

  const cartaoAvaliacao = (
    titulo: string,
    dados: PainelAdminResponse["avaliacoes"]["cientifica"],
    pct: number | null,
  ) => (
    <div className="rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-bold text-gray-900">{titulo}</h3>
      {dados.designacoes === 0 ? (
        <p className="mt-2 text-sm text-gray-500">Nenhuma designação nesta fase ainda.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-gray-700">
            <strong className="text-gray-900">{dados.enviadas}</strong> de {dados.designacoes} avaliações enviadas
            {pct !== null && <span className="text-gray-500"> ({pct}%)</span>}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct ?? 0}%` }} />
          </div>
          <dl className="mt-3 space-y-1 text-sm text-gray-700">
            <div className="flex justify-between gap-2">
              <dt className="text-gray-500">Pendentes (não iniciadas)</dt>
              <dd className="font-semibold">{dados.pendentes}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-gray-500">Rascunhos</dt>
              <dd className="font-semibold">{dados.rascunhos}</dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          Pendências
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          {totalPendencias > 0
            ? `${totalPendencias} item(ns) pedindo ação nesta edição. Cada cartão leva à lista ou à tela que resolve.`
            : "Tudo certo: nenhuma pendência no momento."}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <CartaoPendencia
            titulo="Comprovantes aguardando conferência"
            contagem={pendencias.comprovantes_pendentes}
            descricao="Comprovantes de vínculo enviados por participantes e ainda não conferidos."
          >
            <Link href="/admin/comprovantes" className={btnPequeno}>
              Conferir comprovantes
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Equipes aguardando homologação"
            contagem={pendencias.equipes_aguardando_homologacao}
            descricao="Equipes com a inscrição concluída, esperando a homologação."
          >
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerEquipes({ situacao: "AGUARDANDO_HOMOLOGACAO" })}
            >
              Ver equipes
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Propostas sem avaliadores"
            contagem={pendencias.propostas_sem_avaliadores}
            descricao="Propostas enviadas que ainda não foram distribuídas entre os avaliadores."
          >
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerPropostas({ avaliacao: "SEM_AVALIADORES" })}
            >
              Ver propostas
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Avaliações científicas não enviadas"
            contagem={pendencias.avaliacoes_cientificas_nao_enviadas}
            descricao="Designações da avaliação das propostas sem avaliação enviada: soma as não iniciadas (pendentes) e os rascunhos."
          >
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerAvaliacoes({ fase: "PROPOSTA", situacao: "PENDENTE" })}
            >
              Ver pendentes
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerAvaliacoes({ fase: "PROPOSTA", situacao: "RASCUNHO" })}
            >
              Ver rascunhos
            </button>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Avaliações técnicas não enviadas"
            contagem={pendencias.avaliacoes_tecnicas_nao_enviadas}
            descricao="Designações da avaliação dos projetos finais sem avaliação enviada: soma as não iniciadas (pendentes) e os rascunhos."
          >
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerAvaliacoes({ fase: "PROJETO_FINAL", situacao: "PENDENTE" })}
            >
              Ver pendentes
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className={btnPequeno}
              onClick={() => aoVerAvaliacoes({ fase: "PROJETO_FINAL", situacao: "RASCUNHO" })}
            >
              Ver rascunhos
            </button>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Projetos finais sem submissão"
            contagem={pendencias.projetos_finais_sem_submissao}
            descricao="Equipes com proposta aprovada que ainda não enviaram a submissão final. A lista de propostas não filtra pela submissão final: abra as aprovadas e confira quais equipes ainda não enviaram."
          >
            <button type="button" className={btnPequeno} onClick={() => aoVerPropostas({ resultado: "APROVADA" })}>
              Ver propostas aprovadas
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CartaoPendencia>

          <CartaoPendencia
            titulo="Solicitações de dados abertas"
            contagem={pendencias.solicitacoes_dados_abertas}
            descricao="Pedidos de acesso ou exclusão de dados pessoais (LGPD) ainda sem resposta."
          >
            <Link href={`/admin/solicitacoes-dados?hackathon_id=${encodeURIComponent(hackathonId)}`} className={btnPequeno}>
              Responder solicitações
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CartaoPendencia>
        </div>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Users className="h-5 w-5 text-emerald-700" />
          Usuários
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Numero
            rotuloNumero="Participantes"
            valor={usuarios.participantes}
            detalhe={
              usuarios.participantes_com_conta_pendente > 0
                ? `${usuarios.participantes_com_conta_pendente} com conta pendente, aguardando a aprovação do comprovante.`
                : "Nenhum participante com conta pendente."
            }
          />
          <div className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Com conta pendente</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{usuarios.participantes_com_conta_pendente}</p>
            <p className="mt-1 text-xs text-gray-500">Aguardando a aprovação do comprovante de vínculo.</p>
          </div>
        </div>
        <h3 className="mt-5 text-sm font-bold text-gray-900">Equipe interna da organização</h3>
        <p className="mt-1 text-xs text-gray-500">
          Contas da organização dona da edição, por perfil. Participantes e DEV não entram nesta contagem.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PAPEIS_EQUIPE_INTERNA.map((papel) => {
            const contas = usuarios.equipe_interna[papel] ?? { ativas: 0, desativadas: 0 };
            return (
              <div key={papel} className="rounded-xl border border-gray-200 p-4">
                <p className="text-sm font-bold text-gray-900">{ROTULO_PAPEL[papel] ?? papel}</p>
                <p className="mt-1 text-sm text-gray-700">
                  Ativas: <strong className="text-gray-900">{contas.ativas}</strong>
                </p>
                <p className="text-sm text-gray-700">
                  Desativadas: <strong className="text-gray-900">{contas.desativadas}</strong>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <UsersRound className="h-5 w-5 text-emerald-700" />
          Equipes
          <span className="text-sm font-normal text-gray-500">({equipes.total} no total)</span>
        </h2>
        {equipes.total === 0 ? (
          <p className="mt-3 text-sm text-gray-500">Nenhuma equipe ainda nesta edição.</p>
        ) : (
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Por situação</h3>
              <div className="mt-3 space-y-3">
                {SITUACOES_EQUIPE.map((s) => (
                  <Barra
                    key={s}
                    rotuloBarra={ROTULO_SITUACAO_EQUIPE[s] ?? s}
                    valor={equipes.por_situacao[s] ?? 0}
                    total={equipes.total}
                    cor={
                      s === "HOMOLOGADA"
                        ? "bg-emerald-500"
                        : s === "AGUARDANDO_HOMOLOGACAO"
                          ? "bg-amber-500"
                          : s === "NAO_HOMOLOGADA"
                            ? "bg-red-400"
                            : "bg-gray-400"
                    }
                  />
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-900">Por categoria</h3>
              <div className="mt-3 space-y-3">
                {CATEGORIAS_EQUIPE.map((c) => (
                  <Barra
                    key={c}
                    rotuloBarra={ROTULO_CATEGORIA[c] ?? c}
                    valor={equipes.por_categoria[c] ?? 0}
                    total={equipes.total}
                    cor={c === "ESTUDANTES" ? "bg-sky-500" : c === "PROFISSIONAIS" ? "bg-teal-500" : "bg-violet-500"}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <FileText className="h-5 w-5 text-emerald-700" />
          Propostas
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Numero rotuloNumero="Total" valor={propostas.total} />
          <Numero rotuloNumero="Enviadas" valor={propostas.enviadas} />
          <Numero rotuloNumero="Rascunhos" valor={propostas.rascunhos} />
        </div>
        {propostas.por_tema.length === 0 && propostas.sem_tema.total === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Nenhuma proposta ainda nesta edição.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <CabecalhoTabela colunas={["Tema", "Total", "Enviadas", "Rascunhos"]} />
              <tbody>
                {propostas.por_tema.map((t) => (
                  <tr key={t.tema_id} className={`border-b border-gray-100 align-top ${t.ativo ? "" : "opacity-60"}`}>
                    <td className="py-2 pr-3 text-gray-900">
                      {t.titulo}
                      {!t.ativo && (
                        <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-[11px] font-bold text-gray-600">
                          inativo
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-gray-900">{t.total}</td>
                    <td className="py-2 pr-3 text-gray-700">{t.enviadas}</td>
                    <td className="py-2 text-gray-700">{t.rascunhos}</td>
                  </tr>
                ))}
                <tr className="border-b border-gray-100 align-top">
                  <td className="py-2 pr-3 font-semibold text-gray-900">Sem tema</td>
                  <td className="py-2 pr-3 font-semibold text-gray-900">{propostas.sem_tema.total}</td>
                  <td className="py-2 pr-3 text-gray-700">{propostas.sem_tema.enviadas}</td>
                  <td className="py-2 text-gray-700">{propostas.sem_tema.rascunhos}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-gray-500">
          Temas do mais ao menos escolhido, incluindo os sem proposta. Só rascunhos podem ficar sem tema.
        </p>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <ClipboardCheck className="h-5 w-5 text-emerald-700" />
          Avaliações
        </h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {cartaoAvaliacao(ROTULO_FASE_RUBRICA.PROPOSTA, avaliacoes.cientifica, pctCientifica)}
          {cartaoAvaliacao(ROTULO_FASE_RUBRICA.PROJETO_FINAL, avaliacoes.tecnica, pctTecnica)}
        </div>
        <p className="mt-3 text-xs text-gray-500">
          A avaliação dos projetos finais conta só as designações vigentes. Este painel não mostra notas nem
          pareceres.
        </p>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Send className="h-5 w-5 text-emerald-700" />
          Submissões finais
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Numero
            rotuloNumero="Enviadas"
            valor={submissoes_finais.enviadas}
            detalhe="Equipes com ao menos uma versão da submissão final."
          />
          <Numero
            rotuloNumero="Fixadas para avaliação"
            valor={submissoes_finais.fixadas_para_avaliacao}
            detalhe={
              submissoes_finais.enviadas > 0
                ? `${submissoes_finais.fixadas_para_avaliacao} de ${submissoes_finais.enviadas} já com a versão fixada para a avaliação técnica.`
                : "Versões já fixadas para a avaliação técnica."
            }
          />
        </div>
      </section>

      <section className={cartao}>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Trophy className="h-5 w-5 text-emerald-700" />
          Resultados
        </h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-bold text-gray-900">Resultado científico</h3>
            {resultados.cientifico === null ? (
              <p className="mt-2 text-sm text-gray-500">Ainda não homologado.</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-gray-700">
                  Homologado em {dataHora(resultados.cientifico.homologado_em)}.
                </p>
                <p className="mt-1 text-sm text-gray-700">
                  <strong className="text-gray-900">{resultados.cientifico.total_aprovadas}</strong> de{" "}
                  {resultados.cientifico.total_propostas} propostas aprovadas
                  {pctAprovadas !== null && <span className="text-gray-500"> ({pctAprovadas}%)</span>}.
                </p>
              </>
            )}
          </div>
          <div className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-bold text-gray-900">Resultado final</h3>
            {resultados.final === null ? (
              <p className="mt-2 text-sm text-gray-500">Ainda não homologado.</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-gray-700">Homologado em {dataHora(resultados.final.homologado_em)}.</p>
                <dl className="mt-2 space-y-1 text-sm text-gray-700">
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">Projetos</dt>
                    <dd className="font-semibold">{resultados.final.total_projetos}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">Classificados</dt>
                    <dd className="font-semibold">{resultados.final.total_classificados}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">Não aprovados</dt>
                    <dd className="font-semibold">{resultados.final.total_nao_aprovados}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>
          <Numero
            rotuloNumero="Finalistas"
            valor={resultados.finalistas}
            detalhe="Finalistas selecionados para a apresentação."
          />
        </div>
      </section>

      <p className="text-xs text-gray-500">
        Os números são consultados no banco a cada abertura (sem cache). Cada consulta a este painel fica registrada
        na trilha de auditoria.
      </p>
    </div>
  );
}

/* ───────────────────────────── Página ───────────────────────────── */

function ConteudoPainel() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");
  const edicoes = useHackathonsDaOrganizacao(user);

  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("indicadores");
  const [resumo, setResumo] = useState<PainelAdminResponse | null>(null);
  const [erroResumo, setErroResumo] = useState<unknown>(null);
  const [recargaResumo, setRecargaResumo] = useState(0);
  /** Chave da última consulta do resumo concluída; diferente da atual = carregando. */
  const [resumoCarregadoChave, setResumoCarregadoChave] = useState<string | null>(null);
  const [sinalRecarga, setSinalRecarga] = useState(0);

  // Atalhos das pendências: filtro inicial de cada lista, remontando a aba.
  const [atalhoEquipes, setAtalhoEquipes] = useState<{ filtro: FiltroEquipesPainel; versao: number }>({
    filtro: {},
    versao: 0,
  });
  const [atalhoPropostas, setAtalhoPropostas] = useState<{ filtro: FiltroPropostasPainel; versao: number }>({
    filtro: {},
    versao: 0,
  });
  const [atalhoAvaliacoes, setAtalhoAvaliacoes] = useState<{ filtro: FiltroAvaliacoesPainel; versao: number }>({
    filtro: {},
    versao: 0,
  });

  const semEdicoes = edicoes !== null && edicoes.length === 0;
  const inicial =
    edicoes?.find((h) => h.id === hackathonParam) ??
    edicoes?.find((h) => h.status !== null && h.status !== undefined && !STATUS_FINAIS.includes(h.status)) ??
    edicoes?.[0];
  const hackathonId = selecionada ?? inicial?.id ?? "";
  const edicaoAtual = edicoes?.find((h) => h.id === hackathonId);
  /** Só exibe o resumo da edição escolhida; o da anterior some enquanto carrega. */
  const resumoDaEdicao = resumo?.edicao.id === hackathonId ? resumo : null;
  const statusAtual = resumoDaEdicao?.edicao.status ?? edicaoAtual?.status ?? null;
  const temas = resumoDaEdicao?.propostas.por_tema ?? [];

  const chaveResumo = `${hackathonId}|${recargaResumo}`;
  const carregandoResumo = hackathonId !== "" && resumoCarregadoChave !== chaveResumo;

  useEffect(() => {
    if (!pronto || !user || !hackathonId) return;
    let vivo = true;
    painelAdmin
      .indicadores(hackathonId)
      .then((dados) => {
        if (!vivo) return;
        setResumo(dados);
        setErroResumo(null);
        setResumoCarregadoChave(chaveResumo);
      })
      .catch((e) => {
        if (!vivo) return;
        setErroResumo(e);
        setResumoCarregadoChave(chaveResumo);
      });
    return () => {
      vivo = false;
    };
  }, [pronto, user, hackathonId, chaveResumo]);

  const atualizar = () => {
    if (!hackathonId) return;
    setRecargaResumo((r) => r + 1);
    setSinalRecarga((s) => s + 1);
  };

  const trocarEdicao = (id: string) => {
    setSelecionada(id);
    setAba("indicadores");
    setErroResumo(null);
    setAtalhoEquipes((a) => ({ filtro: {}, versao: a.versao + 1 }));
    setAtalhoPropostas((a) => ({ filtro: {}, versao: a.versao + 1 }));
    setAtalhoAvaliacoes((a) => ({ filtro: {}, versao: a.versao + 1 }));
  };

  const verEquipes = (filtro: FiltroEquipesPainel) => {
    setAtalhoEquipes((a) => ({ filtro, versao: a.versao + 1 }));
    setAba("equipes");
  };
  const verPropostas = (filtro: FiltroPropostasPainel) => {
    setAtalhoPropostas((a) => ({ filtro, versao: a.versao + 1 }));
    setAba("propostas");
  };
  const verAvaliacoes = (filtro: FiltroAvaliacoesPainel) => {
    setAtalhoAvaliacoes((a) => ({ filtro, versao: a.versao + 1 }));
    setAba("avaliacoes");
  };

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para acompanhar os indicadores da edição.{" "}
          <Link href="/login" className="font-semibold text-emerald-700 underline">
            Entrar
          </Link>
        </p>
      </div>
    );
  }

  const abas: { id: Aba; rotuloAba: string; total?: number }[] = [
    { id: "indicadores", rotuloAba: "Indicadores" },
    { id: "equipes", rotuloAba: "Equipes", total: resumoDaEdicao?.equipes.total },
    { id: "propostas", rotuloAba: "Propostas", total: resumoDaEdicao?.propostas.total },
    {
      id: "avaliacoes",
      rotuloAba: "Avaliações",
      total:
        resumoDaEdicao !== null
          ? resumoDaEdicao.avaliacoes.cientifica.designacoes + resumoDaEdicao.avaliacoes.tecnica.designacoes
          : undefined,
    },
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <BarChart3 className="h-6 w-6 text-emerald-700" />
          Painel de indicadores
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Acompanhe a edição em números: pendências que pedem ação, usuários, equipes, propostas, avaliações,
          submissões finais e resultados. Somente leitura — este painel não mostra e-mails, integrantes, notas nem
          pareceres.
        </p>
      </header>

      <div className={cartao}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <label className={rotulo} htmlFor="painel-edicao">
              Edição
            </label>
            <select
              id="painel-edicao"
              className={campo}
              value={hackathonId}
              onChange={(e) => trocarEdicao(e.target.value)}
            >
              {(edicoes ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome || "Sem nome"}
                  {h.status ? ` (${ROTULO_STATUS[h.status] ?? h.status})` : ""}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={btnPrimario}
            onClick={atualizar}
            disabled={carregandoResumo || !hackathonId}
          >
            <RefreshCw className="h-4 w-4" />
            {carregandoResumo ? "Atualizando…" : "Atualizar"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-600">
          {statusAtual !== null && (
            <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${COR_STATUS[statusAtual]}`}>
              {ROTULO_STATUS[statusAtual] ?? statusAtual}
            </span>
          )}
          {resumoDaEdicao !== null && <span>Dados gerados em {dataHora(resumoDaEdicao.gerado_em)}.</span>}
          {carregandoResumo && resumoDaEdicao === null && <span>Carregando os indicadores…</span>}
        </div>
        {semEdicoes && (
          <p className="mt-2 text-sm text-gray-500">
            Nenhuma edição da sua organização ainda. Crie uma edição para acompanhar os indicadores dela aqui.
          </p>
        )}
      </div>

      {erroResumo !== null && (
        <ApiErrorAlert
          erro={erroResumo}
          onClose={() => setErroResumo(null)}
          onRetry={() => setRecargaResumo((r) => r + 1)}
        />
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Seções do painel">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={aba === a.id}
            className={
              aba === a.id
                ? "inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
                : btnSecundario
            }
            onClick={() => setAba(a.id)}
          >
            {a.rotuloAba}
            {a.total !== undefined && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${aba === a.id ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"}`}
              >
                {a.total}
              </span>
            )}
          </button>
        ))}
      </nav>

      {aba === "indicadores" &&
        (resumoDaEdicao !== null ? (
          <AbaIndicadores
            resumo={resumoDaEdicao}
            hackathonId={hackathonId}
            aoVerEquipes={verEquipes}
            aoVerPropostas={verPropostas}
            aoVerAvaliacoes={verAvaliacoes}
          />
        ) : edicoes === null || carregandoResumo ? (
          <p className="text-sm text-gray-500">Carregando os indicadores…</p>
        ) : semEdicoes ? (
          <p className="text-sm text-gray-500">Nenhuma edição para acompanhar ainda.</p>
        ) : (
          <p className="text-sm text-gray-500">
            Os indicadores não carregaram. Use Atualizar para tentar de novo — as abas de listas continuam
            disponíveis.
          </p>
        ))}

      {aba === "equipes" && hackathonId !== "" && (
        <AbaEquipes
          key={`${hackathonId}-equipes-${atalhoEquipes.versao}`}
          hackathonId={hackathonId}
          temas={temas}
          filtroInicial={atalhoEquipes.filtro}
          sinalRecarga={sinalRecarga}
        />
      )}

      {aba === "propostas" && hackathonId !== "" && (
        <AbaPropostas
          key={`${hackathonId}-propostas-${atalhoPropostas.versao}`}
          hackathonId={hackathonId}
          temas={temas}
          filtroInicial={atalhoPropostas.filtro}
          sinalRecarga={sinalRecarga}
        />
      )}

      {aba === "avaliacoes" && hackathonId !== "" && (
        <AbaAvaliacoes
          key={`${hackathonId}-avaliacoes-${atalhoAvaliacoes.versao}`}
          hackathonId={hackathonId}
          filtroInicial={atalhoAvaliacoes.filtro}
          sinalRecarga={sinalRecarga}
        />
      )}
    </main>
  );
}

export default function PainelIndicadoresPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoPainel />
    </Suspense>
  );
}
