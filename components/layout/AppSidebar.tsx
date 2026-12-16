"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown, LogOut, X } from "lucide-react";
import Logo from "@/components/marca/Logo";
import {
  filtrarNavegacao,
  itemDaRota,
  ROTULO_PAPEL_MENU,
  type GrupoNavegacao,
  type ItemNavegacao,
} from "@/lib/navegacao";
import type { PapelUsuario } from "@/lib/api";

type AppSidebarProps = {
  navegacao: GrupoNavegacao[];
  papel: PapelUsuario;
  nomeUsuario: string;
  emailUsuario: string;
  pendentes: number | null;
  onSair: () => void;
  variante?: "desktop" | "mobile";
  aberto?: boolean;
  onFechar?: () => void;
};

/** Até este número de links o menu cabe aberto; acima disso, as etapas começam recolhidas. */
const LIMITE_MENU_ABERTO = 10;

function iniciais(nome: string) {
  return (
    nome
      .split(/\s+/)
      .filter((parte) => parte.length > 2)
      .slice(0, 2)
      .map((parte) => parte[0]?.toUpperCase())
      .join("") || nome.slice(0, 2).toUpperCase()
  );
}

function Contador({ valor }: { valor: number }) {
  return <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-black">{valor}</span>;
}

function Item({
  item,
  ativo,
  pendentes,
  onClique,
  recuado = false,
}: {
  item: ItemNavegacao;
  ativo: boolean;
  pendentes: number | null;
  onClique?: () => void;
  recuado?: boolean;
}) {
  const Icone = item.icone;
  const base = `flex items-center gap-3 rounded-lg py-2 pr-3 text-sm ${recuado ? "pl-10" : "pl-3"}`;

  if (item.desabilitado) {
    return (
      <span title={item.descricao} className={`${base} cursor-not-allowed text-gray-400`}>
        <Icone className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 leading-snug">{item.titulo}</span>
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onClique}
      title={item.descricao}
      aria-current={ativo ? "page" : undefined}
      className={`${base} transition-colors ${
        ativo
          ? "bg-emerald-50 font-semibold text-emerald-800"
          : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
      }`}
    >
      <Icone className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 leading-snug">{item.titulo}</span>
      {item.contador === "comprovantes" && pendentes ? <Contador valor={pendentes} /> : null}
    </Link>
  );
}

