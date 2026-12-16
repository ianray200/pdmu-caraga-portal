import PortalPageShell from '@/components/PortalPageShell';
import RssaExtractionDashboard from '@/components/RssaExtractionDashboard';

export default function RssaExtractionPage() {
  return (
    <PortalPageShell
      badge="DILG Programs & Initiatives"
      title="RSSA Extraction"
      subtitle="Extract and review Subaybayan RSSA (LFP & RLIP) export files with Province and City/Municipality filters."
    >
      <RssaExtractionDashboard />
    </PortalPageShell>
  );
}
