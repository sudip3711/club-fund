import Link from "next/link";
import { Brand } from "@/components/Brand";

export default function DeniedPage() {
  return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><Brand /></div><h1>Access restricted</h1><p className="subtitle">This account does not have permission to open this screen.</p><p className="auth-footer"><Link className="text-link" href="/">Back to the workspace</Link></p></section></main>;
}
