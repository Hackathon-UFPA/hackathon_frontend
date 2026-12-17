"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileText, GitBranch, History, Lock, RefreshCw, ShieldCheck, Upload, X } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, rotulo } from "@/components/mentores/ui";
import { ApiError } from "@/lib/api";
import { dataUtc, formatarPrazo, tempoAtePrazo, type Marco } from "@/lib/api-mentoria";
import {
  conferirPdf,
  estadoRepositorio,
  formatarTamanho,
  lerRepositorio,
  novaChaveEnvio,
  submissaoFinal as api,
  type SubmissaoFinal as Submissao,
} from "@/lib/api-submissao-final";

type Autor = (usuarioId: string) => string | null | undefined;

const TOM: Record<"ok" | "alerta" | "neutro", string> = {
  ok: "bg-emerald-100 text-emerald-800",
  alerta: "bg-red-100 text-red-800",
  neutro: "bg-gray-100 text-gray-700",
};

/** Botão de download do PDF de uma versão (download autenticado). */
function BotaoRelatorio({ dados, discreto = false }: { dados: Submissao; discreto?: boolean }) {
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  return (
    <>
      <button
        type="button"
        disabled={baixando}
        onClick={async () => {
          setBaixando(true);
          setErro(null);
          try {
            await api.baixarRelatorio(dados.relatorio.url, `relatorio-final-v${dados.numero_versao}.pdf`);
          } catch (e) {
            setErro(e);
          } finally {
            setBaixando(false);
          }
        }}
        className={discreto ? "inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer disabled:opacity-50" : btnSecundario}
      >
        <Download className={discreto ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
        {baixando ? "Baixando..." : `${discreto ? "PDF" : "Relatório (PDF"}, ${formatarTamanho(dados.relatorio.tamanho_bytes)}${discreto ? "" : ")"}`}
      </button>
      {erro !== null && (
        <div className="mt-2 w-full">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />
        </div>
      )}
    </>
  );
}

/** Verificação do repositório sob demanda (RN19). Não é monitoramento contínuo. */
function VerificarRepositorio({ dados, onVerificado }: { dados: Submissao; onVerificado: (s: Submissao) => void }) {
  const [verificando, setVerificando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  return (
    <>
      <button
        type="button"
        disabled={verificando}
        onClick={async () => {
          setVerificando(true);
          setErro(null);
          try {
            const r = await api.revalidar(dados.equipe_id, dados.versao_id);
            onVerificado({
              ...dados,
              repositorio: { ...dados.repositorio, estado_revalidacao: r.estado, revalidado_em: r.verificado_em },
            });
          } catch (e) {
            setErro(
              e instanceof ApiError && e.status === 429
                ? new ApiError(429, `Verificação feita há pouco. Tente de novo em ${e.retryAfter ?? 60} s.`)
                : e
            );
          } finally {
            setVerificando(false);
          }
        }}
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${verificando ? "animate-spin" : ""}`} aria-hidden="true" />
        {verificando ? "Verificando no GitHub..." : "Verificar repositório agora"}
      </button>
      {erro !== null && (
        <div className="mt-2 w-full">
          <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />
        </div>
      )}
    </>
  );
}

/** Versões anteriores (RF46): a vigente fica em cima, no Registro. */
function Historico({ equipeId, vigenteId, autor }: { equipeId: string; vigenteId: string; autor?: Autor }) {
  const [versoes, setVersoes] = useState<Submissao[] | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  useEffect(() => {
    let vivo = true;
    api
      .versoes(equipeId)
      .then((v) => vivo && setVersoes(v))
      .catch((e: unknown) => vivo && setErro(e));
    return () => {
      vivo = false;
    };
  }, [equipeId, vigenteId]);

  if (erro !== null) return <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />;
  if (versoes === null) return <div className="h-12 animate-pulse rounded-lg bg-violet-50" aria-busy="true" />;

  const anteriores = versoes.filter((v) => v.versao_id !== vigenteId);
  if (!anteriores.length) return <p className="text-xs text-gray-500">Não há versões anteriores.</p>;

  return (
    <ol className="divide-y divide-violet-100 rounded-lg border border-violet-100 bg-white" aria-label="Versões anteriores">
      {anteriores.map((v) => {
        const nome = autor?.(v.enviado_por);
        return (
          <li key={v.versao_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-gray-700">
            <span>
              <strong className="font-semibold text-gray-900">Versão {v.numero_versao}</strong> · {formatarPrazo(v.enviado_em)}
              {nome ? <> · {nome}</> : null}
              <span className="block truncate text-gray-500">{v.repositorio.url.replace("https://github.com/", "")}</span>
            </span>
            <BotaoRelatorio dados={v} discreto />
          </li>
        );
      })}
    </ol>
  );
}

/** Versão vigente: repositório, relatório, versão, protocolo e autoria. */
function Registro({
  dados,
  marco,
  autor,
  aviso,
  onAtualizado,
  acaoReenvio,
}: {
  dados: Submissao;
  marco: Marco;
  autor?: Autor;
  aviso?: string | null;
  onAtualizado: (s: Submissao) => void;
  acaoReenvio?: ReactNode;
}) {
  const [verHistorico, setVerHistorico] = useState(false);
  const nome = autor?.(dados.enviado_por);
  // O prazo mudou depois do envio (prorrogação): mostra o que valia na hora.
  const prorrogado = dataUtc(dados.data_limite_no_envio).getTime() !== dataUtc(marco.data_limite).getTime();
  const verificacao = estadoRepositorio(dados.repositorio.estado_revalidacao);

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
      {aviso && (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">
          {aviso}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800">
          Versão {dados.numero_versao}
          {dados.numero_versao > 1 ? " (vigente)" : ""}
        </span>
        <span className="text-[11px] text-gray-500">
          Protocolo <code className="font-mono text-gray-700">{dados.protocolo}</code>
        </span>
      </div>
      <p className="text-xs text-gray-600">
        Enviada{" "}
        {nome ? (
          <>
            por <strong className="font-semibold text-gray-900">{nome}</strong>{" "}
          </>
        ) : null}
        em {formatarPrazo(dados.enviado_em)}
        {prorrogado && <> · prazo no envio: {formatarPrazo(dados.data_limite_no_envio)}</>}
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={dados.repositorio.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:border-emerald-500"
        >
          <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{dados.repositorio.url.replace("https://github.com/", "")}</span>
          <span className="sr-only">(abre em nova aba)</span>
        </a>
        <BotaoRelatorio dados={dados} />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500">
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Público no envio ({formatarPrazo(dados.repositorio.validado_em)})
        </span>
        {verificacao && dados.repositorio.revalidado_em && (
          <span className={`rounded-full px-2 py-0.5 font-bold ${TOM[verificacao.tom]}`}>
            {verificacao.texto} · {formatarPrazo(dados.repositorio.revalidado_em)}
          </span>
        )}
        <VerificarRepositorio dados={dados} onVerificado={onAtualizado} />
      </div>

      {dados.numero_versao > 1 && (
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={verHistorico}
            onClick={() => setVerHistorico((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-violet-800 hover:underline cursor-pointer"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            {verHistorico ? "Ocultar versões anteriores" : `Ver versões anteriores (${dados.numero_versao - 1})`}
          </button>
          {verHistorico && <Historico equipeId={dados.equipe_id} vigenteId={dados.versao_id} autor={autor} />}
        </div>
      )}

      {acaoReenvio}
    </div>
  );
}

/** Formulário do líder: primeiro envio ou nova versão (repositório GitHub público + PDF). */
function Formulario({
  equipeId,
  marco,
  atual,
  onEnviada,
  onCancelar,
}: {
  equipeId: string;
  marco: Marco;
  /** Versão vigente quando é um reenvio. */
  atual?: Submissao;
  onEnviada: (s: Submissao) => void;
  onCancelar?: () => void;
}) {
  const reenvio = !!atual;
  const [repo, setRepo] = useState(atual?.repositorio.url ?? "");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // Mesma chave enquanto o conteúdo não muda: repetir após falha de rede não cria versão duplicada.
  const [chave, setChave] = useState(novaChaveEnvio);
  const inputArquivo = useRef<HTMLInputElement>(null);
  const id = `final-${marco.id}`;

  const { url, erro: erroRepo } = lerRepositorio(repo);
  // Erro de validação do servidor para o repositório (422) aparece junto do campo
  const erroRepoServidor =
    erro instanceof ApiError && erro.status === 422 && /reposit/i.test(erro.message) ? erro.message : null;
  const pronto = !!url && !!arquivo && !erroArquivo;

  const escolher = async (f: File | undefined) => {
    setErro(null);
    setArquivo(null);
    setErroArquivo(null);
    setChave(novaChaveEnvio());
    if (!f) return;
    const problema = await conferirPdf(f);
    if (problema) {
      setErroArquivo(problema);
      if (inputArquivo.current) inputArquivo.current.value = "";
    } else {
      setArquivo(f);
    }
  };

  const enviar = async () => {
    if (!url || !arquivo || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      onEnviada(await api.enviar(equipeId, url, arquivo, { reenvio, chave }));
    } catch (e) {
      setErro(e);
      setConfirmando(false);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pronto) setConfirmando(true);
      }}
      className="mt-4 space-y-4 rounded-2xl border border-violet-200 bg-white p-4 sm:p-5"
    >
      {reenvio && (
        <p className="text-sm font-bold text-gray-900">Enviar nova versão (substitui a versão {atual?.numero_versao})</p>
      )}
      <div>
        <label htmlFor={`${id}-repo`} className={rotulo}>
          Repositório do projeto (GitHub público)
        </label>
        <input maxLength={2048}
          id={`${id}-repo`}
          type="url"
          inputMode="url"
          autoComplete="off"
          required
          disabled={confirmando || enviando}
          aria-invalid={!!(erroRepo || erroRepoServidor)}
          aria-describedby={`${id}-repo-ajuda`}
          className={`${campo} ${erroRepo || erroRepoServidor ? "border-red-400" : ""}`}
          placeholder="https://github.com/sua-equipe/projeto"
          value={repo}
          onChange={(e) => {
            setRepo(e.target.value);
            setChave(novaChaveEnvio());
            if (erroRepoServidor) setErro(null);
          }}
        />
        <p id={`${id}-repo-ajuda`} className={`mt-1 text-xs ${erroRepo || erroRepoServidor ? "text-red-700" : "text-gray-500"}`}>
          {erroRepo ?? erroRepoServidor ?? "O servidor confere no GitHub se o repositório existe e está público."}
        </p>
      </div>

      <div>
        <label htmlFor={`${id}-pdf`} className={rotulo}>
          Relatório final (PDF, até 10 MB)
        </label>
        {arquivo ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
            <span className="flex min-w-0 items-center gap-2 text-sm text-gray-800">
              <FileText className="h-4 w-4 shrink-0 text-violet-700" aria-hidden="true" />
              <span className="truncate">{arquivo.name}</span>
              <span className="shrink-0 text-xs text-gray-500">{formatarTamanho(arquivo.size)}</span>
            </span>
            {!confirmando && !enviando && (
              <button
                type="button"
                onClick={() => {
                  setArquivo(null);
                  setChave(novaChaveEnvio());
                  if (inputArquivo.current) inputArquivo.current.value = "";
                }}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-200 hover:text-gray-800 cursor-pointer"
                aria-label="Remover arquivo"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : null}
        <input
          ref={inputArquivo}
          id={`${id}-pdf`}
          type="file"
          accept="application/pdf,.pdf"
          disabled={confirmando || enviando}
          className={arquivo ? "sr-only" : `${campo} file:mr-3 file:rounded-lg file:border-0 file:bg-violet-100 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-violet-800`}
          aria-describedby={`${id}-pdf-ajuda`}
          onChange={(e) => escolher(e.target.files?.[0])}
        />
        <p id={`${id}-pdf-ajuda`} className={`mt-1 text-xs ${erroArquivo ? "text-red-700" : "text-gray-500"}`}>
          {erroArquivo ?? (reenvio ? "Envie o relatório completo de novo, mesmo que só o repositório tenha mudado." : "Com pelo menos uma página e sem senha.")}
        </p>
      </div>

      {erro !== null && !erroRepoServidor && (
        <ApiErrorAlert erro={erro} onRetry={erro instanceof ApiError && erro.status === 503 ? enviar : undefined} onClose={() => setErro(null)} />
      )}

      {confirmando ? (
        <div role="alertdialog" aria-labelledby={`${id}-conf`} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p id={`${id}-conf`} className="text-sm font-semibold text-amber-900">
            {reenvio
              ? `Esta versão passa a ser a vigente no lugar da versão ${atual?.numero_versao}. As anteriores ficam no histórico.`
              : "Confirma o envio da submissão final?"}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Repositório: <strong>{url}</strong>
            <br />
            Relatório: <strong>{arquivo?.name}</strong> ({arquivo ? formatarTamanho(arquivo.size) : ""})
            <br />
            Você pode enviar novas versões até o prazo, enquanto a avaliação técnica não começar.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={enviar} disabled={enviando} className={btnPrimario} autoFocus>
              <Upload className="h-4 w-4" aria-hidden="true" /> {enviando ? "Enviando e validando..." : "Confirmar envio"}
            </button>
            <button type="button" onClick={() => setConfirmando(false)} disabled={enviando} className={btnSecundario}>
              Voltar e revisar
            </button>
          </div>
          {enviando && <p className="mt-2 text-xs text-amber-800">Isso pode levar alguns segundos: o servidor confere o PDF e o GitHub.</p>}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={!pronto} className={btnPrimario}>
            <Upload className="h-4 w-4" aria-hidden="true" /> {reenvio ? "Enviar nova versão" : "Enviar submissão final"}
          </button>
          {onCancelar && (
            <button type="button" onClick={onCancelar} className={btnSecundario}>
              Cancelar
            </button>
          )}
          <span className="text-xs text-gray-500">Prazo: {formatarPrazo(marco.data_limite)}</span>
        </div>
      )}
    </form>
  );
}

/**
 * Conteúdo do marco FINAL no calendário (RF44 a RF46). Mostra a versão vigente (com download,
 * protocolo e histórico) ou, para o líder e dentro do prazo, o formulário de envio ou de nova versão.
 * `registrada` é só uma dica para recarregar; a existência do envio vem da própria consulta.
 */
export function SubmissaoFinal({
  equipeId,
  marco,
  registrada,
  podeEnviar,
  agora,
  autor,
  onEnviada,
}: {
  equipeId: string;
  marco: Marco;
  registrada: boolean;
  podeEnviar: boolean;
  agora: number;
  autor?: Autor;
  /** Chamado só no PRIMEIRO envio (a entrega do marco passa a existir). */
  onEnviada?: (s: Submissao) => void;
}) {
  // Sempre consulta: a lista de entregas do back omite a entrega do marco FINAL, então
  // `registrada` não é confiável para saber se já houve envio (404 = ainda não enviou).
  const [dados, setDados] = useState<Submissao | null | undefined>(undefined);
  const [erro, setErro] = useState<unknown>(null);
  const [tentativa, setTentativa] = useState(0);
  const [reenviando, setReenviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api
      .obter(equipeId)
      .then((d) => vivo && setDados(d))
      .catch((e: unknown) => {
        if (!vivo) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 403)) setDados(null);
        else setErro(e);
      });
    return () => {
      vivo = false;
    };
  }, [equipeId, registrada, tentativa]); // `registrada` muda após o 1º envio: recarrega

  const encerrado = agora > dataUtc(marco.data_limite).getTime();

  if (dados) {
    const podeReenviar = podeEnviar && !encerrado;
    return (
      <Registro
        dados={dados}
        marco={marco}
        autor={autor}
        aviso={aviso}
        onAtualizado={setDados}
        acaoReenvio={
          podeReenviar &&
          (reenviando ? (
            <Formulario
              equipeId={equipeId}
              marco={marco}
              atual={dados}
              onCancelar={() => setReenviando(false)}
              onEnviada={(s) => {
                setDados(s);
                setReenviando(false);
                setAviso(`Versão ${s.numero_versao} registrada. Ela passa a ser a vigente; as anteriores ficam no histórico.`);
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2 border-t border-violet-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setReenviando(true);
                  setAviso(null);
                }}
                className={btnSecundario}
              >
                <Upload className="h-4 w-4" aria-hidden="true" /> Enviar nova versão
              </button>
              <span className="text-xs text-gray-500">
                Possível até o prazo ({tempoAtePrazo(marco.data_limite, agora)}), enquanto a avaliação técnica não começar.
              </span>
            </div>
          ))
        }
      />
    );
  }

  if (erro !== null) {
    return (
      <div className="mt-3">
        <ApiErrorAlert
          erro={erro}
          onRetry={() => {
            setErro(null);
            setTentativa((t) => t + 1);
          }}
        />
      </div>
    );
  }

  if (dados === undefined) {
    return <div className="mt-3 h-20 animate-pulse rounded-xl bg-violet-50" aria-busy="true" aria-label="Carregando submissão final" />;
  }

  if (encerrado) {
    return <p className="mt-3 text-xs font-semibold text-red-700">O prazo da submissão final terminou sem envio.</p>;
  }

  if (!podeEnviar) {
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Aguardando o líder técnico enviar o repositório e o relatório (
        {tempoAtePrazo(marco.data_limite, agora)}).
      </p>
    );
  }

  return (
    <Formulario
      equipeId={equipeId}
      marco={marco}
      onEnviada={(s) => {
        setDados(s);
        // Quem mostra o aviso do primeiro envio é a tela da equipe (onEnviada).
        if (!onEnviada) setAviso("Submissão final registrada (versão 1).");
        onEnviada?.(s);
      }}
    />
  );
}