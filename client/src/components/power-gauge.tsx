export function PowerGauge({ power }: { power: string }) {
  return (
    <figure className="vk-meter">
      <svg viewBox="0 0 400 240" aria-hidden="true">
        {Array.from({ length: 61 }, (_, i) => (
          <path key={i} d={i % 5 ? "M200 20v12" : "M200 20v28"}
            transform={`rotate(${i * 3 - 90} 200 200)`}
            stroke={i === 60 ? "hsl(var(--primary))" : "currentColor"}
            opacity={i % 5 ? .32 : 1} strokeWidth={i % 5 ? 1 : 3} />
        ))}
        <path d="M56 200a144 144 0 0 1 288 0" fill="none" stroke="hsl(var(--primary))" strokeWidth="4"/>
        <circle cx="344" cy="200" r="7" fill="hsl(var(--primary))"/>
      </svg>
      <figcaption>Мощность нагрузки<strong>{power}</strong></figcaption>
    </figure>
  );
}
