import Workspace from "./Workspace";
import { seeds } from "@/lib/seedData";
export default function Home() {
  return <Workspace seeds={seeds} />;
}
