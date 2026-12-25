export default function Spinner({ text = "Loading..." }: { text?: string }) {
  return (
    <div className="center-box">
      <div className="spinner" />
      <p>{text}</p>
    </div>
  );
}