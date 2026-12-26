import { SIMULATION_LABEL, TREATMENT_NOTE } from "@/lib/copy";

export function SimulationBanner() {
  return (
    <div
      role="note"
      className="sticky top-0 z-20 border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950"
    >
      <strong className="font-semibold">{SIMULATION_LABEL}</strong>{" "}
      <span>{TREATMENT_NOTE}</span>
    </div>
  );
}
