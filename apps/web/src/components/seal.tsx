/** The orange frame and seal over a finished print. The word "Completed" is under it, so they have no text. */
export function Seal() {
  return (
    <span aria-hidden="true" className="absolute inset-0 border-[7px] border-flame">
      <svg viewBox="0 0 100 100" className="absolute -right-[5%] -bottom-[9%] w-[44%]">
        <polygon
          points="50,1 61,11 75,6 81,19 95,24 91,39 100,50 90,61 94,76 80,81 74,95 60,90 49,100 39,90 24,94 19,80 5,75 10,60 0,49 10,39 6,24 20,19 26,5 40,10"
          className="fill-flame"
        />
        <polygon points="24,52 35,41 46,53 69,27 80,37 47,74" className="fill-ink" />
      </svg>
    </span>
  );
}
