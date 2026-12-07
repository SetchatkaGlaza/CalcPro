import { useEffect, useRef } from "react";
import { useParams } from "react-router";
import { CalcLoader } from "../components/CalcLoader";

/** Версия для фрейма: прозрачный фон, высота сообщается родительской странице (widget.js). */
export default function Embed() {
  const { slug } = useParams();
  const ref = useRef<HTMLDivElement>(null);
  const header = new URLSearchParams(location.search).get("header") !== "0";
  useEffect(() => {
    document.body.classList.add("embed-body");
    const el = ref.current!;
    const send = () => window.parent?.postMessage({ type: "calcpro:height", slug, height: Math.ceil(el.getBoundingClientRect().height) + 4 }, "*");
    const ro = new ResizeObserver(send);
    ro.observe(el);
    send();
    return () => ro.disconnect();
  }, [slug]);
  return (
    <div ref={ref} className="p-1 sm:p-2">
      <CalcLoader slug={slug!} header={header} embedded />
    </div>
  );
}
