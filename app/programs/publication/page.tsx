import PortalPageShell from '@/components/PortalPageShell';

const LAMPUS_EDITIONS = [
  {
    title: 'Lampus 1.0',
    tag: 'LGSF Coffee Table Book • 2021–2022',
    imageSrc: '/lampus-1.png',
    imageAlt: 'Lampus 1.0 LGSF Coffee Table Book cover or preview',
    description:
      'The first edition of DILG Caraga’s coffee table book featuring completed infrastructure projects under the LGSF Program (2021–2022), showcasing community empowerment and transformation across the region.',
    href: 'https://heyzine.com/flip-book/77c27eab29.html',
    ctaLabel: 'Read Lampus 1.0 Flipbook',
  },
  {
    title: 'Lampus 2.0',
    tag: 'Narrative-Based Evaluation',
    imageSrc: '/lampus-2.png',
    imageAlt: 'Lampus 2.0 Narrative-Based Evaluation cover or preview',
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
              className="group flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 transition-all duration-300 hover:-translate-y-1 hover:border-[#0b1f4c]/40 hover:bg-white hover:shadow-lg"
            >
              <div>
                <div className="aspect-[16/10] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  <img
                    src={item.imageSrc}
                    alt={item.imageAlt}
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                </div>

                <div className="p-6 pb-0">
                  <span className="inline-block rounded-md bg-[#0b1f4c]/10 px-2.5 py-1 text-xs font-medium text-[#0b1f4c]">
                    {item.tag}
                  </span>
                  <h3 className="mt-3 text-xl font-bold text-[#0b1f4c] transition-colors group-hover:text-[#132e6b]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="p-6 pt-5">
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
