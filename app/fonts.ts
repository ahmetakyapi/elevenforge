import { Manrope } from "next/font/google";

/** Kök yerleşim ve onun yerine geçen global-error aynı yazı tipini paylaşır. */
export const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});
