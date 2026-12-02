import ProgramDashboard from '@/components/ProgramDashboard';

const SBDP_SHEET_CSV_URL = ''; // Ibutang dinhi ang published CSV link sa SBDP sheet

export default function SbdpPage() {
  return (
    <ProgramDashboard
      badge="Funding Programs"
      title="RLIP Dashboard"
      subtitle="Regional and local infrastructure program monitoring and status overview."
      sheetCsvUrl={SBDP_SHEET_CSV_URL}
    />
  );
}