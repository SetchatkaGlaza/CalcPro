import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";

export function DemoRibbon({ text }: { text: string }) {
  return (
    <div className="brand-grad px-4 py-2 text-center text-[12.5px] font-bold text-white">
      <Link to="/" className="mr-3 inline-flex items-center gap-1 underline-offset-2 hover:underline"><ArrowLeft className="size-3.5" /> CalcPro</Link>
      {text}
      <Link to="/admin" className="ml-3 underline underline-offset-2">Открыть админку</Link>
    </div>
  );
}
