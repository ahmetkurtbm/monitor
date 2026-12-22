import { BoxPage } from "@/components/box-page";
import { SignOutButton } from "@/components/sign-out-button";

export const metadata = { title: "Yetkin yok" };

export default function DeniedPage() {
  return <BoxPage title="Yetkin yok" description="Bu paneli yalnızca yöneticiler açabilir."><SignOutButton full /></BoxPage>;
}
