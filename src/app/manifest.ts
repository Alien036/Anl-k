import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Anlık",
    short_name: "Anlık",
    description: "Hızlı ve şifreli mesajlaşma, grup sohbeti ve görüntülü arama",
    start_url: "/messages",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0d1111",
    theme_color: "#161717",
    lang: "tr",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
