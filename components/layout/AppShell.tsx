"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ChevronRight, Menu } from "lucide-react";
import { filtrarNavegacao, itemDaRota, rotaDaArea, type GrupoNavegacao } from "@/lib/navegacao";
import AppSidebar from "./AppSidebar";
import type { PapelUsuario } from "@/lib/api";
import NotificacoesSino from "@/components/notificacoes/NotificacoesSino";
import AlternarTema from "@/components/layout/AlternarTema";

type AppShellProps = {
  children: ReactNode;
  navegacao: GrupoNavegacao[];
  papel: PapelUsuario;
  /** Os layouts ainda enviam; o menu mostra a marca da plataforma (lib/marca.ts). */
  nomeOrganizacao?: string;
  tipoOrganizacao?: string | null;
  nomeUsuario: string;
  emailUsuario: string;
  pendentes: number | null;
  onSair: () => void;
  /** Usado quando a página não está no menu. */
  titulo: string;
  acoes?: ReactNode;
};

/** Páginas que não trazem título próprio: o título vem do menu. */
const SEM_TITULO_PROPRIO = ["/equipe"];

export default function AppShell({
  children,
  navegacao,
  papel,
  nomeUsuario,
  emailUsuario,
  pendentes,
  onSair,
  titulo,
  acoes,
}: AppShellProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const atual = itemDaRota(filtrarNavegacao(navegacao, papel), pathname, searchParams.get("aba"));
  const pagina = atual?.item.titulo ?? titulo;
  const secao = atual && !atual.grupo.posicao ? atual.grupo.titulo : null;
  const inicio = rotaDaArea(papel);

  useEffect(() => {
    document.body.style.overflow = menuAberto ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuAberto]);

  const menu = { navegacao, papel, nomeUsuario, emailUsuario, pendentes, onSair };

  return (
    <div className="app-shell min-h-screen bg-[var(--shell-conteudo)] text-gray-700">
      <div className="flex min-h-screen">
        <AppSidebar {...menu} />
        <AppSidebar {...menu} variante="mobile" aberto={menuAberto} onFechar={() => setMenuAberto(false)} />

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-[var(--shell-borda)] bg-[var(--shell-fundo)] px-4 py-3 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMenuAberto(true)}
                  aria-label="Abrir menu"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--shell-borda)] text-gray-700 hover:bg-gray-100 hover:text-gray-900 lg:hidden"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </button>

                <nav aria-label="Onde você está" className="min-w-0">
                  <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                    <li className="hidden shrink-0 sm:block">
                      <Link href={inicio} className="text-gray-500 hover:text-emerald-700">
                        Minha área
                      </Link>
                    </li>
                    {secao && (
                      <li className="hidden shrink-0 items-center gap-1.5 text-gray-500 sm:flex">
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        {secao}
                      </li>
                    )}
                    <li className="flex min-w-0 items-center gap-1.5 font-semibold text-gray-900" aria-current="page">
                      <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-gray-400 sm:block" aria-hidden="true" />
                      <span className="truncate">{pagina}</span>
                    </li>
                  </ol>
                </nav>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {acoes}
                <NotificacoesSino />
                <AlternarTema />
              </div>
            </div>
          </header>

          {/* pb-24: o botão de acessibilidade não cobre o fim da página */}
          <main className="area-app bg-[var(--shell-conteudo)] p-4 pb-24 sm:p-6 sm:pb-24">
            {SEM_TITULO_PROPRIO.includes(pathname) && (
              <div className="mx-auto mb-5 w-full max-w-5xl">
                <h1 className="text-2xl font-extrabold text-gray-900">{pagina}</h1>
                {atual?.item.descricao && <p className="mt-1 text-sm text-gray-600">{atual.item.descricao}</p>}
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
