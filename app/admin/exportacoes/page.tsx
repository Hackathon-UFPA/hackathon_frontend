"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileDown, History } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, dataHora, rotulo } from "@/components/mentores/ui";
import { hackathons as hackathonsApi, type HackathonResponse, type SituacaoEquipe } from "@/lib/api";
import {
  exportacoesAdmin,
  ROTULO_ANDAMENTO,
  ROTULO_CONJUNTO,
  type ConjuntoExportacao,
  type ExportacaoDisponivel,
  type ExportacaoRegistrada,
} from "@/lib/api-exportacoes";
import { ROTULO_CATEGORIA, ROTULO_TIPO_INTEGRANTE } from "@/lib/api-participante";
import { ROTULO_SITUACAO_RESULTADO_FINAL } from "@/lib/api-resultado-final";
import { ROTULO_FASE_RUBRICA } from "@/lib/api-rubrica-publica";
import { useSession } from "@/lib/useSession";

/**
 * Organizador (e DEV): exportação em CSV (BE-S7-08, RF63). Baixa inscritos,
 * avaliações agregadas e os resultados homologados da edição. Cada exportação
 * é registrada pelo backend (quem, conjunto, filtros e linhas) e aparece no
 * histórico. Antes da homologação, os arquivos de resultados saem só com o
 * cabeçalho.
 */

const cartao = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6";
const ENCERRADOS = ["FINALIZADO", "CANCELADO"];
const LIMITE_HISTORICO = 20;

const ROTULO_SITUACAO_EQUIPE: Record<SituacaoEquipe, string> = {
  EM_FORMACAO: "Em formação",
  AGUARDANDO_HOMOLOGACAO: "Aguardando homologação",
  HOMOLOGADA: "Homologada",
  NAO_HOMOLOGADA: "Não homologada",
};

type Filtros = Record<string, string>;

function textoFiltros(filtros: Record<string, unknown>): string {
  const entradas = Object.entries(filtros);
  if (entradas.length === 0) return "Sem filtros";
  return entradas
    .map(([chave, valor]) => `${chave}: ${typeof valor === "boolean" ? (valor ? "SIM" : "NÃO") : String(valor)}`)
    .join(" · ");
}

function Opcoes({
  valores,
  rotulos,
}: {
  valores: readonly string[];
  rotulos: Record<string, string>;
}) {
  return (
    <>
      <option value="">Todos</option>
      {valores.map((v) => (
        <option key={v} value={v}>
          {rotulos[v] ?? v}
        </option>
      ))}
    </>
  );
}

