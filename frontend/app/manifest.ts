import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tufting Studio",
    short_name: "Tufting",
    description: "Create tufting patterns directly on your phone.",
    start_url: "/",
    display: "standalone",
    background_color: "#030712",
    theme_color: "#7e22ce",
  };
}
