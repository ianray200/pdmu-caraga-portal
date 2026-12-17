import Navbar from '@/components/Navbar';
import PdmuPortalAuth from '@/components/PdmuPortalAuth';

export default function UserLoginPage() {
  return (
    <div className="min-h-screen w-full max-w-none bg-[#f4f6fb] flex flex-col">
      <Navbar />
      <main className="flex-1 w-full max-w-none flex flex-col">
        <PdmuPortalAuth />
      </main>
    </div>
  );
}
