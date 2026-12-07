import { useParams } from "react-router";
import { CalcLoader } from "../components/CalcLoader";
import { LogoMark } from "../components/Logo";

export default function Standalone() {
  const { slug } = useParams();
  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-[1180px] px-4 py-8 sm:py-12">
        <CalcLoader slug={slug!} />
      </main>
      <footer className="pb-8 text-center text-xs text-slate-400">
        <a href="/" className="inline-flex items-center gap-1.5 hover:text-slate-600"><LogoMark className="size-4" /> Работает на CalcPro</a>
      </footer>
    </div>
  );
}
