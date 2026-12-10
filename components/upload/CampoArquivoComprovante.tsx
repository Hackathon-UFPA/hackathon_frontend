"use client";

import { useId, useRef, useState } from "react";
import { FileCheck2, Paperclip, X } from "lucide-react";
import { formatarBytes, validarArquivoComprovante } from "@/lib/api";

/**
 * Campo do comprovante de vínculo (CON-01b): confere tipo e tamanho assim que a pessoa
 * escolhe o arquivo, mostra nome e tamanho e, durante o envio, a porcentagem real.
 * Só repassa ao formulário um arquivo que passou na conferência.
 */
export function CampoArquivoComprovante({
  arquivo,
  onEscolher,
  progresso,
  erro,
  desabilitado = false,
  obrigatorio = false,
  rotuloBotao = "Escolher arquivo",
  className = "",
}: {
  arquivo: File | null;
  onEscolher: (arquivo: File | null) => void;
  /** 0 a 100 durante o envio; null fora dele. */
  progresso: number | null;
  /** Erro vindo do envio (rede, serviço de arquivos). */
  erro?: string | null;
  desabilitado?: boolean;
  obrigatorio?: boolean;
  rotuloBotao?: string;
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const enviando = progresso !== null;
  const mensagem = problema ?? erro ?? null;

  const escolher = (f: File | undefined) => {
    if (!f) return;
    const p = validarArquivoComprovante(f);
    setProblema(p);
    if (p) {
      onEscolher(null);
      if (input.current) input.current.value = "";
    } else {
      onEscolher(f);
    }
  };

  const limpar = () => {
    setProblema(null);
    onEscolher(null);
    if (input.current) input.current.value = "";
  };

  return (
    <div className={className}>
      <div
        className={`flex items-center gap-3 rounded-lg border bg-[#F6F9F8] p-2.5 ${
          mensagem ? "border-red-400" : "border-gray-300"
        }`}
      >
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
            arquivo ? "bg-emerald-100 text-emerald-700" : "bg-white text-gray-500"
          }`}
        >
          {arquivo ? <FileCheck2 className="h-4 w-4" /> : <Paperclip className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          {arquivo ? (
            <>
              <span className="block truncate font-semibold text-gray-900">{arquivo.name}</span>
              <span className="block text-xs text-gray-500">{formatarBytes(arquivo.size)}</span>
            </>
          ) : (
            <span className="text-gray-500">PDF, PNG ou JPG, até 10 MB</span>
          )}
        </span>
        {arquivo && !enviando && !desabilitado ? (
          <button
            type="button"
            onClick={limpar}
            aria-label={`Remover ${arquivo.name}`}
            className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-emerald-600 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <label
          htmlFor={id}
          className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-600 ${
            desabilitado || enviando
              ? "cursor-not-allowed bg-gray-200 text-gray-500"
              : "cursor-pointer bg-emerald-600 text-white hover:bg-emerald-500"
          }`}
        >
          {arquivo ? "Trocar" : rotuloBotao}
          <input
            ref={input}
            id={id}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            className="sr-only"
            required={obrigatorio && !arquivo}
            disabled={desabilitado || enviando}
            aria-invalid={!!mensagem}
            aria-describedby={mensagem ? `${id}-erro` : undefined}
            onChange={(e) => escolher(e.target.files?.[0])}
          />
        </label>
      </div>

      {enviando && (
        <div className="mt-2">
          <div
            role="progressbar"
            aria-label="Envio do comprovante"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresso}
            className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-[width] duration-200 motion-reduce:transition-none"
              style={{ width: `${progresso}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-gray-600" aria-live="polite">
            {progresso >= 100 ? "Arquivo enviado. Concluindo..." : `Enviando o arquivo: ${progresso}%`}
          </p>
        </div>
      )}

      {mensagem && (
        <p id={`${id}-erro`} role="alert" className="mt-1 text-xs text-red-600">
          {mensagem}
        </p>
      )}
    </div>
  );
}
