import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/termos", "/privacidade", "/contato", "/cadastro", "/entrar"],
        disallow: ["/api/", "/admin", "/painel", "/assistente", "/garagem", "/oficina", "/conta", "/redefinir-senha", "/recuperar-senha", "/recuperar-contrasena", "/auth/"],
      },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
