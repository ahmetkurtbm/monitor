import Link from "next/link";

export const metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <main className="auth-page grid min-h-dvh place-items-center p-4 relative isolate">
      <section className="card w-full max-w-md">
        <div className="card-head"><div><h1 className="text-2xl">Sayfa bulunamadı</h1><p>Adres yanlış olabilir ya da sayfa kaldırılmıştır.</p></div></div>
        <Link className="btn btn-primary btn-full" href="/">Ana sayfaya dön</Link>
      </section>
    </main>
  );
}