function CartaoConjunto({
  item,
  filtros,
  onFiltros,
  baixando,
  onBaixar,
}: {
  item: ExportacaoDisponivel;
  filtros: Filtros;
  onFiltros: (f: Filtros) => void;
  baixando: boolean;
  onBaixar: () => void;
}) {
  const definir = (chave: string, valor: string) => onFiltros({ ...filtros, [chave]: valor });
  const seletor = (chave: string, titulo: string, valores: readonly string[], rotulos: Record<string, string>) => (
    <div>
      <label className={rotulo} htmlFor={`exp-${item.conjunto}-${chave}`}>
        {titulo}
      </label>
      <select
        id={`exp-${item.conjunto}-${chave}`}
        className={campo}
        value={filtros[chave] ?? ""}
        onChange={(e) => definir(chave, e.target.value)}
        disabled={baixando}
      >
        <Opcoes valores={valores} rotulos={rotulos} />
      </select>
    </div>
  );

  return (
    <section className={cartao}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <FileDown className="h-5 w-5 text-emerald-700" />
            {ROTULO_CONJUNTO[item.conjunto]}
          </h2>
          <p className="mt-1 max-w-xl text-sm text-gray-600">{item.descricao}</p>
        </div>
        <button type="button" className={btnPrimario} onClick={onBaixar} disabled={baixando}>
          <Download className="h-4 w-4" />
          {baixando ? "Gerando…" : "Baixar CSV"}
        </button>
      </div>

      {item.conjunto === "INSCRITOS" && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Este é o único arquivo com dados pessoais de contato (nome e e-mail dos integrantes). Guarde o arquivo com
          cuidado e compartilhe só com quem precisa acompanhar as inscrições.
        </p>
      )}
      {(item.conjunto === "RESULTADOS_CIENTIFICOS" || item.conjunto === "RESULTADOS_FINAIS") && (
        <p className="mt-3 text-xs text-gray-500">
          O arquivo traz o retrato homologado. Antes da homologação, ele sai só com o cabeçalho.
        </p>
      )}
      {item.conjunto === "AVALIACOES" && (
        <p className="mt-3 text-xs text-gray-500">
          As avaliações saem agregadas por proposta ou projeto: sem identificar avaliador e sem nota individual.
        </p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {item.conjunto === "INSCRITOS" && (
          <>
            {seletor("situacao_equipe", "Situação da equipe", Object.keys(ROTULO_SITUACAO_EQUIPE), ROTULO_SITUACAO_EQUIPE)}
            {seletor("categoria", "Categoria", Object.keys(ROTULO_CATEGORIA), ROTULO_CATEGORIA)}
            {seletor("tipo_integrante", "Tipo de integrante", Object.keys(ROTULO_TIPO_INTEGRANTE), ROTULO_TIPO_INTEGRANTE)}
          </>
        )}
        {item.conjunto === "AVALIACOES" && (
          <>
            {seletor("fase", "Fase", Object.keys(ROTULO_FASE_RUBRICA), ROTULO_FASE_RUBRICA)}
            {seletor("andamento", "Andamento", Object.keys(ROTULO_ANDAMENTO), ROTULO_ANDAMENTO)}
          </>
        )}
        {item.conjunto === "RESULTADOS_CIENTIFICOS" &&
          seletor("aprovada", "Aprovada", ["true", "false"], { true: "Sim", false: "Não" })}
        {item.conjunto === "RESULTADOS_FINAIS" && (
          <>
            {seletor("situacao", "Situação", Object.keys(ROTULO_SITUACAO_RESULTADO_FINAL), ROTULO_SITUACAO_RESULTADO_FINAL)}
            <div>
              <label className={rotulo} htmlFor={`exp-${item.conjunto}-trilha_codigo`}>
                Código da trilha
              </label>
              <input maxLength={100}
                id={`exp-${item.conjunto}-trilha_codigo`}
                className={campo}
                value={filtros.trilha_codigo ?? ""}
                onChange={(e) => definir("trilha_codigo", e.target.value)}
                placeholder="Ex.: IDEIAS_INOVADORAS"
                disabled={baixando}
              />
            </div>
          </>
        )}
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer text-xs font-semibold text-gray-600">
          Colunas do arquivo ({item.colunas.length})
        </summary>
        <p className="mt-2 break-words font-mono text-[11px] leading-relaxed text-gray-500">{item.colunas.join(", ")}</p>
      </details>
    </section>
  );
}

function ConteudoExportacoes() {
  const { user, pronto } = useSession(["ORGANIZADOR"]);
  const searchParams = useSearchParams();
  const hackathonParam = searchParams.get("hackathon");

  const [edicoes, setEdicoes] = useState<HackathonResponse[]>([]);
  const [hackathonId, setHackathonId] = useState<string>("");
  const [catalogo, setCatalogo] = useState<ExportacaoDisponivel[]>([]);
  const [filtrosPorConjunto, setFiltrosPorConjunto] = useState<Record<string, Filtros>>({});
  const [historico, setHistorico] = useState<ExportacaoRegistrada[]>([]);
  const [totalHistorico, setTotalHistorico] = useState(0);
  const [deslocamento, setDeslocamento] = useState(0);
  const [filtroHistorico, setFiltroHistorico] = useState<string>("");
  const [baixando, setBaixando] = useState<ConjuntoExportacao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarHistorico = useCallback(
    async (id: string, desloc: number, conjunto: string) => {
      const pagina = await exportacoesAdmin.historico(id, {
        conjunto: conjunto ? (conjunto as ConjuntoExportacao) : undefined,
        limite: LIMITE_HISTORICO,
        deslocamento: desloc,
      });
      setHistorico(pagina.itens);
      setTotalHistorico(pagina.total);
    },
    [],
  );

  const carregar = useCallback(
    async (id: string) => {
      setCarregando(true);
      setErro(null);
      try {
        const [cat] = await Promise.all([exportacoesAdmin.catalogo(id), carregarHistorico(id, 0, "")]);
        setCatalogo(cat.itens);
        setDeslocamento(0);
        setFiltroHistorico("");
      } catch (e) {
        setErro(e);
      } finally {
        setCarregando(false);
      }
    },
    [carregarHistorico],
  );

  useEffect(() => {
    if (!pronto || !user) return;
    // Só as edições da organização: o backend recusa exportar edição de outra organização (403).
    hackathonsApi
      .daMinhaOrganizacao()
      .then((lista) => {
        setEdicoes(lista);
        const inicial =
          lista.find((h) => h.id === hackathonParam) ?? lista.find((h) => !ENCERRADOS.includes(h.status ?? "")) ?? lista[0];
        if (inicial) {
          setHackathonId(inicial.id);
          void carregar(inicial.id);
        } else {
          setCarregando(false);
        }
      })
      .catch((e) => {
        setErro(e);
        setCarregando(false);
      });
  }, [pronto, user, hackathonParam, carregar]);

  const baixar = async (item: ExportacaoDisponivel) => {
    setBaixando(item.conjunto);
    setErro(null);
    setAviso(null);
    try {
      const filtros = filtrosPorConjunto[item.conjunto] ?? {};
      const limpos: Record<string, string | boolean | undefined> = {};
      for (const chave of item.filtros) {
        const valor = filtros[chave];
        if (valor === undefined || valor === "") continue;
        limpos[chave] = chave === "aprovada" ? valor === "true" : valor;
      }
      await exportacoesAdmin.baixar(hackathonId, item, limpos);
      setAviso(`Arquivo de ${ROTULO_CONJUNTO[item.conjunto].toLowerCase()} baixado. A exportação entrou no histórico abaixo.`);
      await carregarHistorico(hackathonId, 0, filtroHistorico);
      setDeslocamento(0);
    } catch (e) {
      setErro(e);
    } finally {
      setBaixando(null);
    }
  };

  const mudarPaginaHistorico = async (novoDeslocamento: number) => {
    setErro(null);
    try {
      await carregarHistorico(hackathonId, novoDeslocamento, filtroHistorico);
      setDeslocamento(novoDeslocamento);
    } catch (e) {
      setErro(e);
    }
  };

  const mudarFiltroHistorico = async (conjunto: string) => {
    setFiltroHistorico(conjunto);
    setErro(null);
    try {
      await carregarHistorico(hackathonId, 0, conjunto);
      setDeslocamento(0);
    } catch (e) {
      setErro(e);
    }
  };

  if (!pronto) return <p className="p-6 text-sm text-gray-500">Carregando…</p>;
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-gray-600">
          Entre com sua conta de organizador para exportar os dados da edição.{" "}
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
        <h1 className="text-xl font-bold text-gray-900">Exportação em CSV</h1>
        <p className="mt-1 text-sm text-gray-600">
          Baixe os inscritos, o andamento das avaliações e os resultados homologados da edição. Cada download é
          registrado no histórico. No Excel em português, se o arquivo abrir em uma coluna só, use Dados → De Texto/CSV.
        </p>
      </header>

      <div className={cartao}>
        <label className={rotulo} htmlFor="exp-edicao">
          Edição
        </label>
        <select
          id="exp-edicao"
          className={campo}
          value={hackathonId}
          onChange={(e) => {
            setHackathonId(e.target.value);
            void carregar(e.target.value);
          }}
        >
          {edicoes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.nome || "Sem nome"}{h.status ? ` (${h.status})` : ""}
            </option>
          ))}
        </select>
      </div>

      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
      {aviso && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {aviso}
        </p>
      )}

      {carregando ? (
        <p className="text-sm text-gray-500">Carregando o catálogo de exportações…</p>
      ) : (
        catalogo.map((item) => (
          <CartaoConjunto
            key={item.conjunto}
            item={item}
            filtros={filtrosPorConjunto[item.conjunto] ?? {}}
            onFiltros={(f) => setFiltrosPorConjunto((atual) => ({ ...atual, [item.conjunto]: f }))}
            baixando={baixando === item.conjunto}
            onBaixar={() => void baixar(item)}
          />
        ))
      )}

      <section className={cartao}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <History className="h-5 w-5 text-emerald-700" />
            Histórico de exportações
          </h2>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-gray-600" htmlFor="exp-hist-conjunto">
              Conjunto
            </label>
            <select
              id="exp-hist-conjunto"
              className={campo}
              value={filtroHistorico}
              onChange={(e) => void mudarFiltroHistorico(e.target.value)}
            >
              <Opcoes valores={Object.keys(ROTULO_CONJUNTO)} rotulos={ROTULO_CONJUNTO} />
            </select>
          </div>
        </div>
        <p className="mt-1 text-xs text-gray-500">
          O registro guarda quem exportou, o conjunto, os filtros e quantas linhas saíram — nunca os dados exportados.
          Uma exportação não concluída foi interrompida no meio; compare as linhas com o arquivo recebido.
        </p>

        {historico.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Nenhuma exportação registrada nesta edição ainda.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-3 font-semibold">Conjunto</th>
                  <th className="py-2 pr-3 font-semibold">Exportado por</th>
                  <th className="py-2 pr-3 font-semibold">Início</th>
                  <th className="py-2 pr-3 font-semibold">Linhas</th>
                  <th className="py-2 pr-3 font-semibold">Filtros</th>
                  <th className="py-2 font-semibold">Situação</th>
                </tr>
              </thead>
              <tbody>
                {historico.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 align-top">
                    <td className="py-2 pr-3 font-semibold text-gray-900">{ROTULO_CONJUNTO[r.conjunto]}</td>
                    <td className="py-2 pr-3 text-gray-700">{r.usuario_nome ?? "—"}</td>
                    <td className="py-2 pr-3 text-gray-700">{dataHora(r.iniciada_em)}</td>
                    <td className="py-2 pr-3 text-gray-700">{r.total_linhas ?? "—"}</td>
                    <td className="py-2 pr-3 text-xs text-gray-600">{textoFiltros(r.filtros)}</td>
                    <td className="py-2">
                      {r.concluida ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          Concluída
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          Não concluída
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalHistorico > LIMITE_HISTORICO && (
          <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
            <span>
              {deslocamento + 1}–{Math.min(deslocamento + LIMITE_HISTORICO, totalHistorico)} de {totalHistorico}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento === 0}
                onClick={() => void mudarPaginaHistorico(Math.max(0, deslocamento - LIMITE_HISTORICO))}
              >
                Anterior
              </button>
              <button
                type="button"
                className={btnSecundario}
                disabled={deslocamento + LIMITE_HISTORICO >= totalHistorico}
                onClick={() => void mudarPaginaHistorico(deslocamento + LIMITE_HISTORICO)}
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

export default function ExportacoesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-gray-500">Carregando…</p>}>
      <ConteudoExportacoes />
    </Suspense>
  );
}
