import type { MetadataRoute } from "next";
import { tr } from "@/i18n/tr";

// PWA manifesti: telefonda "Ana ekrana ekle" ile tam ekran (standalone) açılır. Çevrimdışı destek yok.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: tr.app.name,
    short_name: tr.app.name,
    description: tr.app.description,
    lang: "tr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafaf9",
    theme_color: "#4f46e5",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
