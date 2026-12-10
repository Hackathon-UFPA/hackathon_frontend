"use client";

import AreaAutenticada from "@/components/layout/AreaAutenticada";

export default function AvaliadorLayout({ children }: { children: React.ReactNode }) {
  return (
    <AreaAutenticada titulo="Minhas avaliações" papeis={["COMITE_CIENTIFICO"]}>
      {children}
    </AreaAutenticada>
  );
}
