# monitor

Projeleri izler: çalışıyorlar mı, ne zaman bozuldular, ne kadar istek alıyorlar. Bozulunca ve düzelince e-posta atar. Paneli yalnızca `auth`'ta yönetici olanlar açabilir.

```
her 15 dakikada bir:  monitor → auth, gate, api, web   (çalışıyor mu?)
her istekte:          auth, gate, api, web → Grafana Cloud ← monitor   (istek, hata, süre, log)
```

Projeler Vercel'de sürekli açık durmadığı için monitor ölçümleri onlardan doğrudan çekemez. Projeler Grafana'ya gönderir, monitor oradan okur.

## Sayfalar

| Adres | Ne gösterir |
| --- | --- |
| `/` | Her projenin şu anki durumu ve son 30 günü |
| `/incidents` | Ne zaman bozuldu, neden, ne kadar sürdü |
| `/backups` | Son yedekler, içlerinde ne olduğu ve varsa sorunları |
| `/projects/<ad>` | Cevap süresi, istekler, hatalar, son istekler, loglar |
| `/health` | monitor ayakta mı? (herkese açık) |

## Nasıl çalışır

- **Kontrol:** Vercel 15 dakikada bir `app/api/check` fonksiyonunu çalıştırır (`vercel.json`). Ücretsiz planda 15 dakikaya kadar gecikebilir; bir arıza en geç yarım saat içinde fark edilir. Başarısız kontrol 5 saniye sonra bir kez tekrarlanır.
- **E-posta:** Bozulunca bir, düzelince bir tane gider. Gönderilemezse sonraki kontrolde yeniden denenir.
- **Yedekler:** `backup` deposu her gece sonucunu `/api/backup` adresine yazar. Ortak şifre yoktur; isteğin o deponun `main` dalından geldiğini GitHub imzalar, monitor doğrular. Yedekte sorun varsa ya da 48 saat yedek gelmezse olay açılır.
- **Giriş:** monitor gate'in arkasında değildir, doğrudan `auth` ile girer. Böylece gate çökünce de panel açılır. auth çökünce yeni giriş yapılamaz ama e-posta yine gelir.
- **Kayıtlar:** Kontroller 90 gün saklanır, olaylar silinmez.

monitor'ün kendisi durursa bunu haber verecek başka bir şey yoktur; Durum sayfası son kontrol eskiyse uyarır.

## Yeni proje eklemek

`lib/config.ts` içindeki listeye bir satır, Vercel'e projenin adresini ekle. İstek ölçümleri için o projedeki `instrumentation.ts` aynı adı kullanmalıdır.

## Kendi bilgisayarında

```bash
npm install
npm run dev
```

Ayar olmadan örnek veriyle ve demo yöneticiyle açılır.

## Ayarlar

| Ad | Açıklama |
| --- | --- |
| `MONITOR_URL` | Panelin kendi adresi |
| `AUTH_URL`, `GATE_URL`, `API_URL`, `WEB_URL` | İzlenen projeler. Boş bırakılan izlenmez; `AUTH_URL` giriş için zorunludur |
| `AUTH_CLIENT_ID`, `AUTH_CLIENT_SECRET` | auth > Uygulamalar'dan. Dönüş adresi: `<MONITOR_URL>/callback` |
| `SESSION_SECRET` | En az 32 karakter, yalnızca monitor bilir |
| `DATABASE_URL` | PostgreSQL (canlıda Neon). Tablolar yayında kendiliğinden kurulur |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `ALERT_EMAIL` | Haber e-postası (alıcılar virgülle ayrılır). Boşsa e-posta gitmez |
| `BACKUP_REPO` | Yedekleri alan GitHub deposu (`kullanici/backup`). Boşsa yedekler izlenmez |
| `GRAFANA_PROM_URL/USER`, `GRAFANA_LOKI_URL/USER`, `GRAFANA_TEMPO_URL/USER`, `GRAFANA_API_TOKEN` | Grafana Cloud, yalnızca okuma. Boşsa istek ölçümleri görünmez |

Canlıda zorunlu bir ayar eksikse panel 503 döner.

## Kontroller

```bash
npm test
npm run lint
npm run build
```
