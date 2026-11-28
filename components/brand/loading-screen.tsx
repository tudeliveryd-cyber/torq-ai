import Image from "next/image";
import logo from "@/public/brand/v2/torq-ai-v2-horizontal.png";

/**
 * Tela de carregamento com a marca. Aparece ao abrir o aplicativo instalado (PWA)
 * e some assim que a tela está pronta (classe "torq-ready" no <html>, ver PwaRegister).
 * No navegador comum não aparece, para não atrasar o site.
 */
export function SplashScreen() {
  return (
    <div className="torq-splash" aria-hidden="true">
      <Image src={logo} alt="" sizes="240px" className="torq-splash-logo" />
      <span className="torq-splash-bar">
        <span />
      </span>
    </div>
  );
}
