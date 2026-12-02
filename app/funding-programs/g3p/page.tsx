import PulseProgramDashboard from '@/components/PulseProgramDashboard';

const PULSE_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ8qk4T4Bt77oLrAjGYk6dLuWlG_Ychn0DZYbzpISNW_1itj8OTB1-09OxxqTryDgalIE4Qq27SQoCm/pub?gid=0&single=true&output=csv";

export default function Page() {
  return (
    <PulseProgramDashboard
      badge="Funding Programs"
      title="G3P Dashboard"
      subtitle="Green Green Green Program / G3P project records from PULSE."
      sheetCsvUrl={PULSE_CSV_URL}
      programFilter={['Green Green Green Program', 'G3P']}
    />
  );
}
