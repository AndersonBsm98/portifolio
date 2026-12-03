import "./Wave.css";

const BARS = Array.from({ length: 24 }, (_, i) => i);

/** Onda decorativa de "gerando" (24 barras, atraso de 60 ms entre elas). */
export function Wave() {
  return (
    <div className="wave" aria-hidden="true">
      {BARS.map((i) => (
        <i key={i} style={{ animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  );
}
