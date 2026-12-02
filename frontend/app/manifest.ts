import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Tufting Studio",
    short_name: "Tufting",
    description: "Create professional tufting patterns from your photos.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#030712",
    theme_color: "#7e22ce",

    
      icons: [
  {
    src: "/icon-192.png",
    sizes: "192x192",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icon-512.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icon-maskable.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "maskable",
  },
],
    

    screenshots: [
      {
        src: "/screenshots/desktop.png",
        sizes: "1910x957",
        type: "image/png",
        form_factor: "wide",
        label: "Tufting Studio desktop interface",
      },
      {
        src: "/screenshots/mobile.png",
        sizes: "1179x2556",
        type: "image/png",
        form_factor: "narrow",
        label: "Tufting Studio mobile interface",
      },
    ],
  };
}
