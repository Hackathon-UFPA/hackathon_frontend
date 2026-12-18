import {
  Award,
  BarChart3,
  BellRing,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileDown,
  FileText,
  Gauge,
  GraduationCap,
  Handshake,
  Mail,
  Megaphone,
  MessageCircle,
  Rocket,
  Scale,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UserCircle,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { PapelUsuario } from "@/lib/api";

export type ItemNavegacao = {
  href: string;
  titulo: string;
  descricao?: string;
  icone: LucideIcon;
  papeis: PapelUsuario[];
  contador?: "comprovantes";
  aba?: string;
  desabilitado?: boolean;
};

export type GrupoNavegacao = {
  titulo: string;
  /** Etapa do hackathon: entra na trilha numerada. */
  fase?: boolean;
  /** "topo": sempre visível, sem título. "rodape": junto do usuário, no fim do menu. */
  posicao?: "topo" | "rodape";
  itens: ItemNavegacao[];
};

/**
 * Menu das áreas logadas. A ordem dos grupos é a ordem em que as coisas acontecem no hackathon;
 * os grupos com `fase` aparecem como uma trilha numerada e recolhível.
 */
export const NAVEGACAO: GrupoNavegacao[] = [
  {
    titulo: "Início",
    posicao: "topo",
    itens: [
      {
        href: "/equipe?aba=visao-geral",
        titulo: "Visão geral",
        descricao: "Situação da conta, equipe e próximos passos",
        icone: Rocket,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "visao-geral",
      },
      {
        href: "/admin",
        titulo: "Painel",
        descricao: "O que precisa da sua atenção agora",
        icone: Settings2,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/admin/monitoramento",
        titulo: "Monitoramento",
        descricao: "Funil de etapas e pendências da edição",
        icone: Gauge,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/fases",
        titulo: "Fases do edital",
        descricao: "Transições, reabertura e prorrogação de prazos",
        icone: CalendarClock,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/lembretes",
        titulo: "Lembretes de prazo",
        descricao: "Avisos automáticos às equipes com pendência",
        icone: BellRing,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/painel-indicadores",
        titulo: "Painel de indicadores",
        descricao: "Números da edição e listas filtráveis",
        icone: BarChart3,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/mentor",
        titulo: "Minhas equipes",
        descricao: "Equipes que você acompanha",
        icone: UserCheck,
        papeis: ["MENTOR", "DEV"],
      },
      {
        href: "/avaliador",
        titulo: "Minhas avaliações",
        descricao: "Propostas designadas para você",
        icone: Scale,
        papeis: ["COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/comite-tecnico",
        titulo: "Projetos finais",
        descricao: "Avalie os projetos designados",
        icone: Scale,
        papeis: ["COMITE_TECNICO", "DEV"],
      },
      {
        href: "/cronograma",
        titulo: "Cronograma",
        descricao: "Datas e etapas do hackathon",
        icone: CalendarDays,
        papeis: [
          "PARTICIPANTE",
          "MENTOR",
          "ORGANIZADOR",
          "COMITE_CIENTIFICO",
          "COMITE_TECNICO",
          "DEV",
        ],
      },
    ],
  },
  {
    titulo: "Inscrição",
    fase: true,
    itens: [
      {
        href: "/equipe?aba=convites-conta",
        titulo: "Comprovante e convites",
        descricao: "Comprovante de vínculo e convites recebidos",
        icone: ClipboardCheck,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "convites-conta",
      },
      {
        href: "/equipe?aba=inscricao",
        titulo: "Equipe e inscrição",
        descricao: "Crie a equipe, convide integrantes e conclua a inscrição",
        icone: Users,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "inscricao",
      },
    ],
  },
  {
    titulo: "Proposta",
    fase: true,
    itens: [
      {
        href: "/equipe?aba=proposta",
        titulo: "Proposta científica",
        descricao: "Escreva, envie e acompanhe a proposta",
        icone: FileText,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "proposta",
      },
      {
        href: "/equipe?aba=resultado",
        titulo: "Resultado da proposta",
        descricao: "Acompanhe a avaliação da proposta",
        icone: Scale,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "resultado",
      },
    ],
  },
  {
    titulo: "Preparar a edição",
    fase: true,
    itens: [
      {
        href: "/admin/hackathon",
        titulo: "Hackathons",
        descricao: "Crie e configure as edições",
        icone: Rocket,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/termos",
        titulo: "Regulamento e termos",
        descricao: "Rascunhos e versões vigentes",
        icone: FileText,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/temas",
        titulo: "Temas",
        descricao: "Temas disponíveis às equipes",
        icone: Sparkles,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/rubrica",
        titulo: "Rubrica de avaliação",
        descricao: "Critérios e pesos",
        icone: Scale,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/conteudo",
        titulo: "Página pública",
        descricao: "Apoiadores, cronograma e FAQ",
        icone: Megaphone,
        papeis: ["ORGANIZADOR", "DEV"],
      },
    ],
  },
  {
    titulo: "Inscrições",
    fase: true,
    itens: [
      {
        href: "/admin/comprovantes",
        titulo: "Comprovantes",
        descricao: "Aprove o vínculo dos participantes",
        icone: ClipboardCheck,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
        contador: "comprovantes",
      },
    ],
  },
  {
    titulo: "Propostas",
    fase: true,
    itens: [
      {
        href: "/admin/avaliacoes/configuracao",
        titulo: "Avaliadores por proposta",
        descricao: "Defina quantos e quais avaliadores cada proposta recebe",
        icone: Settings2,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/avaliacoes",
        titulo: "Distribuição",
        descricao: "Distribua as propostas ao comitê",
        icone: Users,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/resultado",
        titulo: "Resultado das propostas",
        descricao: "Homologue e divulgue as aprovadas",
        icone: Trophy,
        papeis: ["ORGANIZADOR", "DEV"],
      },
    ],
  },
  {
    titulo: "Mentoria",
    fase: true,
    itens: [
      {
        href: "/equipe?aba=mentoria",
        titulo: "Mentoria e entregas",
        descricao: "Mentor, prazos e entregas parciais",
        icone: ClipboardList,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "mentoria",
      },
      {
        href: "/equipe?aba=chat",
        titulo: "Chat com o mentor",
        descricao: "Converse com o mentor da equipe",
        icone: MessageCircle,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "chat",
      },
      {
        href: "/admin/mentores",
        titulo: "Mentores",
        descricao: "Cadastre e convide mentores",
        icone: Handshake,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/admin/treinamento",
        titulo: "Treinamento",
        descricao: "Sessões, materiais e conclusão",
        icone: GraduationCap,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/mentoria",
        titulo: "Mentor de cada equipe",
        descricao: "Escolha o mentor de cada equipe",
        icone: UserCheck,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/admin/mentoria/marcos",
        titulo: "Calendário de entregas",
        descricao: "Marcos e prazos das equipes",
        icone: CalendarClock,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
    ],
  },
  {
    titulo: "Final",
    fase: true,
    itens: [
      {
        href: "/equipe?aba=resultado-final",
        titulo: "Resultado final",
        descricao: "Situação, nota, pareceres e apresentação da final",
        icone: Trophy,
        papeis: ["PARTICIPANTE", "DEV"],
        aba: "resultado-final",
      },
      {
        href: "/admin/avaliacao-tecnica",
        titulo: "Comitê Técnico",
        descricao: "Distribua os projetos finais",
        icone: ClipboardCheck,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/nota-final",
        titulo: "Nota final e ranking",
        descricao: "Pesos, ranking e divulgação",
        icone: Trophy,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/finalistas",
        titulo: "Finalistas",
        descricao: "Selecione os finalistas e marque as apresentações",
        icone: Award,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/resultado-final",
        titulo: "Resultado final",
        descricao: "Homologue e divulgue o resultado definitivo",
        icone: Trophy,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/premiacao",
        titulo: "Premiação",
        descricao: "Prêmios por trilha e vencedores",
        icone: Award,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/publicacao-resultados",
        titulo: "Vencedores e resultados",
        descricao: "Publique os vencedores e resultados finais",
        icone: Trophy,
        papeis: ["ORGANIZADOR", "DEV"],
      },
    ],
  },
  {
    titulo: "Administração",
    itens: [
      {
        href: "/admin/organizacao",
        titulo: "Organização",
        descricao: "Dados da organização e comitê",
        icone: Building2,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/admin/usuarios",
        titulo: "Equipe e acessos",
        descricao: "Gerencie contas e permissões",
        icone: UserCog,
        papeis: ["ORGANIZADOR", "COMITE_CIENTIFICO", "DEV"],
      },
      {
        href: "/admin/solicitacoes-dados",
        titulo: "Solicitações LGPD",
        descricao: "Pedidos de acesso e exclusão de dados",
        icone: ShieldCheck,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/exportacoes",
        titulo: "Exportação em CSV",
        descricao: "Baixe inscritos, avaliações e resultados",
        icone: FileDown,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/auditoria",
        titulo: "Trilha de auditoria",
        descricao: "Quem fez o quê nos fluxos críticos",
        icone: ShieldCheck,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/emails",
        titulo: "Fila de e-mails",
        descricao: "Acompanhe envios e reenvios",
        icone: Mail,
        papeis: ["ORGANIZADOR", "DEV"],
      },
      {
        href: "/admin/comunicados",
        titulo: "Comunicados",
        descricao: "Avisos gerais e segmentados às equipes",
        icone: Megaphone,
        papeis: ["ORGANIZADOR", "DEV"],
      },
    ],
  },
  {
    titulo: "Minha conta",
    posicao: "rodape",
    itens: [
      {
        href: "/perfil",
        titulo: "Meu perfil",
        descricao: "Dados da sua conta",
        icone: UserCircle,
        papeis: [
          "PARTICIPANTE",
          "MENTOR",
          "ORGANIZADOR",
          "COMITE_CIENTIFICO",
          "COMITE_TECNICO",
          "DEV",
        ],
      },
      {
        href: "/meus-dados",
        titulo: "Meus dados",
        descricao: "Cópia dos seus dados e pedidos de acesso ou exclusão (LGPD)",
        icone: ShieldCheck,
        papeis: [
          "PARTICIPANTE",
          "MENTOR",
          "ORGANIZADOR",
          "COMITE_CIENTIFICO",
          "COMITE_TECNICO",
          "DEV",
        ],
      },
    ],
  },
];

export function filtrarNavegacao(
  grupos: GrupoNavegacao[],
  papel: PapelUsuario
): GrupoNavegacao[] {
  return grupos
    .map((grupo) => ({
      ...grupo,
      itens: grupo.itens.filter(
        (item) => papel === "DEV" || item.papeis.includes(papel)
      ),
    }))
    .filter((grupo) => grupo.itens.length > 0);
}

/** O item do menu que corresponde à página aberta (inclui páginas de detalhe, como /avaliador/123). */
export function itemDaRota(grupos: GrupoNavegacao[], pathname: string, aba: string | null) {
  const todos = grupos.flatMap((grupo) => grupo.itens.map((item) => ({ grupo, item })));
  const base = (item: ItemNavegacao) => item.href.split("?")[0];
  const exatos = todos.filter(({ item }) => base(item) === pathname);
  const daAba = exatos.find(({ item }) => !item.aba || item.aba === (aba ?? "visao-geral"));
  if (daAba) return daAba;
  return todos
    .filter(({ item }) => !item.aba && pathname.startsWith(`${base(item)}/`))
    .sort((a, b) => base(b.item).length - base(a.item).length)[0];
}

/** Página inicial da área de cada perfil. */
export function rotaDaArea(papel: PapelUsuario): string {
  if (papel === "PARTICIPANTE") return "/equipe";
  if (papel === "MENTOR") return "/mentor";
  if (papel === "COMITE_TECNICO") return "/comite-tecnico";
  return "/admin";
}

export const ROTULO_PAPEL_MENU: Record<PapelUsuario, string> = {
  PARTICIPANTE: "Participante",
  MENTOR: "Mentor",
  ORGANIZADOR: "Organização",
  COMITE_CIENTIFICO: "Comitê Científico",
  COMITE_TECNICO: "Comitê Técnico",
  DEV: "Desenvolvimento",
};
