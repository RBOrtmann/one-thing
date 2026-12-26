import type { ExportView } from "@one-thing/api/contract";
import { useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { errorText, exportText } from "../words.ts";

/** Downloads of everything in the app. Only on the Mac, because an iPhone's Home Screen app has nowhere good to put them. */
export function ExportSection() {
  const [answer, setAnswer] = useState<Answer<ExportView> | null>(null);
  useEffect(() => {
    void api.export().then(setAnswer);
  }, []);
  if (answer === null) return null;
  return (
    <section aria-labelledby="export" className="mt-16 border-t-2 border-ink pt-6">
      <h2 id="export" className="text-[25px] leading-[1.05] font-extrabold tracking-[-0.035em]">
        Keep a copy
      </h2>
      {answer.ok ? (
        <>
          <p className="mt-2 max-w-[60ch] text-muted">{exportText(answer.value.parts)}</p>
          <ul aria-label="Downloads" className="mt-5 flex flex-wrap gap-3">
            {answer.value.parts.map((_, index, { length }) => (
              <li key={index}>
                <a
                  href={`/api/export/${index + 1}`}
                  download
                  className="inline-flex min-h-12 items-center rounded-full border-2 border-current px-[22px] py-2 font-semibold hover:bg-ink hover:text-paper"
                >
                  {length === 1 ? "Download everything" : `Download part ${index + 1} of ${length}`}
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p role="alert" className="mt-2">{errorText(answer.error)}</p>
      )}
    </section>
  );
}