export default function AppSidebar({
  navegacao,
  papel,
  nomeUsuario,
  emailUsuario,
  pendentes,
  onSair,
  variante = "desktop",
  aberto = false,
  onFechar,
}: AppSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // O que a pessoa abriu ou fechou à mão; o resto segue a página atual.
  const [abertosAMao, setAbertosAMao] = useState<Record<string, boolean>>({});

  const grupos = filtrarNavegacao(navegacao, papel);
  const atual = itemDaRota(grupos, pathname, searchParams.get("aba"));

  const topo = grupos.filter((g) => g.posicao === "topo");
  const rodape = grupos.filter((g) => g.posicao === "rodape");
  const secoes = grupos.filter((g) => !g.posicao);
  const fases = secoes.filter((g) => g.fase);
  // A numeração só faz sentido para quem vê a trilha quase inteira.
  const numerar = fases.length >= 3;
  const totalLinks = [...topo, ...secoes].reduce((n, g) => n + g.itens.length, 0);
  const aoClicar = variante === "mobile" ? onFechar : undefined;

  const renderItem = (item: ItemNavegacao, recuado = false) => (
    <Item
      key={item.href}
      item={item}
      ativo={atual?.item === item}
      pendentes={pendentes}
      onClique={aoClicar}
      recuado={recuado}
    />
  );

  const conteudo = (
    <div className="flex h-full flex-col bg-[var(--shell-fundo)]">
      <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
        <Link href="/" className="transition-opacity hover:opacity-80">
          <Logo />
        </Link>

        {variante === "mobile" && (
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--shell-borda)] text-gray-600 hover:bg-gray-100 hover:text-gray-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mj-grega mx-5 opacity-50" aria-hidden="true" />

      <nav aria-label="Menu da sua área" className="flex-1 overflow-y-auto px-3 py-3">
        <div className="space-y-0.5">{topo.flatMap((g) => g.itens).map((item) => renderItem(item))}</div>

        <ul className="mt-3 border-t border-gray-100 pt-3">
          {secoes.map((grupo) => {
            const ativo = atual?.grupo.titulo === grupo.titulo;
            const expandido = abertosAMao[grupo.titulo] ?? (ativo || totalLinks <= LIMITE_MENU_ABERTO);
            const numero = numerar && grupo.fase ? fases.indexOf(grupo) + 1 : null;
            const ligaNaProxima = numero !== null && numero < fases.length;
            const temContador = !expandido && pendentes && grupo.itens.some((i) => i.contador === "comprovantes");

            return (
              <li key={grupo.titulo} className={`relative ${numero === null && numerar ? "mt-3 border-t border-gray-100 pt-3" : ""}`}>
                {/* Linha da trilha, ligando uma etapa à seguinte */}
                {ligaNaProxima && <span aria-hidden="true" className="absolute -bottom-2 left-[1.3rem] top-8 w-px bg-gray-200" />}

                <button
                  type="button"
                  aria-expanded={expandido}
                  onClick={() => setAbertosAMao((s) => ({ ...s, [grupo.titulo]: !expandido }))}
                  className={`flex w-full items-center gap-3 rounded-lg py-2 pr-2 text-left text-sm font-bold text-gray-900 hover:bg-gray-100 ${numero === null ? "pl-3" : "pl-2.5"}`}
                >
                  {numero !== null && (
                    <span
                      aria-hidden="true"
                      className={`relative flex h-[1.35rem] w-[1.35rem] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        ativo ? "bg-urucum text-white" : "border border-gray-300 text-gray-600"
                      }`}
                    >
                      {numero}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">{grupo.titulo}</span>
                  {temContador ? <Contador valor={pendentes} /> : null}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${expandido ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </button>

                {expandido && (
                  <div className="space-y-0.5 pb-1">{grupo.itens.map((item) => renderItem(item, numero !== null))}</div>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-[var(--shell-borda)] p-3">
        <Link
          href="/perfil"
          onClick={aoClicar}
          aria-current={pathname === "/perfil" ? "page" : undefined}
          className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-gray-100"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800">
            {iniciais(nomeUsuario || emailUsuario)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-gray-900">{nomeUsuario || emailUsuario}</span>
            <span className="block truncate text-xs text-gray-500">{ROTULO_PAPEL_MENU[papel]} · Meu perfil</span>
          </span>
        </Link>

        <div className="mt-1 flex items-center justify-between gap-2 text-xs">
          {rodape
            .flatMap((g) => g.itens)
            .filter((item) => item.href !== "/perfil")
            .map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={aoClicar}
                aria-current={atual?.item === item ? "page" : undefined}
                className="rounded-lg px-2 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 aria-[current=page]:font-semibold aria-[current=page]:text-emerald-800"
              >
                {item.titulo}
              </Link>
            ))}
          <button
            type="button"
            onClick={() => {
              onSair();
              onFechar?.();
            }}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-gray-600 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sair
          </button>
        </div>
      </div>
    </div>
  );

  if (variante === "mobile") {
    return (
      <>
        {aberto && <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={onFechar} aria-hidden="true" />}
        <div
          inert={!aberto}
          className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform border-r border-[var(--shell-borda)] transition-transform duration-300 lg:hidden ${
            aberto ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {conteudo}
        </div>
      </>
    );
  }

  return (
    <aside className="sticky top-0 hidden h-screen w-[17rem] shrink-0 flex-col border-r border-[var(--shell-borda)] lg:flex">
      {conteudo}
    </aside>
  );
}
