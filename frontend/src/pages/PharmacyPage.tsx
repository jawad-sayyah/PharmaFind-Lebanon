import { useParams } from "react-router-dom";

export default function PharmacyPage() {
  const { id } = useParams();
  return <h1>Pharmacy #{id}</h1>;
}