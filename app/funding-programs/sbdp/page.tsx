import ProgramDashboard from '@/components/ProgramDashboard';

const SBDP_SHEET_CSV_URL = ''; // Ibutang dinhi ang published CSV link sa SBDP sheet

export default function SbdpPage() {
  return (
    <ProgramDashboard
      badge="Funding Programs"
      title="SBDP Dashboard"
      subtitle="Support to Barangay Development Program — live tracking ug implementation status sa Caraga."
      sheetCsvUrl={SBDP_SHEET_CSV_URL}
    />
  );
}