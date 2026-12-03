import Navbar from '@/components/Navbar';
import Link from 'next/link';

export default function VirtualOfficePage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar />

      <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 py-4 flex-1 flex flex-col">
        <div className="mb-3 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            ← Back to Home
          </Link>
          <span className="text-xs font-medium text-slate-600">
            PDMU Virtual Office 3D
          </span>
        </div>

        <div className="w-full h-[calc(100vh-135px)] min-h-[760px] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
          <iframe
            src="/virtual-office/index.html"
            title="PDMU Virtual Office 3D"
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </main>
  );
}