import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function VirtualOfficePage() {
  return (
    <main className="h-[100dvh] max-h-[100dvh] overflow-hidden bg-slate-50 text-slate-900 flex flex-col">
      <div className="shrink-0">
        <Navbar />
      </div>

      <div className="w-full max-w-full px-3 sm:px-5 py-2 flex-1 min-h-0 flex flex-col">
        <div className="mb-1.5 shrink-0 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="shrink-0 text-xs font-bold text-[#061534] hover:underline"
          >
            ← Back to Home
          </Link>
          <span className="shrink-0 text-xs font-semibold text-slate-600">
            PDMU Virtual Office 3D
          </span>
        </div>

        <div className="w-full flex-1 min-h-0 rounded-2xl overflow-hidden border border-slate-200 bg-[#030954] shadow-sm">
          <iframe
            src="/virtual-office/index.html"
            title="PDMU Virtual Office 3D"
            allow="fullscreen; camera; microphone"
            allowFullScreen
            className="w-full h-full border-0 block"
          />
        </div>
      </div>
    </main>
  );
}
