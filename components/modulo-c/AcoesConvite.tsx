"use client";

// Reenviar e corrigir convite pendente (BE-S5-06). Usado na tabela de integrantes do líder
// (GestaoEquipe), ao lado de "Cancelar convite".

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  convitesLider,
  estadoReenvio,
  formatarEspera,
  montarCorrecao,
  type ConviteComReenvio,
} from "@/lib/api-convites";
import { campoNome } from "@/lib/validacao";

/**
 * Dados de reenvio dos convites da equipe (o painel não traz `reenvios` nem
 * `proximo_reenvio_em`). Recarrega quando `versao` muda, ou seja, a cada recarga do painel.
 */
export function useConvitesLider(equipeId: string, ativo: boolean, versao: unknown) {
  const [porId, setPorId] = useState<Map<string, ConviteComReenvio>>(new Map());

  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    convitesLider
      .listar(equipeId)
      .then((lista) => vivo && setPorId(new Map(lista.map((c) => [c.id, c]))))
      .catch(() => {
        /* sem os dados, o botão "Reenviar" fica liberado e o servidor decide */
      });
    return () => {
      vivo = false;
    };
  }, [equipeId, ativo, versao]);

  const atualizar = useCallback((c: ConviteComReenvio) => {
    setPorId((atual) => new Map(atual).set(c.id, c));
  }, []);

  return { porId, atualizar };
}

/** Relógio para a contagem regressiva; só roda quando o convite tem data de reenvio. */
function useAgora(ativo: boolean): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const id = window.setInterval(() => setAgora(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, [ativo]);
  return agora;
}

const botao =
  "px-2.5 py-1 rounded border border-[#D8CFC0] bg-white text-[#1B4332] font-semibold hover:bg-[#EEF5F0] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

export function AcoesConvite({
  convite,
  dados,
  ocupado,
  onAtualizado,
  onErro,
}: {
  convite: { id: string; nome: string; email: string };
  /** Dados de reenvio vindos de useConvitesLider (undefined enquanto carrega). */
  dados: ConviteComReenvio | undefined;
  /** Outra ação na mesma linha está em curso (ex.: cancelar). */
  ocupado: boolean;
  onAtualizado: (c: ConviteComReenvio, mensagem: string, recarregarPainel: boolean) => void | Promise<void>;
  onErro: (mensagem: string) => void;
}) {
  const [reenviando, setReenviando] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const agora = useAgora(!!dados?.proximo_reenvio_em);
  const estado = estadoReenvio(dados, agora);

  const reenviar = async () => {
    setReenviando(true);
    try {
      const c = await convitesLider.reenviar(convite.id);
      await onAtualizado(c, `Convite reenviado para ${c.email}.`, false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429 && dados) {
        // O servidor diz quanto falta: a contagem passa a valer na tela
        const espera = (e.retryAfter ?? 60) * 1000;
        await onAtualizado(
          { ...dados, proximo_reenvio_em: new Date(Date.now() + espera).toISOString() },
          "",
          false
        );
      }
      onErro(e instanceof Error ? e.message : "Erro ao reenviar o convite.");
    } finally {
      setReenviando(false);
    }
  };

  const rotuloReenvio =
    estado.tipo === "aguardando"
      ? `Reenviar em ${formatarEspera(estado.faltaMs)}`
      : estado.tipo === "esgotado"
        ? "Limite de reenvios"
        : reenviando
          ? "Reenviando..."
          : "Reenviar";

  return (
    <>
      <button
        type="button"
        disabled={ocupado || reenviando || estado.tipo === "aguardando" || estado.tipo === "esgotado"}
        onClick={reenviar}
        title={
          estado.tipo === "esgotado"
            ? "Este convite atingiu o limite de reenvios. Cancele e convide de novo."
            : dados?.reenvios
              ? `Já reenviado ${dados.reenvios} ${dados.reenvios === 1 ? "vez" : "vezes"}`
              : undefined
        }
        className={botao}
      >
        {rotuloReenvio}
      </button>
      <button type="button" disabled={ocupado || reenviando} onClick={() => setCorrigindo(true)} className={botao}>
        Corrigir
      </button>
      {corrigindo && (
        <ModalCorrecao
          convite={convite}
          onFechar={() => setCorrigindo(false)}
          onSalvo={async (c, trocouEmail) => {
            setCorrigindo(false);
            await onAtualizado(
              c,
              trocouEmail ? `Convite corrigido e enviado para ${c.email}.` : "Nome do convidado corrigido.",
              true
            );
          }}
        />
      )}
    </>
  );
}

function ModalCorrecao({
  convite,
  onFechar,
  onSalvo,
}: {
  convite: { id: string; nome: string; email: string };
  onFechar: () => void;
  onSalvo: (c: ConviteComReenvio, trocouEmail: boolean) => void | Promise<void>;
}) {
  const [nome, setNome] = useState(convite.nome);
  const [email, setEmail] = useState(convite.email);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { corpo, erro: erroCampos, trocaEmail } = montarCorrecao(convite, nome, email);
  const tituloId = `corrigir-${convite.id}`;

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !salvando && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar, salvando]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!corpo || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      await onSalvo(await convitesLider.corrigir(convite.id, corpo), trocaEmail);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao corrigir o convite.");
      setSalvando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 text-left"
      onClick={(e) => e.target === e.currentTarget && !salvando && onFechar()}
    >
      <form onSubmit={salvar} className="bg-white border border-[#D8CFC0] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <h3 id={tituloId} className="text-lg font-bold text-[#1B4332]">
          Corrigir convite
        </h3>
        <div className="space-y-1">
          <label htmlFor={`${tituloId}-nome`} className="block text-xs font-semibold text-[#3D3A35]">
            Nome
          </label>
          <input {...campoNome}
            id={`${tituloId}-nome`}
            autoFocus
            maxLength={255}
            value={nome}
            disabled={salvando}
            onChange={(e) => setNome(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#D8CFC0] bg-[#FAF8F5] text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${tituloId}-email`} className="block text-xs font-semibold text-[#3D3A35]">
            E-mail
          </label>
          <input maxLength={254}
            id={`${tituloId}-email`}
            type="email"
            value={email}
            disabled={salvando}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#D8CFC0] bg-[#FAF8F5] text-sm"
          />
        </div>

        {trocaEmail && !erroCampos && (
          <p className="rounded-lg border border-[#F2D7A6] bg-[#FFF8EB] p-3 text-xs text-[#8C5E3C]">
            O link enviado para <strong>{convite.email}</strong> deixa de valer e um convite novo vai para o
            e-mail corrigido. Isso conta no limite de reenvios do convite.
          </p>
        )}
        {(erroCampos || erro) && (
          <p role="alert" className="rounded-lg border border-[#F5C2C7] bg-[#FDECEA] p-3 text-xs text-[#9B2226]">
            {erroCampos ?? erro}
          </p>
        )}

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EDE6D6]">
          <button
            type="button"
            disabled={salvando}
            onClick={onFechar}
            className="px-4 py-2 rounded-lg border border-[#D8CFC0] text-xs font-semibold text-[#5C574F] cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={salvando || !corpo}
            className="px-5 py-2 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {salvando ? "Salvando..." : trocaEmail ? "Salvar e reenviar" : "Salvar"}
          </button>
        </div>
      </form>
    </div>
  );
}