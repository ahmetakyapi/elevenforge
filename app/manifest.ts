import type { MetadataRoute } from "next";

/** Ana ekrana eklenen oyun adres çubuğu olmadan, panodan açılır. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ElevenForge",
    short_name: "ElevenForge",
    description: "Arkadaşlarınla kurduğun futbol menajerlik ligi.",
    lang: "tr",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0b0d12",
    theme_color: "#0b0d12",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
