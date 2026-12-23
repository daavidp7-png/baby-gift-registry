import type { translations } from "./i18n/translations";

type BirthCopy = (typeof translations)[keyof typeof translations]["home"]["birth"];

const icons = {
  date: "M8 2v4m8-4v4M3 10h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M12 19l-3-3a1.8 1.8 0 0 1 3-2 1.8 1.8 0 0 1 3 2Z",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2",
  weight: "M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M16.7 8H7.3a2 2 0 0 0-1.9 1.5L2.7 19a1.6 1.6 0 0 0 1.6 2h15.4a1.6 1.6 0 0 0 1.6-2l-2.7-9.5A2 2 0 0 0 16.7 8Z",
  length: "M3 16 16 3a1.5 1.5 0 0 1 2 0l3 3a1.5 1.5 0 0 1 0 2L8 21a1.5 1.5 0 0 1-2 0l-3-3a1.5 1.5 0 0 1 0-2ZM8 11l2 2m2-6 2 2m2-6 2 2",
};

export default function BirthDetails({ copy }: { copy: BirthCopy }) {
  const details = [
    { key: "date", value: "19.12.2026", dateTime: "2026-12-19" },
    { key: "time", value: "16:54", dateTime: "16:54" },
    { key: "weight", value: copy.weightValue },
    { key: "length", value: "49 cm" },
  ] as const;

  return (
    <section aria-labelledby="birth-details-title" className="mt-8 w-full max-w-xl sm:mt-10">
      <h2 id="birth-details-title" className="mb-3 text-[11px] font-medium tracking-[0.18em] text-[#8b7d76]">
        {copy.heading} <span aria-hidden="true">♡</span>
      </h2>
      <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#ddcec6] sm:grid-cols-4">
        {details.map(({ key, value, ...detail }) => (
          <div
            key={key}
            className="flex min-w-0 flex-col items-center justify-center border-[#e1d4cd] px-2 py-4 even:border-l nth-[n+3]:border-t sm:not-first:border-l sm:nth-[n+3]:border-t-0"
          >
            <dt className="sr-only">{copy[key]}</dt>
            <dd className="flex flex-col items-center gap-3 text-lg font-medium leading-none whitespace-nowrap tabular-nums sm:text-xl">
              <svg
                aria-hidden="true"
                className="size-6 text-[#a57f72]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={icons[key]} />
              </svg>
              {"dateTime" in detail ? <time dateTime={detail.dateTime}>{value}</time> : value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
