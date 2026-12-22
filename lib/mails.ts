import "server-only";
import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/app-name";
import { MONITOR_URL, authConfig, mailSettings } from "@/lib/config";
import { query } from "@/lib/db";
import { emailHtml, emailText, type EmailContent } from "@/lib/email-template";
import { formatDate, formatDuration } from "@/lib/format";

type Row = { id: string; project: string; reason: string; started_at: Date; ended_at: Date | null };

/*
 * Gönderilecekler önce "gönderildi" diye işaretlenir: aynı anda çalışan iki kontrol aynı
 * haberi iki kez atmaz. Gönderim başarısız olursa işaret geri alınır, sonraki kontrol yeniden dener.
 * E-posta sonradan bağlanırsa eski olaylar yağmasın diye yalnızca son bir güne bakılır.
 */
export async function sendIncidentMails() {
  if (!mailSettings()) return;

  const fixed = await claim("up_mail_at", "ended_at > now() - interval '1 day'");
  await send(fixed, "up_mail_at", {
    title: `${names(fixed)} yeniden çalışıyor`,
    text: "Sorun düzeldi, kontroller yeniden başarılı.",
    details: fixed.map((row) => [row.project, `${formatDuration(row.started_at, row.ended_at!)} çalışmadı`]),
  });

  // Haber verilemeden düzelen olay için ayrıca "çalışmıyor" e-postası atılmaz.
  const broken = await claim("down_mail_at", "ended_at is null and started_at > now() - interval '1 day'");
  await send(broken, "down_mail_at", {
    title: `${names(broken)} çalışmıyor`,
    text: "Son kontrolde cevap alınamadı. Düzelince yeniden haber veririz.",
    details: broken.flatMap((row): [string, string][] => [[row.project, row.reason], ["Başlangıç", formatDate(row.started_at)]]),
    warning: true,
  });
}

type MailColumn = "down_mail_at" | "up_mail_at";

const claim = (column: MailColumn, condition: string) =>
  query<Row>(`update incidents set ${column} = now() where ${column} is null and ${condition} returning id, project, reason, started_at, ended_at`);

const names = (rows: Row[]) => rows.map((row) => row.project).sort().join(", ");

async function send(rows: Row[], column: MailColumn, content: Pick<EmailContent, "title" | "text" | "details" | "warning">) {
  if (rows.length === 0) return;
  try {
    await sendMail({ ...content, button: "monitor'ü aç", url: `${MONITOR_URL}/incidents`, note: "Bu e-postayı projelerini izleyen monitor gönderdi." });
  } catch (error) {
    console.error("Haber e-postası gönderilemedi:", error);
    await query(`update incidents set ${column} = null where id = any($1)`, [rows.map((row) => row.id)]);
  }
}

async function sendMail(content: EmailContent) {
  const { user, password, to } = mailSettings()!;
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass: password }, connectionTimeout: 10_000, socketTimeout: 15_000 });
  await transport.sendMail({
    from: `${APP_NAME} <${user}>`, to, subject: content.title,
    html: emailHtml(content, authConfig.url ?? MONITOR_URL), text: emailText(content),
  });
}
