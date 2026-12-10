"use client";

import AreaAutenticada from "@/components/layout/AreaAutenticada";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AreaAutenticada titulo="Painel Admin" papeis={["ORGANIZADOR", "COMITE_CIENTIFICO"]}>
      {children}
    </AreaAutenticada>
  );
}
