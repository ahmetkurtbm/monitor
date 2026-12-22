import { BoxPage } from "@/components/box-page";
import { authConfig } from "@/lib/config";

export const metadata = { title: "Çıkış yapıldı" };
export const dynamic = "force-dynamic";

export default function SignedOutPage() {
  return (
    <BoxPage title="Çıkış yapıldı" description="Paneldeki oturumun kapandı.">
      <div className="form">
        <a className="btn btn-primary btn-full" href="/login">Yeniden giriş yap</a>
        {authConfig.url && <a className="btn btn-neutral btn-full" href={`${authConfig.url}/account`}>Ortak hesabını yönet</a>}
      </div>
    </BoxPage>
  );
}
