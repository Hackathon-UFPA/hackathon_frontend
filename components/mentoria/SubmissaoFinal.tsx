"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, GitBranch, Lock, Upload, X } from "lucide-react";
import ApiErrorAlert from "@/components/feedback/ApiErrorAlert";
import { btnPrimario, btnSecundario, campo, rotulo } from "@/components/mentores/ui";
import { ApiError } from "@/lib/api";
import { dataUtc, formatarPrazo, tempoAtePrazo, type Marco } from "@/lib/api-mentoria";
import {
  conferirPdf,
  formatarTamanho,
  lerRepositorio,
  submissaoFinal as api,
  type SubmissaoFinal as Submissao,
} from "@/lib/api-submissao-final";

/** Artefatos já enviados: repositório, relatório (download autenticado) e autoria. */
function Registro({ dados, marco, autor }: { dados: Submissao; marco: Marco; autor?: string | null }) {
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  // O prazo mudou depois do envio (prorrogação): mostra o que valia na hora.
  const prorrogado = dataUtc(dados.data_limite_no_envio).getTime() !== dataUtc(marco.data_limite).getTime();

  const baixar = async () => {
    setBaixando(true);
    setErro(null);
    try {
      await api.baixarRelatorio(dados.relatorio.url);
    } catch (e) {
      setErro(e);
    } finally {
      setBaixando(false);
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
      <p className="text-xs text-gray-600">
        Submissão final enviada{" "}
        {autor ? (
          <>
            por <strong className="font-semibold text-gray-900">{autor}</strong>{" "}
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
        <button type="button" onClick={baixar} disabled={baixando} className={btnSecundario}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {baixando ? "Baixando..." : `Relatório (PDF, ${formatarTamanho(dados.relatorio.tamanho_bytes)})`}
        </button>
      </div>
      <p className="text-[11px] text-gray-500">
        Repositório confirmado como público em {formatarPrazo(dados.repositorio.validado_em)}. A equipe deve mantê-lo
        acessível até o fim da avaliação.
      </p>
      {erro !== null && <ApiErrorAlert erro={erro} onClose={() => setErro(null)} />}
    </div>
  );
}

/** Formulário do líder: repositório GitHub público + relatório em PDF, com confirmação. */
function Formulario({
  equipeId,
  marco,
  onEnviada,
}: {
  equipeId: string;
  marco: Marco;
  onEnviada: (s: Submissao) => void;
}) {
  const [repo, setRepo] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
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
      onEnviada(await api.enviar(equipeId, url, arquivo));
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
      <div>
        <label htmlFor={`${id}-repo`} className={rotulo}>
          Repositório do projeto (GitHub público)
        </label>
        <input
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
          {erroArquivo ?? "Com pelo menos uma página e sem senha."}
        </p>
      </div>

      {erro !== null && !erroRepoServidor && (
        <ApiErrorAlert erro={erro} onRetry={erro instanceof ApiError && erro.status === 503 ? enviar : undefined} onClose={() => setErro(null)} />
      )}

      {confirmando ? (
        <div role="alertdialog" aria-labelledby={`${id}-conf`} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p id={`${id}-conf`} className="text-sm font-semibold text-amber-900">
            A submissão final não pode ser alterada nem reenviada depois.
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Repositório: <strong>{url}</strong>
            <br />
            Relatório: <strong>{arquivo?.name}</strong> ({arquivo ? formatarTamanho(arquivo.size) : ""})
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
            <Upload className="h-4 w-4" aria-hidden="true" /> Enviar submissão final
          </button>
          <span className="text-xs text-gray-500">Prazo: {formatarPrazo(marco.data_limite)}</span>
        </div>
      )}
    </form>
  );
}

/**
 * Conteúdo do marco FINAL no calendário (RF44, RF45). Mostra a submissão já registrada
 * (com download do relatório) ou, para o líder e dentro do prazo, o formulário de envio.
 * `registrada` vem da lista de entregas: só busca os artefatos quando a equipe já enviou.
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
  autor?: (usuarioId: string) => string | null | undefined;
  onEnviada?: (s: Submissao) => void;
}) {
  const [dados, setDados] = useState<Submissao | null | undefined>(registrada ? undefined : null);
  const [erro, setErro] = useState<unknown>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!registrada) return;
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
  }, [equipeId, registrada, tentativa]);

  if (dados) return <Registro dados={dados} marco={marco} autor={autor?.(dados.enviado_por)} />;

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

  const encerrado = agora > dataUtc(marco.data_limite).getTime();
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
        onEnviada?.(s);
      }}
    />
  );
}
