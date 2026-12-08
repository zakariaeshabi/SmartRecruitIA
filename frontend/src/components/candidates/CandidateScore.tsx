import { scoreLevel } from "../../candidatesTypes";

const TOOLTIP =
  "Couverture textuelle des compétences de l’offre retrouvées dans le CV. Les conseils de Gemini sont consultatifs.";

export default function CandidateScore({ score }: { score: number | null }) {
  if (score === null) return <span className="cd-none">Non analysé</span>;
  const level = scoreLevel(score);
  return (
    <div className={`cd-score cd-score-${level.cls}`} title={TOOLTIP}>
      <div
        className="cd-bar"
        role="progressbar"
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Compatibilité IA ${score} %, correspondance ${level.label}`}
      >
        <i style={{ width: `${score}%` }} />
      </div>
      <b>{score} %</b>
    </div>
  );
}
