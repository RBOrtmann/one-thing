type Props = {
  /** From 0 to 100, from the start of the sound to the end. */
  readonly levels: readonly number[];
  /** How much has been played, from 0 to 1. */
  readonly share?: number;
  readonly className?: string;
};

/** The loudness of a sound as lit bars. */
export function Waveform({ levels, share = 0, className = "" }: Props) {
  return (
    <div aria-hidden="true" className={`flex items-center gap-[2px] max-[389px]:gap-px ${className}`}>
      {levels.map((level, index) => (
        <i
          // The bars never move or change, so their place is their identity.
          key={index}
          className={`min-w-px flex-1 animate-grow ${index / levels.length < share ? "played" : "bg-current"}`}
          style={{ height: `${Math.max(8, level * 0.9)}%`, animationDelay: `${index * 8}ms` }}
        />
      ))}
    </div>
  );
}
