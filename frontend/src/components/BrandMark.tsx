export default function BrandMark({ assistant = false, size = 40 }: { assistant?: boolean; size?: number }) {
  return <img className="brand-mark" src={assistant ? "/assistant-mark.svg" : "/brand-mark.svg"} width={size} height={size} alt={assistant ? "Assistant SmartRecruit IA" : "SmartRecruit IA"} />;
}
