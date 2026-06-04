export default function SectionCard({ title, description, right, children, className = "" }) {
  return (
    <section className={`wtp-card p-4 sm:p-6 ${className}`.trim()}>
      {(title || description || right) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? (
              <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            ) : null}
            {description ? (
              <p className="mt-1 text-xs text-slate-600">{description}</p>
            ) : null}
          </div>
          {right ? <div className="shrink-0">{right}</div> : null}
        </div>
      )}
      {children}
    </section>
  );
}
