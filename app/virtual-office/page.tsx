import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function VirtualOfficePage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar />

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-3 flex-1 flex flex-col">
        <div className="mb-2.5 flex items-center justify-between gap-4">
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

        <div className="w-full min-h-[920px] h-[calc(100vh-88px)] flex-1 rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
          <iframe
            src="/virtual-office/index.html"
            title="PDMU Virtual Office 3D"
            allow="fullscreen; camera; microphone"
            className="w-full h-full min-h-[920px] border-0"
          />
        </div>
      </div>
    </main>
  );
}
