import type { ExportView } from "@one-thing/api/contract";
import { useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { errorText, exportText } from "../words.ts";
import { Device } from "./hardware.tsx";

/** Downloads of everything in the app. Only on the Mac, because an iPhone's Home Screen app has nowhere good to put them. */
export function ExportSection() {
  const [answer, setAnswer] = useState<Answer<ExportView> | null>(null);
  useEffect(() => {
    void api.export().then(setAnswer);
  }, []);
  if (answer === null) return null;
  return (
    <section aria-labelledby="export" className="mt-15">
      <Device finish="case" radius={34} pad={26}>
        <h2 id="export" className="title text-[19px]">
          Keep a copy
        </h2>
        {answer.ok ? (
          <>
            <p className="mt-2 max-w-[60ch] text-sub">{exportText(answer.value.parts)}</p>
            <ul aria-label="Downloads" className="mt-5 flex flex-wrap gap-3">
              {answer.value.parts.map((_, index, { length }) => (
                <li key={index}>
                  <span className="well">
                    <a
                      href={`/api/export/${index + 1}`}
                      download
                      className="key"
                    >
                      {length === 1 ? "Download everything" : `Download part ${index + 1} of ${length}`}
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p role="alert" className="mt-2">{errorText(answer.error)}</p>
        )}
      </Device>
    </section>
  );
}
