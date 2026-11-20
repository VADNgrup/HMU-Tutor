"use client";

export function ClinicalImages({ urls, alt = "Hình ảnh cận lâm sàng" }: { urls: string[]; alt?: string }) {
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
  return <div className="space-y-3">{[...new Set(urls)].filter(Boolean).map(url => {
    const src = url.startsWith("/") && !url.startsWith("//") ? `${base}${url}` : url;
    return <a key={url} href={src} target="_blank" rel="noreferrer" className="block" aria-label={`Mở ${alt.toLocaleLowerCase("vi")}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} loading="lazy" className="max-h-96 max-w-full rounded-lg border border-slate-200 bg-white object-contain" />
    </a>;
  })}</div>;
}
