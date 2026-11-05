import { ViewTransition, type ReactNode } from "react";

/**
 * Sayfa geçişi. Şablon (layout değil) her gezinmede yeniden bağlanır; bu
 * yüzden <ViewTransition> enter/exit'i her sayfa değişiminde tetiklenir.
 *
 * Tür, bağlantının `transitionTypes`ından gelir (components/layout/nav-items.ts
 * → `navTransition`): menüde sağa gidilirse `nav-forward`, sola `nav-back`.
 * Türsüz gezinme (kart, satır, oyuncu bağlantısı) derinliğe iniş sayılır.
 * Animasyonların kendisi app/craft.css § 6.
 */
export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-deep" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-deep" }}
      default="none"
    >
      <div>{children}</div>
    </ViewTransition>
  );
}
