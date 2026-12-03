import PortalPageShell from '@/components/PortalPageShell';

const LAMPUS_EDITIONS = [
  {
    title: 'Lampus 1.0',
    tag: 'LGSF Coffee Table Book • 2021–2022',
    description:
      'The first edition of DILG Caraga’s coffee table book featuring completed infrastructure projects under the LGSF Program (2021–2022), showcasing community empowerment and transformation across the region.',
    href: 'https://heyzine.com/flip-book/77c27eab29.html',
    ctaLabel: 'Read Lampus 1.0 Flipbook',
  },
  {
    title: 'Lampus 2.0',
    tag: 'Narrative-Based Evaluation',
    description:
      'The second edition highlighting regional accomplishments through a narrative-based evaluation approach, detailing stories of change, progress, and partnership from project beneficiaries.',
    href: 'https://heyzine.com/flip-book/74ba2e9094.html',
    ctaLabel: 'Read Lampus 2.0 Flipbook',
  },
];

export default function Page() {
  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="Publication"
      subtitle="Official publications, IEC materials, bulletins, and knowledge products."
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="border-b border-slate-200 pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Featured Publication
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#0b1f4c]">LAMPUS</h2>
          <p className="mt-1 text-sm text-slate-600">
            Stories of Impact, Innovations in Action, and Partnerships that Deliver
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {LAMPUS_EDITIONS.map((item) => (
            <article
              key={item.title}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-6 transition hover:border-[#0b1f4c]/40 hover:bg-white"
            >
              <div>
                <span className="inline-block rounded-md bg-[#0b1f4c]/10 px-2.5 py-1 text-xs font-medium text-[#0b1f4c]">
                  {item.tag}
                </span>
                <h3 className="mt-3 text-xl font-bold text-[#0b1f4c]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>

              <div className="mt-6 pt-2">
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-lg bg-[#0b1f4c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#132e6b]"
                >
                  {item.ctaLabel} →
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </PortalPageShell>
  );
}
