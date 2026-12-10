import type { CriterioRubrica } from "@/lib/api";
import { formatarPeso } from "@/lib/api-publico";

/*
 * Tons de verde e azul-petróleo, do mais escuro ao mais claro, alternados para segmentos
 * vizinhos não se confundirem. Ficam legíveis no tema claro e no escuro (não dependem do
 * remapeamento de cores do globals.css).
 */
const CORES = ["#047857", "#14b8a6", "#065f46", "#34d399", "#0e7490", "#6ee7b7", "#0f766e", "#5eead4"];

export const corDoCriterio = (indice: number) => CORES[indice % CORES.length];

/** Peso do critério como porcentagem do total (o backend guarda pesos decimais em texto). */
export function porcentagem(peso: string, soma: string): number {
  const p = Number(peso);
  const s = Number(soma);
  return s > 0 && Number.isFinite(p) ? (p / s) * 100 : 0;
}

/**
 * Faixa única dividida pelos pesos dos critérios: mostra de relance o que mais conta na nota.
 * Puramente visual: a lista de critérios ao lado repete nome e porcentagem em texto.
 */
export default function FaixaPesos({
  criterios,
  somaPesos,
  alta = false,
}: {
  criterios: CriterioRubrica[];
  somaPesos: string;
  alta?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`flex w-full gap-0.5 overflow-hidden rounded-full bg-gray-100 ${alta ? "h-5" : "h-3"}`}
    >
      {criterios.map((c, i) => {
        const pct = porcentagem(c.peso, somaPesos);
        return (
          <span
            key={c.id}
            title={`${c.nome}: ${formatarPeso(pct)}%`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${pct}%`, backgroundColor: corDoCriterio(i) }}
          />
        );
      })}
    </div>
  );
}
