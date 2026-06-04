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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Live Preview</h2>
          <p className="mt-1 text-sm text-slate-600">Preview any website in common device viewports.</p>
        </div>
      </div>

      <SectionCard>
        <label className="text-sm font-semibold text-slate-900">Website URL</label>
        <input
          className="wtp-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => {
            if (url.trim()) setUrl(normalizeHttpUrl(url));
          }}
          placeholder="https://example.com"
        />
        <p className="mt-1 text-xs text-slate-500">
          Tip: you can paste <span className="font-medium">example.com</span> — we’ll add{" "}
          <span className="font-medium">https://</span> automatically.
        </p>
      </SectionCard>

      <SectionCard
        title="Device Preview"
        description="Some websites block embedding (X-Frame-Options / CSP). If blank, use “Open in new tab”."
      >
        <DevicePreviewPanel url={previewUrl} />
      </SectionCard>
    </div>
  );
}

