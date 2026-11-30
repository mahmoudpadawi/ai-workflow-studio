import { Alert } from "./ui";
export default function Flash({ err, ok }: { err?: string; ok?: string }) {
  return <>{err && <Alert kind="error">{err}</Alert>}{ok && <Alert kind="ok">{ok}</Alert>}</>;
}
