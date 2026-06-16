import { useState } from "react";
import DevicePreviewPanel from "../components/DevicePreviewPanel";
import SectionCard from "../components/SectionCard";
import { isProbablyHttpUrl, normalizeHttpUrl } from "../utils/normalizeUrl";

export default function LivePreview() {
  const [url, setUrl] = useState("");

  const urlOk = isProbablyHttpUrl(url);
  const previewUrl = urlOk ? normalizeHttpUrl(url) : "";

  return (
    <div className="space-y-6">
      <div className="wtp-card-soft overflow-hidden border border-indigo-100/70 bg-gradient-to-r from-white via-white to-indigo-50/40 p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-indigo-700">
              Live preview
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                Preview websites in real device frames
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
                Paste a URL, choose a browser and device preset, and inspect how the site behaves at common screen
                sizes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
              Browser switcher
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
              Rotate preview
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm">
              Open in new tab
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <SectionCard
          title="Website URL"
          description="Use a full URL or paste a domain and we’ll add https:// automatically."
        >
          <div className="space-y-3">
            <input
              className="wtp-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => {
                if (url.trim()) setUrl(normalizeHttpUrl(url));
              }}
              placeholder="https://example.com"
            />
            <div className="flex flex-wrap gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Supports example.com
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                Auto-adds https://
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Device Preview"
          description="Choose a browser and viewport, then inspect the live page below."
        >
          <DevicePreviewPanel url={previewUrl} />
        </SectionCard>
      </div>
    </div>
  );
}
