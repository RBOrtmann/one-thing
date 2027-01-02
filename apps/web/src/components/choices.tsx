import { useId } from "react";

type ChoicesProps<T extends string> = {
  readonly legend: string;
  readonly options: readonly { readonly value: T; readonly name: string }[];
  readonly chosen: T;
  readonly onChoose: (value: T) => void;
};

/** Radio buttons in a row. */
export function Choices<T extends string>({ legend, options, chosen, onChoose }: ChoicesProps<T>) {
  const group = useId();
  return (
    <fieldset className="mt-3">
      <legend className="label mt-2 mb-1 text-sub">{legend}</legend>
      <div className="flex flex-wrap gap-x-6">
        {options.map(({ value, name }) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name={group}
              checked={value === chosen}
              onChange={() => {
                onChoose(value);
              }}
              className="switch"
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
